/**
 * 🛡️ Authentication Controller
 * Handles registration, login, logout, and password management
 */

const { prisma } = require('../config/database');
const { env } = require('../config/env');

// Services
const { generateSalt, hashPassword, verifyPassword, hashToken, generateSecureToken } = require('../services/hashService');
const { generateAccessToken, generateRefreshToken, storeRefreshToken, rotateRefreshToken, revokeAllUserTokens } = require('../services/tokenService');
const { generateOTP, storeOTP, verifyOTP } = require('../services/otpService');
const { sendVerificationEmail, sendPasswordResetEmail, sendMFAEmail } = require('../services/emailService');
const { logEvent, AuditEventType } = require('../services/auditService');

// Utils
const { setAuthCookies, clearAuthCookies, getDeviceInfo } = require('../utils/cookies');
const { Errors, asyncHandler } = require('../middleware/errorHandler');
const { checkAccountLockout, recordFailedLogin, clearLoginAttempts } = require('../middleware/rateLimiter');
const { getRedisClient } = require('../config/redis');

/**
 * POST /auth/register
 * Register a new user
 */
const register = asyncHandler(async (req, res) => {
    const { email, password, name } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
        where: { email },
    });

    if (existingUser) {
        throw Errors.conflict('An account with this email already exists');
    }

    // Generate salt and hash password
    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);

    // Create user
    const user = await prisma.user.create({
        data: {
            email,
            name,
            passwordHash,
            salt,
            status: 'PENDING_VERIFICATION',
        },
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            status: true,
            createdAt: true,
        },
    });

    // Generate and store OTP
    const otp = generateOTP();
    await storeOTP(email, otp, 'verify_email');

    // Send verification email
    try {
        await sendVerificationEmail(email, otp, name || 'User');
    } catch (error) {
        console.error('Failed to send verification email:', error.message);
        // Don't fail registration if email fails
    }

    // Log registration
    await logEvent({
        eventType: AuditEventType.REGISTER,
        userId: user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
        metadata: { email },
    });

    res.status(201).json({
        success: true,
        message: 'Registration successful. Please check your email for verification code.',
        data: {
            user,
            requiresVerification: true,
        },
    });
});

/**
 * POST /auth/verify-email
 * Verify email with OTP
 */
const verifyEmail = asyncHandler(async (req, res) => {
    const { email, otp } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // Verify OTP
    const result = await verifyOTP(email, otp, 'verify_email');

    if (!result.valid) {
        await logEvent({
            eventType: AuditEventType.EMAIL_VERIFY_FAILED,
            ipAddress: deviceInfo.ip,
            userAgent: deviceInfo.userAgent,
            metadata: { email, error: result.error },
            success: false,
        });

        throw Errors.badRequest(result.error);
    }

    // Update user status
    const user = await prisma.user.update({
        where: { email },
        data: {
            emailVerified: true,
            status: 'ACTIVE',
        },
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            status: true,
        },
    });

    // Generate tokens
    const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
    });
    const refreshToken = generateRefreshToken();

    // Store refresh token
    await storeRefreshToken(user.id, refreshToken, deviceInfo);

    // Set cookies
    setAuthCookies(res, accessToken, refreshToken);

    // Log verification
    await logEvent({
        eventType: AuditEventType.EMAIL_VERIFY,
        userId: user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    res.json({
        success: true,
        message: 'Email verified successfully',
        data: {
            user,
            accessToken,
            refreshToken,
        },
    });
});

/**
 * POST /auth/login
 * Login with email and password
 */
const login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // Check account lockout
    const lockoutStatus = await checkAccountLockout(email);
    if (lockoutStatus.locked) {
        throw Errors.tooManyRequests(
            `Account locked. Please try again in ${Math.ceil(lockoutStatus.remainingTime / 60)} minutes.`
        );
    }

    // Find user
    const user = await prisma.user.findUnique({
        where: { email },
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            status: true,
            passwordHash: true,
            salt: true,
            emailVerified: true,
            mfaEnabled: true,
        },
    });

    if (!user || !user.passwordHash) {
        await recordFailedLogin(email);
        await logEvent({
            eventType: AuditEventType.LOGIN_FAILED,
            ipAddress: deviceInfo.ip,
            userAgent: deviceInfo.userAgent,
            metadata: { email, reason: 'User not found' },
            success: false,
        });
        throw Errors.unauthorized('Invalid email or password');
    }

    // Check if account is active
    if (user.status === 'SUSPENDED') {
        throw Errors.forbidden('Your account has been suspended');
    }

    if (user.status === 'DELETED') {
        throw Errors.notFound('Account not found');
    }

    // Verify password
    const isValidPassword = await verifyPassword(password, user.salt, user.passwordHash);

    if (!isValidPassword) {
        const lockResult = await recordFailedLogin(email);

        await logEvent({
            eventType: AuditEventType.LOGIN_FAILED,
            userId: user.id,
            ipAddress: deviceInfo.ip,
            userAgent: deviceInfo.userAgent,
            metadata: { email, reason: 'Invalid password' },
            success: false,
        });

        if (lockResult.locked) {
            await logEvent({
                eventType: AuditEventType.ACCOUNT_LOCKOUT,
                userId: user.id,
                ipAddress: deviceInfo.ip,
                userAgent: deviceInfo.userAgent,
                metadata: { email, attempts: lockResult.attempts },
            });
            throw Errors.tooManyRequests(
                `Too many failed attempts. Account locked for ${env.LOCKOUT_DURATION_MINUTES} minutes.`
            );
        }

        throw Errors.unauthorized('Invalid email or password');
    }

    // Clear failed login attempts
    await clearLoginAttempts(email);

    // Check if email is verified
    if (!user.emailVerified && user.status === 'PENDING_VERIFICATION') {
        // Send new verification OTP
        const otp = generateOTP();
        await storeOTP(email, otp, 'verify_email');
        await sendVerificationEmail(email, otp, user.name);

        return res.json({
            success: true,
            message: 'Please verify your email first. A new verification code has been sent.',
            data: {
                requiresVerification: true,
                email,
            },
        });
    }

    // Check if MFA is enabled
    if (user.mfaEnabled && env.ENABLE_MFA) {
        // Generate MFA OTP
        const otp = generateOTP();
        await storeOTP(email, otp, 'login_mfa');
        await sendMFAEmail(email, otp, deviceInfo);

        // Generate a temporary session token
        const sessionToken = generateSecureToken();
        const redis = getRedisClient();
        await redis.set(
            `mfa_session:${sessionToken}`,
            JSON.stringify({ userId: user.id, email }),
            'EX',
            300 // 5 minutes
        );

        return res.json({
            success: true,
            message: 'MFA required. Check your email for the verification code.',
            data: {
                requiresMfa: true,
                sessionToken,
                email,
            },
        });
    }

    // Generate tokens
    const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
    });
    const refreshToken = generateRefreshToken();

    // Store refresh token
    await storeRefreshToken(user.id, refreshToken, deviceInfo);

    // Set cookies
    setAuthCookies(res, accessToken, refreshToken);

    // Log successful login
    await logEvent({
        eventType: AuditEventType.LOGIN_SUCCESS,
        userId: user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
        metadata: { mfaUsed: false },
    });

    // Remove sensitive fields
    const { passwordHash, salt, ...safeUser } = user;

    res.json({
        success: true,
        message: 'Login successful',
        data: {
            user: safeUser,
            accessToken,
            refreshToken,
        },
    });
});

/**
 * POST /auth/verify-mfa
 * Verify MFA code and complete login
 */
const verifyMfa = asyncHandler(async (req, res) => {
    const { email, otp, sessionToken } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // Verify session token
    const redis = getRedisClient();
    const sessionData = await redis.get(`mfa_session:${sessionToken}`);

    if (!sessionData) {
        throw Errors.unauthorized('MFA session expired. Please login again.');
    }

    const { userId } = JSON.parse(sessionData);

    // Verify OTP
    const result = await verifyOTP(email, otp, 'login_mfa');

    if (!result.valid) {
        await logEvent({
            eventType: AuditEventType.MFA_VERIFY_FAILED,
            userId,
            ipAddress: deviceInfo.ip,
            userAgent: deviceInfo.userAgent,
            metadata: { error: result.error },
            success: false,
        });
        throw Errors.badRequest(result.error);
    }

    // Delete session token
    await redis.del(`mfa_session:${sessionToken}`);

    // Get user
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            status: true,
        },
    });

    // Generate tokens
    const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
    });
    const refreshToken = generateRefreshToken();

    // Store refresh token
    await storeRefreshToken(user.id, refreshToken, deviceInfo);

    // Set cookies
    setAuthCookies(res, accessToken, refreshToken);

    // Log successful MFA verification
    await logEvent({
        eventType: AuditEventType.MFA_VERIFY_SUCCESS,
        userId: user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    await logEvent({
        eventType: AuditEventType.LOGIN_SUCCESS,
        userId: user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
        metadata: { mfaUsed: true },
    });

    res.json({
        success: true,
        message: 'Login successful',
        data: {
            user,
            accessToken,
            refreshToken,
        },
    });
});

/**
 * POST /auth/refresh
 * Refresh access token using refresh token
 */
const refresh = asyncHandler(async (req, res) => {
    // Get refresh token from cookie or body
    let refreshToken = req.signedCookies?.refreshToken || req.body?.refreshToken;
    const deviceInfo = getDeviceInfo(req);

    if (!refreshToken) {
        throw Errors.unauthorized('Refresh token required');
    }

    // Rotate token
    const result = await rotateRefreshToken(refreshToken, deviceInfo);

    if (!result) {
        clearAuthCookies(res);
        throw Errors.unauthorized('Invalid or expired refresh token');
    }

    // Set new cookies
    setAuthCookies(res, result.accessToken, result.refreshToken);

    // Log token refresh
    await logEvent({
        eventType: AuditEventType.TOKEN_REFRESH,
        userId: result.user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    res.json({
        success: true,
        message: 'Token refreshed successfully',
        data: {
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
        },
    });
});

/**
 * POST /auth/logout
 * Logout and revoke tokens
 */
const logout = asyncHandler(async (req, res) => {
    const deviceInfo = getDeviceInfo(req);
    const userId = req.user?.id;

    // Clear cookies
    clearAuthCookies(res);

    // Revoke all tokens for user (optional - you might want to only revoke current)
    if (userId) {
        await revokeAllUserTokens(userId);

        await logEvent({
            eventType: AuditEventType.LOGOUT,
            userId,
            ipAddress: deviceInfo.ip,
            userAgent: deviceInfo.userAgent,
        });
    }

    res.json({
        success: true,
        message: 'Logged out successfully',
    });
});

/**
 * POST /auth/forgot-password
 * Request password reset
 */
const forgotPassword = asyncHandler(async (req, res) => {
    const { email } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // Find user (don't reveal if user exists)
    const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, name: true, status: true },
    });

    // Always return success to prevent email enumeration
    const successMessage = 'If an account exists with this email, you will receive a password reset code.';

    if (!user || user.status === 'DELETED') {
        return res.json({
            success: true,
            message: successMessage,
        });
    }

    // Generate and store OTP
    const otp = generateOTP();
    await storeOTP(email, otp, 'reset_password');

    // Send reset email
    try {
        await sendPasswordResetEmail(email, otp);
    } catch (error) {
        console.error('Failed to send password reset email:', error.message);
    }

    // Log request
    await logEvent({
        eventType: AuditEventType.PASSWORD_RESET_REQUEST,
        userId: user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
        metadata: { email },
    });

    res.json({
        success: true,
        message: successMessage,
    });
});

/**
 * POST /auth/reset-password
 * Reset password with OTP
 */
const resetPassword = asyncHandler(async (req, res) => {
    const { email, otp, newPassword } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // Verify OTP
    const result = await verifyOTP(email, otp, 'reset_password');

    if (!result.valid) {
        throw Errors.badRequest(result.error);
    }

    // Find user
    const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
    });

    if (!user) {
        throw Errors.notFound('User not found');
    }

    // Generate new salt and hash
    const salt = generateSalt();
    const passwordHash = await hashPassword(newPassword, salt);

    // Update password
    await prisma.user.update({
        where: { id: user.id },
        data: {
            passwordHash,
            salt,
            passwordChangedAt: new Date(),
        },
    });

    // Revoke all refresh tokens
    await revokeAllUserTokens(user.id);

    // Log password reset
    await logEvent({
        eventType: AuditEventType.PASSWORD_RESET_SUCCESS,
        userId: user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    res.json({
        success: true,
        message: 'Password reset successfully. Please login with your new password.',
    });
});

/**
 * POST /auth/change-password
 * Change password (authenticated)
 */
const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;
    const deviceInfo = getDeviceInfo(req);

    // Get user with password
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { passwordHash: true, salt: true },
    });

    if (!user || !user.passwordHash) {
        throw Errors.badRequest('Cannot change password for OAuth-only account');
    }

    // Verify current password
    const isValid = await verifyPassword(currentPassword, user.salt, user.passwordHash);

    if (!isValid) {
        throw Errors.unauthorized('Current password is incorrect');
    }

    // Generate new salt and hash
    const salt = generateSalt();
    const passwordHash = await hashPassword(newPassword, salt);

    // Update password
    await prisma.user.update({
        where: { id: userId },
        data: {
            passwordHash,
            salt,
            passwordChangedAt: new Date(),
        },
    });

    // Revoke all other refresh tokens (keep current session)
    await revokeAllUserTokens(userId);

    // Generate new tokens for current session
    const accessToken = generateAccessToken({
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
    });
    const refreshToken = generateRefreshToken();
    await storeRefreshToken(userId, refreshToken, deviceInfo);
    setAuthCookies(res, accessToken, refreshToken);

    // Log password change
    await logEvent({
        eventType: AuditEventType.PASSWORD_CHANGE,
        userId,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    res.json({
        success: true,
        message: 'Password changed successfully',
        data: {
            accessToken,
            refreshToken,
        },
    });
});

/**
 * POST /auth/resend-otp
 * Resend OTP for verification
 */
const resendOtp = asyncHandler(async (req, res) => {
    const { email, purpose = 'verify_email' } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // Find user
    const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, name: true, status: true },
    });

    if (!user) {
        // Don't reveal if user exists
        return res.json({
            success: true,
            message: 'If an account exists, a new code will be sent.',
        });
    }

    // Generate and store new OTP
    const otp = generateOTP();
    await storeOTP(email, otp, purpose);

    // Send appropriate email
    try {
        switch (purpose) {
            case 'verify_email':
                await sendVerificationEmail(email, otp, user.name);
                break;
            case 'reset_password':
                await sendPasswordResetEmail(email, otp);
                break;
            case 'login_mfa':
                await sendMFAEmail(email, otp, deviceInfo);
                break;
        }
    } catch (error) {
        console.error('Failed to send OTP email:', error.message);
    }

    res.json({
        success: true,
        message: 'A new verification code has been sent to your email.',
    });
});

/**
 * GET /auth/me
 * Get current authenticated user
 */
const me = asyncHandler(async (req, res) => {
    res.json({
        success: true,
        data: {
            user: req.user,
        },
    });
});

module.exports = {
    register,
    verifyEmail,
    login,
    verifyMfa,
    refresh,
    logout,
    forgotPassword,
    resetPassword,
    changePassword,
    resendOtp,
    me,
};

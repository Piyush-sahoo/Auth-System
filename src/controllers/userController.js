/**
 * 🛡️ User Controller
 * User profile and session management
 */

const { prisma } = require('../config/database');
const { revokeAllUserTokens } = require('../services/tokenService');
const { logEvent, AuditEventType, getUserAuditLogs } = require('../services/auditService');
const { getDeviceInfo, clearAuthCookies } = require('../utils/cookies');
const { Errors, asyncHandler } = require('../middleware/errorHandler');

/**
 * GET /user/profile
 * Get user profile
 */
const getProfile = asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            role: true,
            status: true,
            emailVerified: true,
            mfaEnabled: true,
            createdAt: true,
            updatedAt: true,
            oauthAccounts: {
                select: {
                    provider: true,
                    createdAt: true,
                },
            },
        },
    });

    res.json({
        success: true,
        data: { user },
    });
});

/**
 * PATCH /user/profile
 * Update user profile
 */
const updateProfile = asyncHandler(async (req, res) => {
    const { name, avatarUrl } = req.body;
    const deviceInfo = getDeviceInfo(req);

    const user = await prisma.user.update({
        where: { id: req.user.id },
        data: {
            name,
            avatarUrl,
        },
        select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            role: true,
        },
    });

    res.json({
        success: true,
        message: 'Profile updated successfully',
        data: { user },
    });
});

/**
 * GET /user/sessions
 * Get active sessions (refresh tokens)
 */
const getSessions = asyncHandler(async (req, res) => {
    const sessions = await prisma.refreshToken.findMany({
        where: {
            userId: req.user.id,
            revoked: false,
            expiresAt: { gt: new Date() },
        },
        select: {
            id: true,
            deviceInfo: true,
            createdAt: true,
            expiresAt: true,
        },
        orderBy: { createdAt: 'desc' },
    });

    res.json({
        success: true,
        data: { sessions },
    });
});

/**
 * DELETE /user/sessions/:id
 * Revoke a specific session
 */
const revokeSession = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const deviceInfo = getDeviceInfo(req);

    // Verify session belongs to user
    const session = await prisma.refreshToken.findFirst({
        where: {
            id,
            userId: req.user.id,
        },
    });

    if (!session) {
        throw Errors.notFound('Session not found');
    }

    await prisma.refreshToken.update({
        where: { id },
        data: {
            revoked: true,
            revokedAt: new Date(),
        },
    });

    await logEvent({
        eventType: AuditEventType.TOKEN_REVOKE,
        userId: req.user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
        metadata: { sessionId: id },
    });

    res.json({
        success: true,
        message: 'Session revoked successfully',
    });
});

/**
 * DELETE /user/sessions
 * Revoke all sessions (logout everywhere)
 */
const revokeAllSessions = asyncHandler(async (req, res) => {
    const deviceInfo = getDeviceInfo(req);

    await revokeAllUserTokens(req.user.id);

    await logEvent({
        eventType: AuditEventType.TOKEN_REVOKE_ALL,
        userId: req.user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    // Clear current session cookies
    clearAuthCookies(res);

    res.json({
        success: true,
        message: 'All sessions revoked. You have been logged out.',
    });
});

/**
 * POST /user/mfa/enable
 * Enable MFA (email OTP)
 */
const enableMfa = asyncHandler(async (req, res) => {
    const deviceInfo = getDeviceInfo(req);

    await prisma.user.update({
        where: { id: req.user.id },
        data: { mfaEnabled: true },
    });

    await logEvent({
        eventType: AuditEventType.MFA_ENABLE,
        userId: req.user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
        metadata: { method: 'email_otp' },
    });

    res.json({
        success: true,
        message: 'MFA enabled successfully. You will receive a code via email on each login.',
    });
});

/**
 * POST /user/mfa/disable
 * Disable MFA
 */
const disableMfa = asyncHandler(async (req, res) => {
    const deviceInfo = getDeviceInfo(req);

    await prisma.user.update({
        where: { id: req.user.id },
        data: { mfaEnabled: false },
    });

    await logEvent({
        eventType: AuditEventType.MFA_DISABLE,
        userId: req.user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    res.json({
        success: true,
        message: 'MFA disabled successfully.',
    });
});

/**
 * GET /user/activity
 * Get user's activity/audit log
 */
const getActivity = asyncHandler(async (req, res) => {
    const { limit = 20, offset = 0 } = req.query;

    const logs = await getUserAuditLogs(req.user.id, {
        limit: Math.min(parseInt(limit, 10), 100),
        offset: parseInt(offset, 10),
    });

    res.json({
        success: true,
        data: { logs },
    });
});

/**
 * DELETE /user/account
 * Delete user account (soft delete)
 */
const deleteAccount = asyncHandler(async (req, res) => {
    const { password } = req.body;
    const deviceInfo = getDeviceInfo(req);

    // If user has password, verify it
    const user = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { passwordHash: true, salt: true },
    });

    if (user.passwordHash) {
        if (!password) {
            throw Errors.badRequest('Password is required to delete account');
        }

        const { verifyPassword } = require('../services/hashService');
        const isValid = await verifyPassword(password, user.salt, user.passwordHash);

        if (!isValid) {
            throw Errors.unauthorized('Invalid password');
        }
    }

    // Soft delete - mark as deleted
    await prisma.user.update({
        where: { id: req.user.id },
        data: { status: 'DELETED' },
    });

    // Revoke all tokens
    await revokeAllUserTokens(req.user.id);

    // Clear cookies
    clearAuthCookies(res);

    await logEvent({
        eventType: 'user.delete',
        userId: req.user.id,
        ipAddress: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
    });

    res.json({
        success: true,
        message: 'Account deleted successfully',
    });
});

module.exports = {
    getProfile,
    updateProfile,
    getSessions,
    revokeSession,
    revokeAllSessions,
    enableMfa,
    disableMfa,
    getActivity,
    deleteAccount,
};

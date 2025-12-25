/**
 * 🛡️ Authentication Routes
 * All /auth/* endpoints
 */

const express = require('express');
const router = express.Router();

// Controller
const authController = require('../controllers/authController');

// Middleware
const { authenticate } = require('../middleware/authenticate');
const { loginRateLimiter, passwordResetRateLimiter } = require('../middleware/rateLimiter');
const { validate, registerSchema, loginSchema, verifyEmailSchema, forgotPasswordSchema, resetPasswordSchema, changePasswordSchema, verifyMfaSchema, resendOtpSchema } = require('../utils/validators');

// ========================================
// PUBLIC ROUTES (No authentication required)
// ========================================

/**
 * POST /auth/register
 * Register a new user account
 */
router.post('/register', validate(registerSchema), authController.register);

/**
 * POST /auth/verify-email
 * Verify email address with OTP
 */
router.post('/verify-email', validate(verifyEmailSchema), authController.verifyEmail);

/**
 * POST /auth/login
 * Login with email and password
 */
router.post('/login', loginRateLimiter, validate(loginSchema), authController.login);

/**
 * POST /auth/verify-mfa
 * Verify MFA code to complete login
 */
router.post('/verify-mfa', validate(verifyMfaSchema), authController.verifyMfa);

/**
 * POST /auth/refresh
 * Refresh access token using refresh token
 */
router.post('/refresh', authController.refresh);

/**
 * POST /auth/forgot-password
 * Request password reset
 */
router.post('/forgot-password', passwordResetRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword);

/**
 * POST /auth/reset-password
 * Reset password with OTP
 */
router.post('/reset-password', validate(resetPasswordSchema), authController.resetPassword);

/**
 * POST /auth/resend-otp
 * Resend OTP for any purpose
 */
router.post('/resend-otp', validate(resendOtpSchema), authController.resendOtp);

// ========================================
// PROTECTED ROUTES (Authentication required)
// ========================================

/**
 * GET /auth/me
 * Get current authenticated user
 */
router.get('/me', authenticate, authController.me);

/**
 * POST /auth/logout
 * Logout and revoke tokens
 */
router.post('/logout', authenticate, authController.logout);

/**
 * POST /auth/change-password
 * Change password (must be logged in)
 */
router.post('/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);

module.exports = router;

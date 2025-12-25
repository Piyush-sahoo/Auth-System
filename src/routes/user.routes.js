/**
 * 🛡️ User Routes
 * All /user/* endpoints
 */

const express = require('express');
const router = express.Router();

const userController = require('../controllers/userController');
const { authenticate, requireVerifiedEmail } = require('../middleware/authenticate');

// All routes require authentication
router.use(authenticate);

/**
 * GET /user/profile
 * Get user profile
 */
router.get('/profile', userController.getProfile);

/**
 * PATCH /user/profile
 * Update user profile
 */
router.patch('/profile', userController.updateProfile);

/**
 * GET /user/sessions
 * Get all active sessions
 */
router.get('/sessions', userController.getSessions);

/**
 * DELETE /user/sessions/:id
 * Revoke a specific session
 */
router.delete('/sessions/:id', userController.revokeSession);

/**
 * DELETE /user/sessions
 * Revoke all sessions (logout everywhere)
 */
router.delete('/sessions', userController.revokeAllSessions);

/**
 * POST /user/mfa/enable
 * Enable MFA
 */
router.post('/mfa/enable', requireVerifiedEmail, userController.enableMfa);

/**
 * POST /user/mfa/disable
 * Disable MFA
 */
router.post('/mfa/disable', userController.disableMfa);

/**
 * GET /user/activity
 * Get activity log
 */
router.get('/activity', userController.getActivity);

/**
 * DELETE /user/account
 * Delete account
 */
router.delete('/account', userController.deleteAccount);

module.exports = router;

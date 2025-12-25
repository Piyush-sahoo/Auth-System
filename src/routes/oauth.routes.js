/**
 * 🛡️ OAuth Routes
 * All /oauth/* endpoints
 */

const express = require('express');
const router = express.Router();

const oauthController = require('../controllers/oauthController');

/**
 * GET /oauth/providers
 * List available OAuth providers
 */
router.get('/providers', oauthController.getProviders);

/**
 * GET /oauth/google
 * Initiate Google OAuth flow
 */
router.get('/google', oauthController.googleAuth);

/**
 * GET /oauth/google/callback
 * Google OAuth callback
 */
router.get('/google/callback', oauthController.googleCallback);

module.exports = router;

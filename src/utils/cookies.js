/**
 * 🛡️ Cookie Utilities
 * Secure cookie management for tokens
 */

const { env } = require('../config/env');

/**
 * Cookie options for access token
 */
const accessTokenCookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    signed: true,
    maxAge: 15 * 60 * 1000, // 15 minutes
    path: '/',
};

/**
 * Cookie options for refresh token
 */
const refreshTokenCookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    signed: true,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/auth', // Only sent to auth endpoints
};

/**
 * Set authentication cookies
 * @param {Response} res - Express response object
 * @param {string} accessToken - JWT access token
 * @param {string} refreshToken - Refresh token
 */
function setAuthCookies(res, accessToken, refreshToken) {
    res.cookie('accessToken', accessToken, accessTokenCookieOptions);
    res.cookie('refreshToken', refreshToken, refreshTokenCookieOptions);
}

/**
 * Clear authentication cookies
 * @param {Response} res - Express response object
 */
function clearAuthCookies(res) {
    res.clearCookie('accessToken', { path: '/' });
    res.clearCookie('refreshToken', { path: '/auth' });
}

/**
 * Get client info from request
 * @param {Request} req - Express request object
 * @returns {object} Device info
 */
function getDeviceInfo(req) {
    return {
        ip: req.headers['x-forwarded-for']?.split(',')[0] || req.ip,
        userAgent: req.headers['user-agent'] || 'Unknown',
        deviceType: detectDeviceType(req.headers['user-agent']),
    };
}

/**
 * Simple device type detection
 */
function detectDeviceType(userAgent) {
    if (!userAgent) return 'unknown';

    if (/mobile/i.test(userAgent)) return 'mobile';
    if (/tablet/i.test(userAgent)) return 'tablet';
    if (/bot|crawler|spider/i.test(userAgent)) return 'bot';

    return 'desktop';
}

module.exports = {
    accessTokenCookieOptions,
    refreshTokenCookieOptions,
    setAuthCookies,
    clearAuthCookies,
    getDeviceInfo,
};

/**
 * 🛡️ Request Logger Middleware
 * Log all incoming requests (sanitized)
 */

const { env } = require('../config/env');

/**
 * Fields to redact from logs
 */
const REDACTED_FIELDS = [
    'password',
    'newPassword',
    'currentPassword',
    'token',
    'accessToken',
    'refreshToken',
    'otp',
    'code',
    'secret',
];

/**
 * Redact sensitive fields from object
 */
function redactSensitive(obj) {
    if (!obj || typeof obj !== 'object') return obj;

    const redacted = { ...obj };

    for (const field of REDACTED_FIELDS) {
        if (redacted[field]) {
            redacted[field] = '[REDACTED]';
        }
    }

    return redacted;
}

/**
 * Request logger middleware
 */
function requestLogger(req, res, next) {
    const start = Date.now();

    // Log on response finish
    res.on('finish', () => {
        const duration = Date.now() - start;
        const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.ip;

        // Only log in development or for non-success responses
        if (env.NODE_ENV === 'development' || res.statusCode >= 400) {
            console.log(JSON.stringify({
                timestamp: new Date().toISOString(),
                method: req.method,
                path: req.path,
                statusCode: res.statusCode,
                duration: `${duration}ms`,
                ip,
                userId: req.userId || null,
                // Redact sensitive data from body
                body: env.NODE_ENV === 'development'
                    ? redactSensitive(req.body)
                    : undefined,
            }));
        }
    });

    next();
}

module.exports = {
    requestLogger,
    redactSensitive,
};

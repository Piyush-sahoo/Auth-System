/**
 * 🛡️ Rate Limiter Middleware
 * Protect against brute force and DDoS attacks
 */

const rateLimit = require('express-rate-limit');
const { getRedisClient, REDIS_KEYS } = require('../config/redis');
const { env } = require('../config/env');

/**
 * General API rate limiter
 */
const rateLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX_REQUESTS,
    message: {
        success: false,
        error: 'Too many requests, please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        // Use X-Forwarded-For if behind proxy, otherwise use IP
        return req.headers['x-forwarded-for']?.split(',')[0] || req.ip;
    },
});

/**
 * Strict rate limiter for login endpoint
 */
const loginRateLimiter = rateLimit({
    windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
    max: env.LOGIN_RATE_LIMIT_MAX,
    message: {
        success: false,
        error: 'Too many login attempts. Please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        // Rate limit by IP + email combination for login
        const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.ip;
        const email = req.body?.email || 'unknown';
        return `${ip}:${email}`;
    },
    skipSuccessfulRequests: false,
});

/**
 * Password reset rate limiter
 */
const passwordResetRateLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3, // 3 requests per hour
    message: {
        success: false,
        error: 'Too many password reset requests. Please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/**
 * Check if user account is locked out using Redis
 * @param {string} email - User email
 * @returns {Promise<{locked: boolean, remainingTime?: number}>}
 */
async function checkAccountLockout(email) {
    const redis = getRedisClient();
    const key = REDIS_KEYS.LOGIN_ATTEMPTS(email);

    const data = await redis.get(key);

    if (!data) {
        return { locked: false };
    }

    const { attempts, lockedUntil } = JSON.parse(data);

    if (lockedUntil && new Date(lockedUntil) > new Date()) {
        const remainingTime = Math.ceil((new Date(lockedUntil) - new Date()) / 1000);
        return { locked: true, remainingTime };
    }

    return { locked: false, attempts };
}

/**
 * Record a failed login attempt
 * @param {string} email - User email
 * @returns {Promise<{locked: boolean, attempts: number}>}
 */
async function recordFailedLogin(email) {
    const redis = getRedisClient();
    const key = REDIS_KEYS.LOGIN_ATTEMPTS(email);

    let data = await redis.get(key);
    let attempts = 1;
    let lockedUntil = null;

    if (data) {
        const parsed = JSON.parse(data);
        attempts = (parsed.attempts || 0) + 1;
    }

    // Lock account after max attempts
    if (attempts >= env.MAX_LOGIN_ATTEMPTS) {
        lockedUntil = new Date();
        lockedUntil.setMinutes(lockedUntil.getMinutes() + env.LOCKOUT_DURATION_MINUTES);
    }

    // Store with expiry (lockout duration + buffer)
    const expiry = (env.LOCKOUT_DURATION_MINUTES + 5) * 60;
    await redis.set(key, JSON.stringify({ attempts, lockedUntil }), 'EX', expiry);

    return { locked: !!lockedUntil, attempts };
}

/**
 * Clear login attempts after successful login
 * @param {string} email - User email
 */
async function clearLoginAttempts(email) {
    const redis = getRedisClient();
    await redis.del(REDIS_KEYS.LOGIN_ATTEMPTS(email));
}

module.exports = {
    rateLimiter,
    loginRateLimiter,
    passwordResetRateLimiter,
    checkAccountLockout,
    recordFailedLogin,
    clearLoginAttempts,
};

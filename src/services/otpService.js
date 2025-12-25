/**
 * 🛡️ OTP Service
 * Email OTP generation and verification using Redis
 */

const crypto = require('crypto');
const { getRedisClient, REDIS_KEYS } = require('../config/redis');
const { env } = require('../config/env');
const { hashToken } = require('./hashService');

/**
 * Generate a 6-digit OTP
 * @returns {string} 6-digit numeric code
 */
function generateOTP() {
    // Use crypto for secure random number generation
    return crypto.randomInt(100000, 999999).toString();
}

/**
 * Store OTP in Redis with expiry
 * @param {string} email - User's email
 * @param {string} otp - The OTP code
 * @param {string} purpose - Purpose: 'verify_email', 'reset_password', 'login_mfa'
 */
async function storeOTP(email, otp, purpose = 'verify_email') {
    const redis = getRedisClient();
    const key = `${REDIS_KEYS.OTP(email)}:${purpose}`;

    // Hash the OTP before storing (so even if Redis is compromised, OTPs are safe)
    const hashedOTP = hashToken(otp);

    // Store with expiry (default 5 minutes)
    const expirySeconds = env.OTP_EXPIRY_MINUTES * 60;

    await redis.set(key, hashedOTP, 'EX', expirySeconds);

    // Reset attempt counter
    await redis.set(REDIS_KEYS.OTP_ATTEMPTS(email), '0', 'EX', expirySeconds);

    return true;
}

/**
 * Verify OTP
 * @param {string} email - User's email
 * @param {string} otp - OTP to verify
 * @param {string} purpose - Purpose of the OTP
 * @returns {Promise<{valid: boolean, error?: string}>}
 */
async function verifyOTP(email, otp, purpose = 'verify_email') {
    const redis = getRedisClient();
    const key = `${REDIS_KEYS.OTP(email)}:${purpose}`;
    const attemptsKey = REDIS_KEYS.OTP_ATTEMPTS(email);

    // Check attempt count
    const attempts = parseInt(await redis.get(attemptsKey) || '0', 10);

    if (attempts >= 5) {
        // Too many attempts - invalidate the OTP
        await redis.del(key);
        return { valid: false, error: 'Too many attempts. Please request a new code.' };
    }

    // Get stored hash
    const storedHash = await redis.get(key);

    if (!storedHash) {
        return { valid: false, error: 'Code expired or not found. Please request a new code.' };
    }

    // Hash input OTP and compare
    const inputHash = hashToken(otp);

    if (inputHash !== storedHash) {
        // Increment attempts
        await redis.incr(attemptsKey);
        return { valid: false, error: 'Invalid code. Please try again.' };
    }

    // Valid - delete the OTP (one-time use)
    await redis.del(key);
    await redis.del(attemptsKey);

    return { valid: true };
}

/**
 * Invalidate OTP (e.g., when user requests a new one)
 * @param {string} email - User's email
 * @param {string} purpose - Purpose of the OTP
 */
async function invalidateOTP(email, purpose = 'verify_email') {
    const redis = getRedisClient();
    const key = `${REDIS_KEYS.OTP(email)}:${purpose}`;
    await redis.del(key);
}

module.exports = {
    generateOTP,
    storeOTP,
    verifyOTP,
    invalidateOTP,
};

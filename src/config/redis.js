/**
 * 🛡️ Redis Client Configuration
 * For OTPs, rate limiting, and session caching
 */

const Redis = require('ioredis');
const { env } = require('./env');

let redis = null;

/**
 * Get Redis client instance (singleton)
 */
function getRedisClient() {
    if (redis) return redis;

    redis = new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: 3,
        retryDelayOnFailover: 100,
        enableReadyCheck: true,
        lazyConnect: true,
    });

    redis.on('connect', () => {
        console.log('✅ Redis connected');
    });

    redis.on('error', (err) => {
        console.error('❌ Redis error:', err.message);
    });

    redis.on('close', () => {
        console.log('🔌 Redis connection closed');
    });

    return redis;
}

/**
 * Redis key prefixes for organization
 */
const REDIS_KEYS = {
    OTP: (email) => `otp:${email}`,
    OTP_ATTEMPTS: (email) => `otp_attempts:${email}`,
    RATE_LIMIT: (ip) => `rate_limit:${ip}`,
    LOGIN_ATTEMPTS: (email) => `login_attempts:${email}`,
    SESSION: (userId) => `session:${userId}`,
    BLACKLIST: (tokenId) => `blacklist:${tokenId}`,
};

module.exports = {
    getRedisClient,
    REDIS_KEYS,
};

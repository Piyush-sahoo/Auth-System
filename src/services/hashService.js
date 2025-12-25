/**
 * 🛡️ Hash Service
 * Password hashing with bcrypt + salt
 */

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { env } = require('../config/env');

/**
 * Generate a random salt
 * @returns {string} Random 32-byte hex string
 */
function generateSalt() {
    return crypto.randomBytes(16).toString('hex');
}

/**
 * Hash a password with bcrypt
 * @param {string} password - Plain text password
 * @param {string} salt - User's unique salt
 * @returns {Promise<string>} Hashed password
 */
async function hashPassword(password, salt) {
    // Combine password with salt before hashing
    const saltedPassword = password + salt;
    return bcrypt.hash(saltedPassword, env.BCRYPT_ROUNDS);
}

/**
 * Verify a password against stored hash
 * @param {string} password - Plain text password to verify
 * @param {string} salt - User's salt
 * @param {string} storedHash - Stored password hash
 * @returns {Promise<boolean>} True if password matches
 */
async function verifyPassword(password, salt, storedHash) {
    const saltedPassword = password + salt;
    return bcrypt.compare(saltedPassword, storedHash);
}

/**
 * Generate a secure random token
 * @param {number} length - Length in bytes (default 32)
 * @returns {string} Random hex string
 */
function generateSecureToken(length = 32) {
    return crypto.randomBytes(length).toString('hex');
}

/**
 * Hash a token for storage (one-way, for refresh tokens)
 * @param {string} token - Token to hash
 * @returns {string} SHA-256 hash
 */
function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

module.exports = {
    generateSalt,
    hashPassword,
    verifyPassword,
    generateSecureToken,
    hashToken,
};

/**
 * 🛡️ Token Service
 * JWT Access Tokens & Refresh Token Management
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { env } = require('../config/env');
const { prisma } = require('../config/database');
const { hashToken } = require('./hashService');

/**
 * Generate JWT Access Token
 * @param {object} payload - Data to encode in token
 * @returns {string} JWT token
 */
function generateAccessToken(payload) {
    return jwt.sign(
        {
            userId: payload.userId,
            email: payload.email,
            role: payload.role,
            type: 'access',
        },
        env.JWT_ACCESS_SECRET,
        {
            expiresIn: env.JWT_ACCESS_EXPIRY,
            issuer: 'authforge',
            audience: 'authforge-api',
        }
    );
}

/**
 * Generate Refresh Token (opaque random string)
 * @returns {string} Random 64-character token
 */
function generateRefreshToken() {
    return crypto.randomBytes(32).toString('hex');
}

/**
 * Verify Access Token
 * @param {string} token - JWT to verify
 * @returns {object|null} Decoded payload or null if invalid
 */
function verifyAccessToken(token) {
    try {
        const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
            issuer: 'authforge',
            audience: 'authforge-api',
        });

        if (decoded.type !== 'access') {
            return null;
        }

        return decoded;
    } catch (error) {
        return null;
    }
}

/**
 * Store refresh token in database
 * @param {string} userId - User ID
 * @param {string} token - Raw refresh token
 * @param {object} deviceInfo - Device information
 * @returns {Promise<object>} Created token record
 */
async function storeRefreshToken(userId, token, deviceInfo = {}) {
    const tokenHash = hashToken(token);
    const expiresAt = new Date();

    // Parse expiry (e.g., "7d" -> 7 days)
    const match = env.JWT_REFRESH_EXPIRY.match(/^(\d+)([dhms])$/);
    if (match) {
        const value = parseInt(match[1], 10);
        const unit = match[2];

        switch (unit) {
            case 'd': expiresAt.setDate(expiresAt.getDate() + value); break;
            case 'h': expiresAt.setHours(expiresAt.getHours() + value); break;
            case 'm': expiresAt.setMinutes(expiresAt.getMinutes() + value); break;
            case 's': expiresAt.setSeconds(expiresAt.getSeconds() + value); break;
        }
    } else {
        // Default to 7 days
        expiresAt.setDate(expiresAt.getDate() + 7);
    }

    return prisma.refreshToken.create({
        data: {
            userId,
            tokenHash,
            deviceInfo,
            expiresAt,
        },
    });
}

/**
 * Validate refresh token and return user
 * @param {string} token - Raw refresh token
 * @returns {Promise<object|null>} User object or null
 */
async function validateRefreshToken(token) {
    const tokenHash = hashToken(token);

    const storedToken = await prisma.refreshToken.findFirst({
        where: {
            tokenHash,
            revoked: false,
            expiresAt: { gt: new Date() },
        },
        include: {
            user: true,
        },
    });

    if (!storedToken) {
        return null;
    }

    return storedToken;
}

/**
 * Revoke a refresh token
 * @param {string} tokenHash - Hash of the token to revoke
 */
async function revokeRefreshToken(tokenHash) {
    await prisma.refreshToken.updateMany({
        where: { tokenHash },
        data: {
            revoked: true,
            revokedAt: new Date(),
        },
    });
}

/**
 * Revoke all refresh tokens for a user
 * @param {string} userId - User ID
 */
async function revokeAllUserTokens(userId) {
    await prisma.refreshToken.updateMany({
        where: { userId, revoked: false },
        data: {
            revoked: true,
            revokedAt: new Date(),
        },
    });
}

/**
 * Rotate refresh token (issue new, revoke old)
 * @param {string} oldToken - Current refresh token
 * @param {object} deviceInfo - Device information
 * @returns {Promise<{accessToken, refreshToken, user}|null>}
 */
async function rotateRefreshToken(oldToken, deviceInfo = {}) {
    const tokenData = await validateRefreshToken(oldToken);

    if (!tokenData || !tokenData.user) {
        return null;
    }

    // Check if user is still active
    if (tokenData.user.status !== 'ACTIVE') {
        await revokeRefreshToken(tokenData.tokenHash);
        return null;
    }

    // Revoke old token
    await revokeRefreshToken(tokenData.tokenHash);

    // Generate new tokens
    const newRefreshToken = generateRefreshToken();
    const accessToken = generateAccessToken({
        userId: tokenData.user.id,
        email: tokenData.user.email,
        role: tokenData.user.role,
    });

    // Store new refresh token
    await storeRefreshToken(tokenData.user.id, newRefreshToken, deviceInfo);

    return {
        accessToken,
        refreshToken: newRefreshToken,
        user: tokenData.user,
    };
}

module.exports = {
    generateAccessToken,
    generateRefreshToken,
    verifyAccessToken,
    storeRefreshToken,
    validateRefreshToken,
    revokeRefreshToken,
    revokeAllUserTokens,
    rotateRefreshToken,
};

/**
 * 🛡️ Authentication Middleware
 * JWT verification and user context
 */

const { verifyAccessToken } = require('../services/tokenService');
const { prisma } = require('../config/database');
const { Errors } = require('./errorHandler');

/**
 * Authenticate request using JWT from cookie or header
 */
async function authenticate(req, res, next) {
    try {
        // Try to get token from cookie first, then Authorization header
        let token = req.signedCookies?.accessToken;

        if (!token) {
            const authHeader = req.headers.authorization;
            if (authHeader && authHeader.startsWith('Bearer ')) {
                token = authHeader.substring(7);
            }
        }

        if (!token) {
            throw Errors.unauthorized('No authentication token provided');
        }

        // Verify token
        const decoded = verifyAccessToken(token);

        if (!decoded) {
            throw Errors.unauthorized('Invalid or expired token');
        }

        // Get user from database
        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                status: true,
                emailVerified: true,
                mfaEnabled: true,
            },
        });

        if (!user) {
            throw Errors.unauthorized('User not found');
        }

        if (user.status !== 'ACTIVE') {
            throw Errors.forbidden('Account is not active');
        }

        // Attach user to request
        req.user = user;
        req.userId = user.id;

        next();
    } catch (error) {
        next(error);
    }
}

/**
 * Optional authentication - doesn't fail if no token
 */
async function optionalAuth(req, res, next) {
    try {
        let token = req.signedCookies?.accessToken;

        if (!token) {
            const authHeader = req.headers.authorization;
            if (authHeader && authHeader.startsWith('Bearer ')) {
                token = authHeader.substring(7);
            }
        }

        if (token) {
            const decoded = verifyAccessToken(token);

            if (decoded) {
                const user = await prisma.user.findUnique({
                    where: { id: decoded.userId },
                    select: {
                        id: true,
                        email: true,
                        name: true,
                        role: true,
                        status: true,
                    },
                });

                if (user && user.status === 'ACTIVE') {
                    req.user = user;
                    req.userId = user.id;
                }
            }
        }

        next();
    } catch (error) {
        // Ignore auth errors for optional auth
        next();
    }
}

/**
 * Require email verification
 */
function requireVerifiedEmail(req, res, next) {
    if (!req.user?.emailVerified) {
        return next(Errors.forbidden('Please verify your email address'));
    }
    next();
}

module.exports = {
    authenticate,
    optionalAuth,
    requireVerifiedEmail,
};

/**
 * 🛡️ Authorization Middleware
 * Role-Based Access Control (RBAC)
 */

const { Errors } = require('./errorHandler');

/**
 * Role hierarchy (higher roles inherit lower permissions)
 */
const ROLE_HIERARCHY = {
    USER: 0,
    MODERATOR: 1,
    ADMIN: 2,
    SUPER_ADMIN: 3,
};

/**
 * Check if user has required role
 * @param {...string} allowedRoles - Roles that can access the resource
 */
function authorize(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return next(Errors.unauthorized('Authentication required'));
        }

        const userRole = req.user.role;

        // Check if user has one of the allowed roles
        const hasRole = allowedRoles.some(role => {
            // Exact match
            if (userRole === role) return true;

            // Higher role check (ADMIN can access MODERATOR routes)
            if (ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[role]) {
                return true;
            }

            return false;
        });

        if (!hasRole) {
            return next(Errors.forbidden('You do not have permission to access this resource'));
        }

        next();
    };
}

/**
 * Require exact role (no hierarchy)
 * @param {...string} roles - Exact roles required
 */
function requireExactRole(...roles) {
    return (req, res, next) => {
        if (!req.user) {
            return next(Errors.unauthorized('Authentication required'));
        }

        if (!roles.includes(req.user.role)) {
            return next(Errors.forbidden('You do not have permission to access this resource'));
        }

        next();
    };
}

/**
 * Require user to be the owner of a resource OR admin
 * @param {Function} getOwnerId - Function to extract owner ID from request
 */
function authorizeOwnerOrAdmin(getOwnerId) {
    return async (req, res, next) => {
        if (!req.user) {
            return next(Errors.unauthorized('Authentication required'));
        }

        const ownerId = await getOwnerId(req);
        const isOwner = req.user.id === ownerId;
        const isAdmin = ROLE_HIERARCHY[req.user.role] >= ROLE_HIERARCHY.ADMIN;

        if (!isOwner && !isAdmin) {
            return next(Errors.forbidden('You can only access your own resources'));
        }

        next();
    };
}

module.exports = {
    authorize,
    requireExactRole,
    authorizeOwnerOrAdmin,
    ROLE_HIERARCHY,
};

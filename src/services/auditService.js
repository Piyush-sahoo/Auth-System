/**
 * 🛡️ Audit Service
 * Log all security-relevant events
 */

const { prisma } = require('../config/database');
const { env } = require('../config/env');

/**
 * Audit event types
 */
const AuditEventType = {
    // Authentication
    REGISTER: 'user.register',
    LOGIN_SUCCESS: 'user.login.success',
    LOGIN_FAILED: 'user.login.failed',
    LOGOUT: 'user.logout',

    // Password
    PASSWORD_CHANGE: 'user.password.change',
    PASSWORD_RESET_REQUEST: 'user.password.reset.request',
    PASSWORD_RESET_SUCCESS: 'user.password.reset.success',

    // Email/Verification
    EMAIL_VERIFY: 'user.email.verify',
    EMAIL_VERIFY_FAILED: 'user.email.verify.failed',

    // MFA
    MFA_ENABLE: 'user.mfa.enable',
    MFA_DISABLE: 'user.mfa.disable',
    MFA_VERIFY_SUCCESS: 'user.mfa.verify.success',
    MFA_VERIFY_FAILED: 'user.mfa.verify.failed',

    // Tokens
    TOKEN_REFRESH: 'token.refresh',
    TOKEN_REVOKE: 'token.revoke',
    TOKEN_REVOKE_ALL: 'token.revoke.all',

    // OAuth
    OAUTH_LINK: 'oauth.link',
    OAUTH_UNLINK: 'oauth.unlink',

    // Security
    ACCOUNT_LOCKOUT: 'security.account.lockout',
    SUSPICIOUS_ACTIVITY: 'security.suspicious',
};

/**
 * Log an audit event
 * @param {object} params - Event parameters
 * @param {string} params.eventType - Type of event
 * @param {string} params.userId - User ID (optional for failed logins)
 * @param {string} params.ipAddress - Client IP
 * @param {string} params.userAgent - Client user agent
 * @param {object} params.metadata - Additional event data
 * @param {boolean} params.success - Whether the action was successful
 */
async function logEvent({
    eventType,
    userId = null,
    ipAddress = null,
    userAgent = null,
    metadata = {},
    success = true,
}) {
    if (!env.ENABLE_AUDIT_LOGGING) {
        return;
    }

    try {
        await prisma.auditLog.create({
            data: {
                eventType,
                userId,
                ipAddress,
                userAgent,
                metadata,
                success,
            },
        });
    } catch (error) {
        // Don't fail the main request if audit logging fails
        console.error('Audit logging failed:', error.message);
    }
}

/**
 * Get audit logs for a user
 * @param {string} userId - User ID
 * @param {object} options - Query options
 * @returns {Promise<object[]>} Audit logs
 */
async function getUserAuditLogs(userId, options = {}) {
    const { limit = 50, offset = 0, eventType = null } = options;

    const where = { userId };
    if (eventType) {
        where.eventType = eventType;
    }

    return prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
    });
}

/**
 * Get recent security events (for admin dashboard)
 * @param {object} options - Query options
 * @returns {Promise<object[]>} Security events
 */
async function getSecurityEvents(options = {}) {
    const { limit = 100, hours = 24 } = options;

    const since = new Date();
    since.setHours(since.getHours() - hours);

    return prisma.auditLog.findMany({
        where: {
            createdAt: { gte: since },
            OR: [
                { success: false },
                { eventType: { startsWith: 'security.' } },
            ],
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: {
            user: {
                select: { id: true, email: true },
            },
        },
    });
}

module.exports = {
    AuditEventType,
    logEvent,
    getUserAuditLogs,
    getSecurityEvents,
};

/**
 * 🛡️ Constants
 * Application-wide constants and magic numbers
 */

module.exports = {
    // User roles
    ROLES: {
        USER: 'USER',
        MODERATOR: 'MODERATOR',
        ADMIN: 'ADMIN',
        SUPER_ADMIN: 'SUPER_ADMIN',
    },

    // User status
    USER_STATUS: {
        ACTIVE: 'ACTIVE',
        SUSPENDED: 'SUSPENDED',
        DELETED: 'DELETED',
        PENDING_VERIFICATION: 'PENDING_VERIFICATION',
    },

    // Token types
    TOKEN_TYPES: {
        ACCESS: 'access',
        REFRESH: 'refresh',
    },

    // OTP purposes
    OTP_PURPOSE: {
        VERIFY_EMAIL: 'verify_email',
        RESET_PASSWORD: 'reset_password',
        LOGIN_MFA: 'login_mfa',
    },

    // OAuth providers
    OAUTH_PROVIDERS: {
        GOOGLE: 'google',
        GITHUB: 'github',
    },

    // Cookie names
    COOKIES: {
        ACCESS_TOKEN: 'accessToken',
        REFRESH_TOKEN: 'refreshToken',
    },

    // Time constants (in milliseconds)
    TIME: {
        SECOND: 1000,
        MINUTE: 60 * 1000,
        HOUR: 60 * 60 * 1000,
        DAY: 24 * 60 * 60 * 1000,
        WEEK: 7 * 24 * 60 * 60 * 1000,
    },
};

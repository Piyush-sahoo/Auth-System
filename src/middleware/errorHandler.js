/**
 * 🛡️ Error Handler Middleware
 * Centralized error handling
 */

const { env } = require('../config/env');

/**
 * Custom API Error class
 */
class ApiError extends Error {
    constructor(statusCode, message, details = null) {
        super(message);
        this.statusCode = statusCode;
        this.details = details;
        this.isOperational = true;
    }
}

/**
 * Common error factory methods
 */
const Errors = {
    badRequest: (message = 'Bad Request', details = null) =>
        new ApiError(400, message, details),

    unauthorized: (message = 'Unauthorized') =>
        new ApiError(401, message),

    forbidden: (message = 'Forbidden') =>
        new ApiError(403, message),

    notFound: (message = 'Not Found') =>
        new ApiError(404, message),

    conflict: (message = 'Conflict') =>
        new ApiError(409, message),

    tooManyRequests: (message = 'Too Many Requests') =>
        new ApiError(429, message),

    internal: (message = 'Internal Server Error') =>
        new ApiError(500, message),
};

/**
 * Error handler middleware
 */
function errorHandler(err, req, res, next) {
    // Log error
    console.error('❌ Error:', {
        message: err.message,
        stack: env.NODE_ENV === 'development' ? err.stack : undefined,
        path: req.path,
        method: req.method,
    });

    // Handle known API errors
    if (err instanceof ApiError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
            details: err.details,
        });
    }

    // Handle Prisma errors
    if (err.code === 'P2002') {
        return res.status(409).json({
            success: false,
            error: 'A record with this value already exists',
        });
    }

    if (err.code === 'P2025') {
        return res.status(404).json({
            success: false,
            error: 'Record not found',
        });
    }

    // Handle JWT errors
    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            success: false,
            error: 'Invalid token',
        });
    }

    if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
            success: false,
            error: 'Token expired',
        });
    }

    // Handle Zod validation errors
    if (err.name === 'ZodError') {
        return res.status(400).json({
            success: false,
            error: 'Validation failed',
            details: err.errors.map(e => ({
                field: e.path.join('.'),
                message: e.message,
            })),
        });
    }

    // Default error response
    res.status(500).json({
        success: false,
        error: env.NODE_ENV === 'production'
            ? 'An unexpected error occurred'
            : err.message,
    });
}

/**
 * Async handler wrapper to catch errors
 */
function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}

module.exports = {
    ApiError,
    Errors,
    errorHandler,
    asyncHandler,
};

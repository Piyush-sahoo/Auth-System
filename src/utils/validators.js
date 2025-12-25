/**
 * 🛡️ Input Validators
 * Zod schemas for request validation
 */

const { z } = require('zod');

/**
 * Email validation
 */
const emailSchema = z
    .string()
    .email('Invalid email address')
    .toLowerCase()
    .trim();

/**
 * Password validation (strong password requirements)
 */
const passwordSchema = z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

/**
 * Simple password (for login - less restrictive)
 */
const loginPasswordSchema = z
    .string()
    .min(1, 'Password is required')
    .max(128, 'Password is too long');

/**
 * OTP validation
 */
const otpSchema = z
    .string()
    .length(6, 'OTP must be 6 digits')
    .regex(/^\d+$/, 'OTP must contain only numbers');

/**
 * Registration schema
 */
const registerSchema = z.object({
    email: emailSchema,
    password: passwordSchema,
    name: z.string().min(1).max(100).optional(),
});

/**
 * Login schema
 */
const loginSchema = z.object({
    email: emailSchema,
    password: loginPasswordSchema,
});

/**
 * Email verification schema
 */
const verifyEmailSchema = z.object({
    email: emailSchema,
    otp: otpSchema,
});

/**
 * Resend OTP schema
 */
const resendOtpSchema = z.object({
    email: emailSchema,
    purpose: z.enum(['verify_email', 'reset_password', 'login_mfa']).optional(),
});

/**
 * Forgot password schema
 */
const forgotPasswordSchema = z.object({
    email: emailSchema,
});

/**
 * Reset password schema
 */
const resetPasswordSchema = z.object({
    email: emailSchema,
    otp: otpSchema,
    newPassword: passwordSchema,
});

/**
 * Change password schema
 */
const changePasswordSchema = z.object({
    currentPassword: loginPasswordSchema,
    newPassword: passwordSchema,
});

/**
 * MFA verification schema
 */
const verifyMfaSchema = z.object({
    email: emailSchema,
    otp: otpSchema,
    sessionToken: z.string().min(1, 'Session token is required'),
});

/**
 * Validate request body against schema
 * @param {z.ZodSchema} schema - Zod schema to validate against
 */
function validate(schema) {
    return (req, res, next) => {
        try {
            req.body = schema.parse(req.body);
            next();
        } catch (error) {
            next(error);
        }
    };
}

module.exports = {
    emailSchema,
    passwordSchema,
    otpSchema,
    registerSchema,
    loginSchema,
    verifyEmailSchema,
    resendOtpSchema,
    forgotPasswordSchema,
    resetPasswordSchema,
    changePasswordSchema,
    verifyMfaSchema,
    validate,
};

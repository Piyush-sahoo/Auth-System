/**
 * 🛡️ Email Service
 * Send emails using Nodemailer
 */

const nodemailer = require('nodemailer');
const { env } = require('../config/env');

// Create transporter
let transporter = null;

function getTransporter() {
    if (transporter) return transporter;

    transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: env.SMTP_USER ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
        } : undefined,
    });

    return transporter;
}

/**
 * Send verification email with OTP
 * @param {string} to - Recipient email
 * @param {string} otp - OTP code
 * @param {string} name - User's name (optional)
 */
async function sendVerificationEmail(to, otp, name = 'User') {
    const transport = getTransporter();

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
        .header h1 { color: white; margin: 0; }
        .content { background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; }
        .otp-box { background: white; border: 2px dashed #667eea; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px; }
        .otp-code { font-size: 32px; font-weight: bold; color: #667eea; letter-spacing: 8px; }
        .footer { text-align: center; color: #666; font-size: 12px; margin-top: 20px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🛡️ AuthForge</h1>
        </div>
        <div class="content">
          <h2>Hello ${name}!</h2>
          <p>Your verification code is:</p>
          <div class="otp-box">
            <span class="otp-code">${otp}</span>
          </div>
          <p>This code will expire in <strong>${env.OTP_EXPIRY_MINUTES} minutes</strong>.</p>
          <p>If you didn't request this code, please ignore this email.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} AuthForge. All rights reserved.</p>
          <p>This is an automated email, please do not reply.</p>
        </div>
      </div>
    </body>
    </html>
  `;

    await transport.sendMail({
        from: `"AuthForge" <${env.EMAIL_FROM}>`,
        to,
        subject: `🔐 Your verification code: ${otp}`,
        html,
        text: `Your AuthForge verification code is: ${otp}. This code will expire in ${env.OTP_EXPIRY_MINUTES} minutes.`,
    });
}

/**
 * Send password reset email with OTP
 * @param {string} to - Recipient email
 * @param {string} otp - OTP code
 */
async function sendPasswordResetEmail(to, otp) {
    const transport = getTransporter();

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
        .header h1 { color: white; margin: 0; }
        .content { background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; }
        .otp-box { background: white; border: 2px dashed #f5576c; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px; }
        .otp-code { font-size: 32px; font-weight: bold; color: #f5576c; letter-spacing: 8px; }
        .warning { background: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 8px; margin: 15px 0; }
        .footer { text-align: center; color: #666; font-size: 12px; margin-top: 20px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔑 Password Reset</h1>
        </div>
        <div class="content">
          <h2>Password Reset Request</h2>
          <p>We received a request to reset your password. Use this code:</p>
          <div class="otp-box">
            <span class="otp-code">${otp}</span>
          </div>
          <p>This code will expire in <strong>${env.OTP_EXPIRY_MINUTES} minutes</strong>.</p>
          <div class="warning">
            ⚠️ <strong>Security Notice:</strong> If you didn't request a password reset, please ignore this email and ensure your account is secure.
          </div>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} AuthForge. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

    await transport.sendMail({
        from: `"AuthForge" <${env.EMAIL_FROM}>`,
        to,
        subject: `🔑 Password Reset Code: ${otp}`,
        html,
        text: `Your password reset code is: ${otp}. This code will expire in ${env.OTP_EXPIRY_MINUTES} minutes. If you didn't request this, please ignore this email.`,
    });
}

/**
 * Send login MFA email with OTP
 * @param {string} to - Recipient email
 * @param {string} otp - OTP code
 * @param {object} loginInfo - Login attempt info (ip, device)
 */
async function sendMFAEmail(to, otp, loginInfo = {}) {
    const transport = getTransporter();

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
        .header h1 { color: white; margin: 0; }
        .content { background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; }
        .otp-box { background: white; border: 2px dashed #11998e; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px; }
        .otp-code { font-size: 32px; font-weight: bold; color: #11998e; letter-spacing: 8px; }
        .info-box { background: #e7f3ff; padding: 15px; border-radius: 8px; margin: 15px 0; }
        .footer { text-align: center; color: #666; font-size: 12px; margin-top: 20px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔐 Login Verification</h1>
        </div>
        <div class="content">
          <h2>Verify Your Login</h2>
          <p>A login attempt was detected. Enter this code to continue:</p>
          <div class="otp-box">
            <span class="otp-code">${otp}</span>
          </div>
          <p>This code will expire in <strong>${env.OTP_EXPIRY_MINUTES} minutes</strong>.</p>
          ${loginInfo.ip ? `
          <div class="info-box">
            <strong>Login Details:</strong><br>
            📍 IP: ${loginInfo.ip}<br>
            ${loginInfo.device ? `📱 Device: ${loginInfo.device}` : ''}
          </div>
          ` : ''}
          <p>If this wasn't you, please change your password immediately.</p>
        </div>
        <div class="footer">
          <p>© ${new Date().getFullYear()} AuthForge. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

    await transport.sendMail({
        from: `"AuthForge" <${env.EMAIL_FROM}>`,
        to,
        subject: `🔐 Login Verification Code: ${otp}`,
        html,
        text: `Your login verification code is: ${otp}. This code will expire in ${env.OTP_EXPIRY_MINUTES} minutes.`,
    });
}

module.exports = {
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendMFAEmail,
};

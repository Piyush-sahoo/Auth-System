/**
 * 🛡️ OAuth Controller
 * Handles Google OAuth authentication
 */

const { prisma } = require('../config/database');
const { env } = require('../config/env');
const { generateAccessToken, generateRefreshToken, storeRefreshToken } = require('../services/tokenService');
const { logEvent, AuditEventType } = require('../services/auditService');
const { setAuthCookies, getDeviceInfo } = require('../utils/cookies');
const { Errors, asyncHandler } = require('../middleware/errorHandler');

// For token exchange with Google
const https = require('https');

/**
 * GET /oauth/google
 * Redirect to Google OAuth consent screen
 */
const googleAuth = asyncHandler(async (req, res) => {
    if (!env.GOOGLE_CLIENT_ID) {
        throw Errors.internal('Google OAuth not configured');
    }

    const params = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: env.GOOGLE_CALLBACK_URL,
        response_type: 'code',
        scope: 'email profile',
        access_type: 'offline',
        prompt: 'consent',
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    res.redirect(authUrl);
});

/**
 * GET /oauth/google/callback
 * Handle Google OAuth callback
 */
const googleCallback = asyncHandler(async (req, res) => {
    const { code, error } = req.query;
    const deviceInfo = getDeviceInfo(req);

    if (error) {
        return res.redirect(`${env.FRONTEND_URL}/login?error=${encodeURIComponent(error)}`);
    }

    if (!code) {
        return res.redirect(`${env.FRONTEND_URL}/login?error=no_code`);
    }

    try {
        // Exchange code for tokens
        const tokens = await exchangeGoogleCode(code);

        if (!tokens.id_token) {
            throw new Error('No id_token received from Google');
        }

        // Decode the ID token to get user info
        const userInfo = decodeJWT(tokens.id_token);

        if (!userInfo.email) {
            throw new Error('No email in Google response');
        }

        // Find or create user
        let user = await prisma.user.findUnique({
            where: { email: userInfo.email },
            include: { oauthAccounts: true },
        });

        if (!user) {
            // Create new user
            user = await prisma.user.create({
                data: {
                    email: userInfo.email,
                    name: userInfo.name,
                    avatarUrl: userInfo.picture,
                    emailVerified: true, // Google verified the email
                    status: 'ACTIVE',
                    oauthAccounts: {
                        create: {
                            provider: 'google',
                            providerAccountId: userInfo.sub,
                            accessToken: tokens.access_token,
                            refreshToken: tokens.refresh_token,
                            expiresAt: tokens.expires_in
                                ? new Date(Date.now() + tokens.expires_in * 1000)
                                : null,
                        },
                    },
                },
                include: { oauthAccounts: true },
            });

            await logEvent({
                eventType: AuditEventType.REGISTER,
                userId: user.id,
                ipAddress: deviceInfo.ip,
                userAgent: deviceInfo.userAgent,
                metadata: { method: 'google_oauth' },
            });
        } else {
            // Check if Google account is linked
            const googleAccount = user.oauthAccounts.find(a => a.provider === 'google');

            if (!googleAccount) {
                // Link Google account
                await prisma.oAuthAccount.create({
                    data: {
                        userId: user.id,
                        provider: 'google',
                        providerAccountId: userInfo.sub,
                        accessToken: tokens.access_token,
                        refreshToken: tokens.refresh_token,
                        expiresAt: tokens.expires_in
                            ? new Date(Date.now() + tokens.expires_in * 1000)
                            : null,
                    },
                });

                await logEvent({
                    eventType: AuditEventType.OAUTH_LINK,
                    userId: user.id,
                    ipAddress: deviceInfo.ip,
                    userAgent: deviceInfo.userAgent,
                    metadata: { provider: 'google' },
                });
            } else {
                // Update existing OAuth account
                await prisma.oAuthAccount.update({
                    where: { id: googleAccount.id },
                    data: {
                        accessToken: tokens.access_token,
                        refreshToken: tokens.refresh_token || googleAccount.refreshToken,
                        expiresAt: tokens.expires_in
                            ? new Date(Date.now() + tokens.expires_in * 1000)
                            : googleAccount.expiresAt,
                    },
                });
            }

            // Update user info if changed
            if (userInfo.name || userInfo.picture) {
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        name: user.name || userInfo.name,
                        avatarUrl: user.avatarUrl || userInfo.picture,
                    },
                });
            }
        }

        // Check if user is active
        if (user.status !== 'ACTIVE') {
            return res.redirect(`${env.FRONTEND_URL}/login?error=account_suspended`);
        }

        // Generate our own tokens
        const accessToken = generateAccessToken({
            userId: user.id,
            email: user.email,
            role: user.role,
        });
        const refreshToken = generateRefreshToken();

        // Store refresh token
        await storeRefreshToken(user.id, refreshToken, deviceInfo);

        // Set cookies
        setAuthCookies(res, accessToken, refreshToken);

        // Log successful login
        await logEvent({
            eventType: AuditEventType.LOGIN_SUCCESS,
            userId: user.id,
            ipAddress: deviceInfo.ip,
            userAgent: deviceInfo.userAgent,
            metadata: { method: 'google_oauth' },
        });

        // Redirect to frontend with success
        res.redirect(`${env.FRONTEND_URL}/oauth/callback?success=true`);
    } catch (error) {
        console.error('Google OAuth error:', error.message);
        res.redirect(`${env.FRONTEND_URL}/login?error=${encodeURIComponent('OAuth failed')}`);
    }
});

/**
 * Exchange authorization code for tokens
 */
async function exchangeGoogleCode(code) {
    return new Promise((resolve, reject) => {
        const postData = new URLSearchParams({
            code,
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: env.GOOGLE_CALLBACK_URL,
            grant_type: 'authorization_code',
        }).toString();

        const options = {
            hostname: 'oauth2.googleapis.com',
            path: '/token',
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': Buffer.byteLength(postData),
            },
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (e) {
                    reject(new Error('Failed to parse Google response'));
                }
            });
        });

        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

/**
 * Decode JWT without verification (Google already verified it)
 */
function decodeJWT(token) {
    const parts = token.split('.');
    if (parts.length !== 3) {
        throw new Error('Invalid JWT format');
    }

    const payload = Buffer.from(parts[1], 'base64').toString('utf8');
    return JSON.parse(payload);
}

/**
 * GET /oauth/providers
 * Get available OAuth providers
 */
const getProviders = asyncHandler(async (req, res) => {
    const providers = [];

    if (env.ENABLE_OAUTH_GOOGLE && env.GOOGLE_CLIENT_ID) {
        providers.push({
            name: 'google',
            displayName: 'Google',
            authUrl: '/oauth/google',
        });
    }

    res.json({
        success: true,
        data: { providers },
    });
});

module.exports = {
    googleAuth,
    googleCallback,
    getProviders,
};

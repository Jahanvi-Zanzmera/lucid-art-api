/**
 * @openapi
 * tags:
 *   - name: Auth
 *     description: Authentication endpoints
 */

/**
 * @openapi
 * /api/auth/sign-up:
 *   post:
 *     summary: Register a new user
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               username:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *                 minLength: 8
 *               role:
 *                 type: string
 *                 enum: [buyer, artist, admin]
 *     responses:
 *       201:
 *         description: User registered successfully
 *       400:
 *         description: Validation error or user exists
 */

/**
 * @openapi
 * /api/auth/send-otp:
 *   post:
 *     summary: Send email verification OTP
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: OTP sent successfully
 *       400:
 *         description: Validation error
 *       404:
 *         description: User not found
 *       429:
 *         description: Rate limit exceeded
 */

/**
 * @openapi
 * /api/auth/resend-otp:
 *   post:
 *     summary: Resend email verification OTP
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: OTP resent successfully
 *       400:
 *         description: Validation error
 *       404:
 *         description: User not found
 *       429:
 *         description: Rate limit exceeded or cooldown active
 */

/**
 * @openapi
 * /api/auth/verify-otp:
 *   post:
 *     summary: Verify email with OTP
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               otp:
 *                 type: string
 *                 pattern: "^\\d{6}$"
 *                 description: Six-digit code
 *     responses:
 *       200:
 *         description: Email verified successfully
 *       400:
 *         description: Invalid/expired OTP or validation error
 *       404:
 *         description: User not found
 */

/**
 * @openapi
 * /api/auth/sign-in:
 *   post:
    *     summary: Sign in a user
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               emailOrUsername:
 *                 type: string
 *                 description: User's email or username
 *                 minLength: 3
 *               password:
 *                 type: string
 *                 description: User's password
 *             required:
 *               - emailOrUsername
 *               - password
 *     responses:
 *       200:
 *         description: Logged in successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     accessToken:
 *                       type: string
 *                     refreshToken:
 *                       type: string
 *                     user:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         email:
 *                           type: string
 *                         username:
 *                           type: string
 *                         role:
 *                           type: string
 *                         status:
 *                           type: string
 *       400:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                 data:
 *                   type: array
 *                   example: []
 *       401:
 *         description: Invalid credentials
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: INVALID_CREDENTIALS
 *                 data:
 *                   type: array
 *                   example: []
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/auth/refresh-token:
 *   post:
 *     summary: Refresh access token using a refresh token
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               refreshToken:
 *                 type: string
 *                 description: JWT refresh token
 *     responses:
 *       200:
 *         description: New tokens issued
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     accessToken:
 *                       type: string
 *                     refreshToken:
 *                       type: string
 *       400:
 *         description: Missing or invalid input
 *       401:
 *         description: Invalid refresh token
 */

/**
 * @openapi
 * /api/auth/forgot-password:
 *   post:
 *     summary: Send a password reset link to the user's email
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: If the email exists, a reset link was sent
 *       400:
 *         description: Validation error
 */

/**
 * @openapi
 * /api/auth/reset-password:
 *   post:
 *     summary: Reset password with token
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               uid:
 *                 type: string
 *               token:
 *                 type: string
 *               newPassword:
 *                 type: string
 *                 minLength: 8
 *     responses:
 *       200:
 *         description: Password reset successful
 *       400:
 *         description: Invalid request or token
 */

/**
 * @openapi
 * /api/auth/accept-terms:
 *   post:
 *     summary: Accept terms and conditions
 *     description: Records user acceptance of platform terms and conditions
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               userId:
 *                 type: string
 *               termsVersion:
 *                 type: string
 *               acceptedAt:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       200:
 *         description: Terms accepted successfully
 *       400:
 *         description: Validation error
 */

/**
 * @openapi
 * /api/auth/set-session:
 *   post:
 *     summary: Set session cookie (HttpOnly)
 *     description: Sets an HttpOnly cookie for session management (typically used after successful authentication)
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               token:
 *                 type: string
 *                 description: JWT token to store in HttpOnly cookie
 *     responses:
 *       200:
 *         description: Session cookie set successfully
 *       400:
 *         description: Invalid request
 */

/**
 * @openapi
 * /api/auth/clear-session:
 *   post:
 *     summary: Clear session cookie
 *     description: Clears the HttpOnly session cookie (logout functionality)
 *     tags:
 *       - Auth
 *     responses:
 *       200:
 *         description: Session cleared successfully
 */

export { };
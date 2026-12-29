import express from "express";

const router = express.Router();

// controller
import { reqSignUpUserController, reqSignInUserConteroller, reqRefreshTokenController, reqForgotPasswordController, reqResetPasswordController, reqSendOTPController, reqResendOTPController, reqVerifyOTPController, reqAcceptTermsController, reqSetSessionController, reqClearSessionController } from "../controller/auth/index";


// validation
import { validateSignUp, validateUserCredentials, validateRefreshToken, validateForgotPassword, validateResetPassword, validateSendOTP, validateResendOTP, validateVerifyOTP, validateAcceptTerms } from "../middleware/validation/auth.validation";

// error handler
import { authLimiter, emailLimiter } from "../middleware/security";
import { asyncHandler } from "../middleware/errorHandler";


// routes
import { SIGNUP, SIGNIN, REFRESH_TOKEN, FORGOT_PASSWORD, RESET_PASSWORD, SEND_OTP, RESEND_OTP, VERIFY_OTP, ACCEPT_TERMS, SET_SESSION, CLEAR_SESSION } from "./endpoints";



router.use(authLimiter);

router.post(SIGNUP, emailLimiter, validateSignUp, asyncHandler(reqSignUpUserController));
router.post(SIGNIN, validateUserCredentials, asyncHandler(reqSignInUserConteroller));
router.post(REFRESH_TOKEN, validateRefreshToken, asyncHandler(reqRefreshTokenController));
router.post(FORGOT_PASSWORD, emailLimiter, validateForgotPassword, asyncHandler(reqForgotPasswordController));
router.post(RESET_PASSWORD, validateResetPassword, asyncHandler(reqResetPasswordController));
router.post(SEND_OTP, emailLimiter, validateSendOTP, asyncHandler(reqSendOTPController));
router.post(RESEND_OTP, emailLimiter, validateResendOTP, asyncHandler(reqResendOTPController));
router.post(VERIFY_OTP, validateVerifyOTP, asyncHandler(reqVerifyOTPController));
router.post(ACCEPT_TERMS, validateAcceptTerms, asyncHandler(reqAcceptTermsController));

// session helpers for httpOnly cookies
router.post(SET_SESSION, asyncHandler(reqSetSessionController));
router.post(CLEAR_SESSION, asyncHandler(reqClearSessionController));

export const data = router; 

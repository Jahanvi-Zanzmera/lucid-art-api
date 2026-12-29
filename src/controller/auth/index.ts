import signUpUserController from "./signUp";
import signInUserController from "./signIn";
import refreshTokenController from "./refreshToken";
import forgotPasswordController from "./forgotPassword";
import resetPasswordController from "./resetPassword";
import { sendOTPController, resendOTPController, verifyOTPController } from "./verifyOTP";
import { setSessionController, clearSessionController } from "./session";
import acceptTermsController from "./acceptTerms";


export const reqSignUpUserController = signUpUserController;
export const reqSignInUserConteroller = signInUserController;
export const reqRefreshTokenController = refreshTokenController;
export const reqForgotPasswordController = forgotPasswordController;
export const reqResetPasswordController = resetPasswordController;
export const reqSendOTPController = sendOTPController;
export const reqResendOTPController = resendOTPController;
export const reqVerifyOTPController = verifyOTPController;
export const reqSetSessionController = setSessionController;
export const reqClearSessionController = clearSessionController;
export const reqAcceptTermsController = acceptTermsController;

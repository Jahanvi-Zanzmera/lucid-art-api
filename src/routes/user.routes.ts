import express from "express";

const router = express.Router();

// controller
import { reqUpdateProfileController, reqChangePasswordController, reqGetCurrentUserController, reqGetUserByIdController, reqGetUserNotificationsController, reqMarkNotificationAsReadController, reqMarkAllNotificationsAsReadController, reqDeleteNotificationController, reqDeleteAllNotificationsController, reqGetNotificationPreferencesController, reqUpdateNotificationPreferencesController, reqGetLuciPreferencesController, reqUpdateLuciPreferencesController } from "../controller/common/index";

// validation
import { validateUpdateProfile, validateChangePassword } from "../middleware/validation/user.validation";

// routes
import { UPDATE_PROFILE, CHANGE_PASSWORD, GET_CURRENT_USER, GET_USER_BY_ID, GET_USER_NOTIFICATIONS, MARK_NOTIFICATION_AS_READ, MARK_ALL_NOTIFICATIONS_AS_READ, DELETE_NOTIFICATION, DELETE_ALL_NOTIFICATIONS, GET_NOTIFICATION_PREFERENCES, UPDATE_NOTIFICATION_PREFERENCES, GET_LUCI_PREFERENCES, UPDATE_LUCI_PREFERENCES } from "./endpoints";

// middleware
import { authenticateToken, optionalAuth } from "../middleware/utils/authMiddleware";
import { asyncHandler } from "../middleware/errorHandler";


// Notification routes
router.get(GET_USER_NOTIFICATIONS, authenticateToken, asyncHandler(reqGetUserNotificationsController));
router.patch(MARK_NOTIFICATION_AS_READ, authenticateToken, asyncHandler(reqMarkNotificationAsReadController));
router.patch(MARK_ALL_NOTIFICATIONS_AS_READ, authenticateToken, asyncHandler(reqMarkAllNotificationsAsReadController));
router.delete(DELETE_NOTIFICATION, authenticateToken, asyncHandler(reqDeleteNotificationController));
router.delete(DELETE_ALL_NOTIFICATIONS, authenticateToken, asyncHandler(reqDeleteAllNotificationsController));

// Notification preferences routes
router.get(GET_NOTIFICATION_PREFERENCES, authenticateToken, asyncHandler(reqGetNotificationPreferencesController));
router.put(UPDATE_NOTIFICATION_PREFERENCES, authenticateToken, asyncHandler(reqUpdateNotificationPreferencesController));

// LUCI AI preferences routes
router.get(GET_LUCI_PREFERENCES, authenticateToken, asyncHandler(reqGetLuciPreferencesController));
router.put(UPDATE_LUCI_PREFERENCES, authenticateToken, asyncHandler(reqUpdateLuciPreferencesController));

router.get(GET_CURRENT_USER, authenticateToken, asyncHandler(reqGetCurrentUserController));
router.get(GET_USER_BY_ID, optionalAuth, asyncHandler(reqGetUserByIdController));
router.put(UPDATE_PROFILE, authenticateToken, validateUpdateProfile, asyncHandler(reqUpdateProfileController));
router.post(CHANGE_PASSWORD, authenticateToken, validateChangePassword, asyncHandler(reqChangePasswordController));





export const data = router;

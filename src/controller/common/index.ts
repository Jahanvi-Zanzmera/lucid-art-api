import getArtworkDetailsController from './getArtworkDetails';
import { updateProfileController } from './updateProfile';
import { changePasswordController } from './changePassword';
import { getCurrentUserController } from './getCurrentUser';
import { getUserByIdController } from './getUserById';
import { getUserNotificationsController } from './getUserNotifications';
import { markNotificationAsReadController } from './markNotificationAsRead';
import { markAllNotificationsAsReadController } from './markAllNotificationsAsRead';
import { deleteNotificationController } from './deleteNotification';
import { deleteAllNotificationsController } from './deleteAllNotifications';
import { getNotificationPreferencesController } from './getNotificationPreferences';
import { updateNotificationPreferencesController } from './updateNotificationPreferences';
import { getLuciPreferencesController } from './getLuciPreferences';
import { updateLuciPreferencesController } from './updateLuciPreferences';


export const reqUpdateProfileController = updateProfileController;
export const reqChangePasswordController = changePasswordController;
export const reqGetCurrentUserController = getCurrentUserController;
export const reqGetUserByIdController = getUserByIdController;
export const reqGetUserNotificationsController = getUserNotificationsController;
export const reqMarkNotificationAsReadController = markNotificationAsReadController;
export const reqMarkAllNotificationsAsReadController = markAllNotificationsAsReadController;
export const reqDeleteNotificationController = deleteNotificationController;
export const reqDeleteAllNotificationsController = deleteAllNotificationsController;
export const reqGetNotificationPreferencesController = getNotificationPreferencesController;
export const reqUpdateNotificationPreferencesController = updateNotificationPreferencesController;
export const reqGetLuciPreferencesController = getLuciPreferencesController;
export const reqUpdateLuciPreferencesController = updateLuciPreferencesController;
export {
    getArtworkDetailsController
};
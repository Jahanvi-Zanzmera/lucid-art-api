import express from "express";

const router = express.Router();

// controller
import { reqCreateQuestionnaireQuestionController, reqUpdateQuestionnaireQuestionController, reqDeleteQuestionnaireQuestionController } from "../controller/admin/index";

// controllers
import { approveArtistController, suspendArtistController } from "../controller/admin/index";
import { reqListUsersController, getUserDetailsController, reqListAllArtworksController, reqGetArtworkByIdController, reqListReportsController, reqGetReportByIdController, reqUpdateReportStatusController } from "../controller/admin/index";
import { softDeleteUserController, restoreUserController } from "../controller/admin/index";
import {
    listLicenseConfigsController,
    getLicenseConfigByIdController,
    createLicenseConfigController,
    updateLicenseConfigController,
    deleteLicenseConfigController,
    getLicenseConfigStatsController,
    listLicenseCustomizationRequestsController,
    getLicenseCustomizationRequestByIdController,
    updateLicenseCustomizationRequestStatusController,
    listLicenseAssignmentsController,
    getLicenseAssignmentByIdController,
    createLicenseAssignmentController,
    updateLicenseAssignmentController,
    deleteLicenseAssignmentController,
    getLicenseAssignmentsByArtworkController,
    getLicenseAssignmentsByBuyerController,
    getLicenseAssignmentStatsController,
    getAnalyticsController,
    getRecentActivityController,
    bulkUpdateArtworksController,
    getReviewQueueController,
    createEmailTemplateController,
    listEmailTemplatesController,
    getEmailTemplateByIdController,
    updateEmailTemplateController,
    deleteEmailTemplateController,
    sendSystemAnnouncementController,
    getNotificationHistoryController,
    getPlatformSettingsController,
    updatePlatformSettingsController,
    listPaymentsController,
    getPaymentController
} from "../controller/admin/index";

// validation
import { validateCreateQuestionnaireQuestion, validateUpdateQuestionnaireQuestion } from "../middleware/validation/questionnaire.validation";

import { validateListUsers } from "../middleware/validation/user.validation";
import { validateListAllArtworks, validateListReports } from "../middleware/validation/admin.validation";
import {
    createLicenseConfigValidation,
    updateLicenseConfigValidation,
    getLicenseConfigByIdValidation,
    deleteLicenseConfigValidation,
    listLicenseConfigsValidation
} from "../middleware/validation/license-management.validation";
import {
    adminListLicenseCustomizationRequestsValidation,
    getLicenseCustomizationRequestByIdValidation,
    adminUpdateLicenseCustomizationStatusValidation
} from "../middleware/validation/license-customization.validation";
import {
    createLicenseAssignmentValidation,
    updateLicenseAssignmentValidation,
    getLicenseAssignmentByIdValidation,
    deleteLicenseAssignmentValidation,
    listLicenseAssignmentsValidation,
    getLicenseAssignmentsByArtworkValidation,
    getLicenseAssignmentsByBuyerValidation
} from "../middleware/validation/license-assignment.validation";

// middleware
import { authenticateToken, authorizeRoles, optionalAuth } from "../middleware/utils/authMiddleware";
import { asyncHandler } from "../middleware/errorHandler";

// endpoints
import {
    CREATE_QUESTIONNAIRE_QUESTION,
    UPDATE_QUESTIONNAIRE_QUESTION,
    DELETE_QUESTIONNAIRE_QUESTION,
    APPROVE_ARTIST,
    LIST_USERS,
    SUSPEND_ARTIST,
    SOFT_DELETE_USER,
    RESTORE_USER,
    ADMIN_LIST_ARTWORKS,
    ADMIN_LIST_REPORTS,
    GET_REPORT_BY_ID,
    UPDATE_REPORT_STATUS,
    GET_ADMIN_ARTWORK_BY_ID,
    GET_USER_DETAILS,
    LIST_LICENSE_CONFIGS,
    GET_LICENSE_CONFIG_BY_ID,
    CREATE_LICENSE_CONFIG,
    UPDATE_LICENSE_CONFIG,
    DELETE_LICENSE_CONFIG,
    GET_LICENSE_CONFIG_STATS,
    ADMIN_LICENSE_CUSTOMIZATION_REQUESTS,
    ADMIN_LICENSE_CUSTOMIZATION_REQUEST,
    LIST_LICENSE_ASSIGNMENTS,
    GET_LICENSE_ASSIGNMENT_BY_ID,
    CREATE_LICENSE_ASSIGNMENT,
    UPDATE_LICENSE_ASSIGNMENT,
    DELETE_LICENSE_ASSIGNMENT,
    GET_LICENSE_ASSIGNMENTS_BY_ARTWORK,
    GET_LICENSE_ASSIGNMENTS_BY_BUYER,
    GET_LICENSE_ASSIGNMENT_STATS,
    GET_ANALYTICS,
    GET_RECENT_ACTIVITY,
    BULK_UPDATE_ARTWORKS,
    GET_REVIEW_QUEUE,
    LIST_EMAIL_TEMPLATES,
    GET_EMAIL_TEMPLATE_BY_ID,
    CREATE_EMAIL_TEMPLATE,
    UPDATE_EMAIL_TEMPLATE,
    DELETE_EMAIL_TEMPLATE,
    SEND_SYSTEM_ANNOUNCEMENT,
    GET_NOTIFICATION_HISTORY,
    ADMIN_PLATFORM_SETTINGS,
    ADMIN_LIST_PAYMENTS,
    ADMIN_GET_PAYMENT
} from "./endpoints";

// Questionnaire Question Management (Admin only)
router.post(CREATE_QUESTIONNAIRE_QUESTION, authenticateToken, authorizeRoles('admin'), validateCreateQuestionnaireQuestion, asyncHandler(reqCreateQuestionnaireQuestionController));
router.put(UPDATE_QUESTIONNAIRE_QUESTION, authenticateToken, authorizeRoles('admin'), validateUpdateQuestionnaireQuestion, asyncHandler(reqUpdateQuestionnaireQuestionController));
router.delete(DELETE_QUESTIONNAIRE_QUESTION, authenticateToken, authorizeRoles('admin'), asyncHandler(reqDeleteQuestionnaireQuestionController));


router.post(APPROVE_ARTIST, authenticateToken, authorizeRoles('admin'), asyncHandler(approveArtistController));
router.post(SUSPEND_ARTIST, authenticateToken, authorizeRoles('admin'), asyncHandler(suspendArtistController));
router.get(LIST_USERS, authenticateToken, authorizeRoles('admin'), validateListUsers, asyncHandler(reqListUsersController));
router.get(GET_USER_DETAILS, authenticateToken, authorizeRoles('admin'), asyncHandler(getUserDetailsController));
router.post(SOFT_DELETE_USER, authenticateToken, authorizeRoles('admin'), asyncHandler(softDeleteUserController));
router.post(RESTORE_USER, authenticateToken, authorizeRoles('admin'), asyncHandler(restoreUserController));
// Also used by the storefront: non-admins get a reduced, published-only view
router.get(ADMIN_LIST_ARTWORKS, optionalAuth, asyncHandler(reqListAllArtworksController));

router.get(ADMIN_LIST_REPORTS, authenticateToken, authorizeRoles('admin'), validateListReports, asyncHandler(reqListReportsController));
router.get(GET_REPORT_BY_ID, authenticateToken, authorizeRoles('admin'), asyncHandler(reqGetReportByIdController));
router.patch(UPDATE_REPORT_STATUS, authenticateToken, authorizeRoles('admin'), asyncHandler(reqUpdateReportStatusController));

// License Configuration Management (Admin only)
router.get(LIST_LICENSE_CONFIGS, authenticateToken, listLicenseConfigsValidation, asyncHandler(listLicenseConfigsController));
router.get(GET_LICENSE_CONFIG_BY_ID, authenticateToken, authorizeRoles('admin'), getLicenseConfigByIdValidation, asyncHandler(getLicenseConfigByIdController));
router.post(CREATE_LICENSE_CONFIG, authenticateToken, authorizeRoles('admin'), createLicenseConfigValidation, asyncHandler(createLicenseConfigController));
router.put(UPDATE_LICENSE_CONFIG, authenticateToken, authorizeRoles('admin'), updateLicenseConfigValidation, asyncHandler(updateLicenseConfigController));
router.delete(DELETE_LICENSE_CONFIG, authenticateToken, authorizeRoles('admin'), deleteLicenseConfigValidation, asyncHandler(deleteLicenseConfigController));
router.get(GET_LICENSE_CONFIG_STATS, authenticateToken, authorizeRoles('admin'), asyncHandler(getLicenseConfigStatsController));

// License customization requests (Admin)
router.get(ADMIN_LICENSE_CUSTOMIZATION_REQUESTS, authenticateToken, authorizeRoles('admin'), adminListLicenseCustomizationRequestsValidation, asyncHandler(listLicenseCustomizationRequestsController));
router.get(ADMIN_LICENSE_CUSTOMIZATION_REQUEST, authenticateToken, authorizeRoles('admin'), getLicenseCustomizationRequestByIdValidation, asyncHandler(getLicenseCustomizationRequestByIdController));
router.patch(ADMIN_LICENSE_CUSTOMIZATION_REQUEST, authenticateToken, authorizeRoles('admin'), adminUpdateLicenseCustomizationStatusValidation, asyncHandler(updateLicenseCustomizationRequestStatusController));

// License Assignment Management (Admin only)
router.get(LIST_LICENSE_ASSIGNMENTS, authenticateToken, authorizeRoles('admin'), listLicenseAssignmentsValidation, asyncHandler(listLicenseAssignmentsController));
router.get(GET_LICENSE_ASSIGNMENT_BY_ID, authenticateToken, authorizeRoles('admin'), getLicenseAssignmentByIdValidation, asyncHandler(getLicenseAssignmentByIdController));
router.post(CREATE_LICENSE_ASSIGNMENT, authenticateToken, authorizeRoles('admin'), createLicenseAssignmentValidation, asyncHandler(createLicenseAssignmentController));
router.put(UPDATE_LICENSE_ASSIGNMENT, authenticateToken, authorizeRoles('admin'), updateLicenseAssignmentValidation, asyncHandler(updateLicenseAssignmentController));
router.delete(DELETE_LICENSE_ASSIGNMENT, authenticateToken, authorizeRoles('admin'), deleteLicenseAssignmentValidation, asyncHandler(deleteLicenseAssignmentController));
router.get(GET_LICENSE_ASSIGNMENTS_BY_ARTWORK, authenticateToken, authorizeRoles('admin'), getLicenseAssignmentsByArtworkValidation, asyncHandler(getLicenseAssignmentsByArtworkController));
router.get(GET_LICENSE_ASSIGNMENTS_BY_BUYER, authenticateToken, authorizeRoles('admin'), getLicenseAssignmentsByBuyerValidation, asyncHandler(getLicenseAssignmentsByBuyerController));
router.get(GET_LICENSE_ASSIGNMENT_STATS, authenticateToken, authorizeRoles('admin'), asyncHandler(getLicenseAssignmentStatsController));

// Analytics
router.get(GET_ANALYTICS, authenticateToken, authorizeRoles('admin'), asyncHandler(getAnalyticsController));
router.get(GET_RECENT_ACTIVITY, authenticateToken, authorizeRoles('admin'), asyncHandler(getRecentActivityController));

// Content Moderation
router.post(BULK_UPDATE_ARTWORKS, authenticateToken, authorizeRoles('admin'), asyncHandler(bulkUpdateArtworksController));
router.get(GET_REVIEW_QUEUE, authenticateToken, authorizeRoles('admin'), asyncHandler(getReviewQueueController));
router.get(GET_ADMIN_ARTWORK_BY_ID, authenticateToken, authorizeRoles('admin'), asyncHandler(reqGetArtworkByIdController));

// Notification Management
router.get(LIST_EMAIL_TEMPLATES, authenticateToken, authorizeRoles('admin'), asyncHandler(listEmailTemplatesController));
router.get(GET_EMAIL_TEMPLATE_BY_ID, authenticateToken, authorizeRoles('admin'), asyncHandler(getEmailTemplateByIdController));
router.post(CREATE_EMAIL_TEMPLATE, authenticateToken, authorizeRoles('admin'), asyncHandler(createEmailTemplateController));
router.put(UPDATE_EMAIL_TEMPLATE, authenticateToken, authorizeRoles('admin'), asyncHandler(updateEmailTemplateController));
router.delete(DELETE_EMAIL_TEMPLATE, authenticateToken, authorizeRoles('admin'), asyncHandler(deleteEmailTemplateController));
router.post(SEND_SYSTEM_ANNOUNCEMENT, authenticateToken, authorizeRoles('admin'), asyncHandler(sendSystemAnnouncementController));
router.get(GET_NOTIFICATION_HISTORY, authenticateToken, authorizeRoles('admin'), asyncHandler(getNotificationHistoryController));

// Payment Management (Admin)
router.get(ADMIN_PLATFORM_SETTINGS, authenticateToken, authorizeRoles('admin'), asyncHandler(getPlatformSettingsController));
router.put(ADMIN_PLATFORM_SETTINGS, authenticateToken, authorizeRoles('admin'), asyncHandler(updatePlatformSettingsController));
router.get(ADMIN_LIST_PAYMENTS, authenticateToken, authorizeRoles('admin'), asyncHandler(listPaymentsController));
router.get(ADMIN_GET_PAYMENT, authenticateToken, authorizeRoles('admin'), asyncHandler(getPaymentController));

export const data = router;
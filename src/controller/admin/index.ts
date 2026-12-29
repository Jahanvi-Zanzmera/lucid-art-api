// Questionnaire Question Management
import { createQuestionnaireQuestionController } from './createQuestionnaireQuestion';
import { updateQuestionnaireQuestionController } from './updateQuestionnaireQuestion';
import { deleteQuestionnaireQuestionController } from './deleteQuestionnaireQuestion';
import { listUsersController } from './listUsers';
import { listAllArtworksController } from './listArtworks';
import { getArtworkByIdController } from './getArtworkById';
import { listReportsController } from './listReports';
import { getReportByIdController } from './getReportById';
import { updateReportStatusController } from './updateReportStatus';

// License Configuration Management
import { listLicenseConfigsController } from './listLicenseConfigs';
import { getLicenseConfigByIdController } from './getLicenseConfigById';
import { createLicenseConfigController } from './createLicenseConfig';
import { updateLicenseConfigController } from './updateLicenseConfig';
import { deleteLicenseConfigController } from './deleteLicenseConfig';
import { getLicenseConfigStatsController } from './getLicenseConfigStats';
import { listLicenseCustomizationRequestsController } from './listLicenseCustomizationRequests';
import { getLicenseCustomizationRequestByIdController } from './getLicenseCustomizationRequestById';
import { updateLicenseCustomizationRequestStatusController } from './updateLicenseCustomizationRequestStatus';

// License Assignment Management
import { listLicenseAssignmentsController } from './listLicenseAssignments';
import { getLicenseAssignmentByIdController } from './getLicenseAssignmentById';
import { createLicenseAssignmentController } from './createLicenseAssignment';
import { updateLicenseAssignmentController } from './updateLicenseAssignment';
import { deleteLicenseAssignmentController } from './deleteLicenseAssignment';
import { getLicenseAssignmentsByArtworkController } from './getLicenseAssignmentsByArtwork';
import { getLicenseAssignmentsByBuyerController } from './getLicenseAssignmentsByBuyer';
import { getLicenseAssignmentStatsController } from './getLicenseAssignmentStats';

// Analytics
import { getAnalyticsController } from './getAnalytics';
import { getRecentActivityController } from './getRecentActivity';

// Content Moderation
import { bulkUpdateArtworksController } from './bulkUpdateArtworks';
import { getReviewQueueController } from './getReviewQueue';

// Notification Management
import { createEmailTemplateController } from './createEmailTemplate';
import { listEmailTemplatesController } from './listEmailTemplates';
import { getEmailTemplateByIdController } from './getEmailTemplateById';
import { updateEmailTemplateController } from './updateEmailTemplate';
import { deleteEmailTemplateController } from './deleteEmailTemplate';
import { sendSystemAnnouncementController } from './sendSystemAnnouncement';
import { getNotificationHistoryController } from './getNotificationHistory';


export const reqCreateQuestionnaireQuestionController = createQuestionnaireQuestionController;
export const reqUpdateQuestionnaireQuestionController = updateQuestionnaireQuestionController;
export const reqDeleteQuestionnaireQuestionController = deleteQuestionnaireQuestionController;
export { approveArtistController, suspendArtistController } from './artistStatus';
export const reqListUsersController = listUsersController;
export { getUserDetailsController } from './getUserDetails';
export { softDeleteUserController, restoreUserController } from './userLifecycle';
export const reqListAllArtworksController = listAllArtworksController;
export const reqGetArtworkByIdController = getArtworkByIdController;
export const reqListReportsController = listReportsController;
export const reqGetReportByIdController = getReportByIdController;
export const reqUpdateReportStatusController = updateReportStatusController;

// License Configuration Management Exports
export { listLicenseConfigsController };
export { getLicenseConfigByIdController };
export { createLicenseConfigController };
export { updateLicenseConfigController };
export { deleteLicenseConfigController };
export { getLicenseConfigStatsController };

export { listLicenseCustomizationRequestsController };
export { getLicenseCustomizationRequestByIdController };
export { updateLicenseCustomizationRequestStatusController };

// License Assignment Management Exports
export { listLicenseAssignmentsController };
export { getLicenseAssignmentByIdController };
export { createLicenseAssignmentController };
export { updateLicenseAssignmentController };
export { deleteLicenseAssignmentController };
export { getLicenseAssignmentsByArtworkController };
export { getLicenseAssignmentsByBuyerController };
export { getLicenseAssignmentStatsController };

// Analytics Exports
export { getAnalyticsController };
export { getRecentActivityController };

// Content Moderation Exports
export { bulkUpdateArtworksController };
export { getReviewQueueController };

// Notification Management Exports
export { createEmailTemplateController };
export { listEmailTemplatesController };
export { getEmailTemplateByIdController };
export { updateEmailTemplateController };
export { deleteEmailTemplateController };
export { sendSystemAnnouncementController };
export { getNotificationHistoryController };

// Payment Management Exports
export { getPlatformSettingsController } from './payment/getPlatformSettings';
export { updatePlatformSettingsController } from './payment/updatePlatformSettings';
export { listPaymentsController } from './payment/listPayments';
export { getPaymentController } from './payment/getPayment';
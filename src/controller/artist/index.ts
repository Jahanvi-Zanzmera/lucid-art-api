import { createArtworkController } from './createArtwork';

export const reqCreateArtworkController = createArtworkController;

import { listMyArtworksController } from './listMyArtworks';
import { updateArtworkController } from './updateArtwork';
import { updateArtworkStatusController } from './updateArtworkStatus';
import { deleteArtworkController, bulkDeleteArtworksController } from './deleteArtwork';
import { updateSingleAssetController } from './updateSingleAsset';
import { deleteSingleAssetController } from './deleteSingleAsset';

export const reqListMyArtworksController = listMyArtworksController;
export const reqUpdateArtworkController = updateArtworkController;
export const reqUpdateArtworkStatusController = updateArtworkStatusController;
export const reqDeleteArtworkController = deleteArtworkController;
export const reqBulkDeleteArtworksController = bulkDeleteArtworksController;
export const reqUpdateSingleAssetController = updateSingleAssetController;
export const reqDeleteSingleAssetController = deleteSingleAssetController;

// Project controllers
import { listProjectsController } from './project/listProjects';
import { createProjectController } from './project/createProject';
import { updateProjectController } from './project/updateProject';
import { deleteProjectController } from './project/deleteProject';
import { archiveProjectController } from './project/archiveProject';
import { unarchiveProjectController } from './project/unarchiveProject';

export const reqListProjectsController = listProjectsController;
export const reqCreateProjectController = createProjectController;
export const reqUpdateProjectController = updateProjectController;
export const reqDeleteProjectController = deleteProjectController;
export const reqArchiveProjectController = archiveProjectController;
export const reqUnarchiveProjectController = unarchiveProjectController;


// License customization requests
import { createLicenseCustomizationRequestController } from '../common/licenseCustomization/createLicenseCustomizationRequest';
import { listMyLicenseCustomizationRequestsController } from '../common/licenseCustomization/listMyLicenseCustomizationRequests';

export const reqCreateLicenseCustomizationRequestController = createLicenseCustomizationRequestController;
export const reqListMyLicenseCustomizationRequestsController = listMyLicenseCustomizationRequestsController;

// Sales history controller
import { getSalesHistoryController } from './order/getSalesHistory';
export const reqGetSalesHistoryController = getSalesHistoryController;

// Invoice download controller
import { downloadInvoiceController } from './order/downloadInvoice';
export const reqDownloadInvoiceController = downloadInvoiceController;



import express from "express";

const router = express.Router();

// controller
import { reqCreateArtworkController, reqListMyArtworksController, reqUpdateArtworkController, reqUpdateArtworkStatusController, reqDeleteArtworkController, reqBulkDeleteArtworksController, reqUpdateSingleAssetController, reqDeleteSingleAssetController, reqListProjectsController, reqCreateProjectController, reqUpdateProjectController, reqDeleteProjectController, reqArchiveProjectController, reqUnarchiveProjectController, reqCreateLicenseCustomizationRequestController, reqListMyLicenseCustomizationRequestsController, reqGetSalesHistoryController, reqDownloadInvoiceController } from "../controller/artist/index";
import { updateArtistProfileController } from "../controller/artist/updateArtistProfile";
import { createArtworkAsyncController, getArtworkStatusController } from "../controller/artist/createArtworkAsync";

// validation
import { validateCreateArtwork, validateListMyArtworks, validateUpdateArtwork, validateUpdateArtworkStatus } from "../middleware/validation/artwork.validation";
import { validateListProjects, validateCreateProject, validateUpdateProject, validateDeleteProject, validateArchiveProject, validateUnarchiveProject } from "../middleware/validation/project.validation";
import { createLicenseCustomizationRequestValidation, listOwnLicenseCustomizationRequestsValidation } from "../middleware/validation/license-customization.validation";

// middleware
import { authenticateToken, authorizeRoles, optionalAuth } from "../middleware/utils/authMiddleware";
import { uploadMultiple, uploadSingle } from "../middleware/upload/multerConfig";
import { asyncHandler, CustomError } from "../middleware/errorHandler";
import multer from "multer";

// endpoints
import { CREATE_ARTWORK, LIST_MY_ARTWORKS, UPDATE_ARTWORK, UPDATE_ARTWORK_STATUS, DELETE_ARTWORK, BULK_DELETE_ARTWORKS, UPDATE_SINGLE_ASSET, DELETE_SINGLE_ASSET, LIST_PROJECTS, CREATE_PROJECT, UPDATE_PROJECT, DELETE_PROJECT, ARCHIVE_PROJECT, UNARCHIVE_PROJECT, UPDATE_ARTIST_PROFILE, ARTIST_LICENSE_CUSTOMIZATION_REQUESTS, GET_SALES_HISTORY, DOWNLOAD_INVOICE } from "./endpoints";

router.get(LIST_MY_ARTWORKS, optionalAuth, validateListMyArtworks, asyncHandler(reqListMyArtworksController));
router.post(CREATE_ARTWORK, authenticateToken, authorizeRoles('artist'), uploadMultiple, asyncHandler(reqCreateArtworkController));
router.patch(UPDATE_ARTWORK, authenticateToken, authorizeRoles('artist'), uploadMultiple, asyncHandler(reqUpdateArtworkController));
router.patch(UPDATE_ARTWORK_STATUS, authenticateToken, authorizeRoles('artist'), validateUpdateArtworkStatus, asyncHandler(reqUpdateArtworkStatusController));
router.delete(DELETE_ARTWORK, authenticateToken, authorizeRoles('artist'), asyncHandler(reqDeleteArtworkController));
router.post(BULK_DELETE_ARTWORKS, authenticateToken, authorizeRoles('artist'), asyncHandler(reqBulkDeleteArtworksController));
// Async artwork creation (direct-to-S3 + queue)
router.post('/artwork/async', authenticateToken, authorizeRoles('artist'), asyncHandler(createArtworkAsyncController));
router.get('/artwork/:artworkId/status', authenticateToken, authorizeRoles('artist'), asyncHandler(getArtworkStatusController));

// Single asset operations for multi-asset artworks
router.patch(UPDATE_SINGLE_ASSET, authenticateToken, authorizeRoles('artist'), uploadSingle, asyncHandler(reqUpdateSingleAssetController));
router.delete(DELETE_SINGLE_ASSET, authenticateToken, authorizeRoles('artist'), asyncHandler(reqDeleteSingleAssetController));

// Projects CRUD
router.get(LIST_PROJECTS, optionalAuth, validateListProjects, asyncHandler(reqListProjectsController));
router.patch(UPDATE_PROJECT, authenticateToken, authorizeRoles('artist'), uploadSingle, validateUpdateProject, asyncHandler(reqUpdateProjectController));
router.post(CREATE_PROJECT, authenticateToken, authorizeRoles('artist'), uploadSingle, validateCreateProject, asyncHandler(reqCreateProjectController));
router.delete(DELETE_PROJECT, authenticateToken, authorizeRoles('artist'), validateDeleteProject, asyncHandler(reqDeleteProjectController));
router.post(ARCHIVE_PROJECT, authenticateToken, authorizeRoles('artist'), validateArchiveProject, asyncHandler(reqArchiveProjectController));
router.post(UNARCHIVE_PROJECT, authenticateToken, authorizeRoles('artist'), validateUnarchiveProject, asyncHandler(reqUnarchiveProjectController));

// Artist Profile
const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter: (_req, file, cb) => {
        // Allow images for avatar
        if (file.fieldname === 'avatar' && file.mimetype.startsWith('image/')) {
            cb(null, true);
        }
        // Allow images and videos for featuredImage
        else if (file.fieldname === 'featuredImage' && (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/'))) {
            cb(null, true);
        } else {
            cb(new CustomError(`Invalid file type for ${file.fieldname}. Avatar: images only. Featured: images or videos.`, 400));
        }
    },
    limits: {
        fileSize: 100 * 1024 * 1024, // 100MB limit (for videos)
    }
});

router.put(UPDATE_ARTIST_PROFILE, authenticateToken, upload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'featuredImage', maxCount: 1 }
]), asyncHandler(updateArtistProfileController));

// License customization requests
router.post(ARTIST_LICENSE_CUSTOMIZATION_REQUESTS, authenticateToken, authorizeRoles('artist'), asyncHandler(reqCreateLicenseCustomizationRequestController));
router.get(ARTIST_LICENSE_CUSTOMIZATION_REQUESTS, authenticateToken, authorizeRoles('artist'), listOwnLicenseCustomizationRequestsValidation, asyncHandler(reqListMyLicenseCustomizationRequestsController));

// Sales history
router.get(GET_SALES_HISTORY, authenticateToken, authorizeRoles('artist'), asyncHandler(reqGetSalesHistoryController));

// Invoice download
router.get(DOWNLOAD_INVOICE, authenticateToken, authorizeRoles('artist'), asyncHandler(reqDownloadInvoiceController));

export const data = router;



import express from "express";

const router = express.Router();

// controllers
import {
    reqAddToLightboxController,
    reqRemoveFromLightboxController,
    reqListMyLightboxController,
    reqReportArtworkController,
    reqGetCartController,
    reqAddCartItemController,
    reqUpdateCartItemController,
    reqRemoveCartItemController,
    reqClearCartController,
    reqCreateLicenseCustomizationRequestController,
    reqListMyLicenseCustomizationRequestsController,
    reqCreateCheckoutIntentController,
    reqCreateDirectCheckoutIntentController,
    reqConfirmPaymentController,
    reqGetOrderHistoryController,
    reqDownloadOrderController,
    reqDownloadInvoiceController
} from "../controller/buyer/index";

// validation
import {
    validateAddToLightbox,
    validateRemoveFromLightbox,
    validateReportArtwork,
    validateAddCartItem,
    validateUpdateCartItem
} from "../middleware/validation/buyer.validation";

// middleware
import { authenticateToken, authorizeRoles } from "../middleware/utils/authMiddleware";
import { asyncHandler } from "../middleware/errorHandler";

// endpoints
import {
    ADD_TO_LIGHTBOX,
    REMOVE_FROM_LIGHTBOX,
    LIST_MY_LIGHTBOX,
    REPORT_ARTWORK,
    CART_BASE,
    CART_ITEMS,
    CART_ITEM,
    BUYER_LICENSE_CUSTOMIZATION_REQUESTS,
    CREATE_CHECKOUT_INTENT,
    CREATE_DIRECT_CHECKOUT_INTENT,
    CONFIRM_PAYMENT,
    GET_ORDER_HISTORY,
    DOWNLOAD_ORDER,
    DOWNLOAD_INVOICE
} from "./endpoints";
import { createLicenseCustomizationRequestValidation, listOwnLicenseCustomizationRequestsValidation } from "../middleware/validation/license-customization.validation";

router.get(LIST_MY_LIGHTBOX, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqListMyLightboxController));
router.post(ADD_TO_LIGHTBOX, authenticateToken, authorizeRoles('buyer', 'artist'), validateAddToLightbox, asyncHandler(reqAddToLightboxController));
router.post(REMOVE_FROM_LIGHTBOX, authenticateToken, authorizeRoles('buyer', 'artist'), validateRemoveFromLightbox, asyncHandler(reqRemoveFromLightboxController));
router.post(REPORT_ARTWORK, authenticateToken, authorizeRoles('buyer', 'artist'), validateReportArtwork, asyncHandler(reqReportArtworkController));
router.get(CART_BASE, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqGetCartController));
router.post(CART_ITEMS, authenticateToken, authorizeRoles('buyer', 'artist'), validateAddCartItem, asyncHandler(reqAddCartItemController));
router.patch(CART_ITEM, authenticateToken, authorizeRoles('buyer', 'artist'), validateUpdateCartItem, asyncHandler(reqUpdateCartItemController));
router.delete(CART_ITEM, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqRemoveCartItemController));
router.delete(CART_BASE, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqClearCartController));

router.post(BUYER_LICENSE_CUSTOMIZATION_REQUESTS, authenticateToken, authorizeRoles('buyer', 'artist'), createLicenseCustomizationRequestValidation, asyncHandler(reqCreateLicenseCustomizationRequestController));
router.get(BUYER_LICENSE_CUSTOMIZATION_REQUESTS, authenticateToken, authorizeRoles('buyer', 'artist'), listOwnLicenseCustomizationRequestsValidation, asyncHandler(reqListMyLicenseCustomizationRequestsController));

// Payment routes
router.post(CREATE_CHECKOUT_INTENT, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqCreateCheckoutIntentController));
router.post(CREATE_DIRECT_CHECKOUT_INTENT, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqCreateDirectCheckoutIntentController));
router.post(CONFIRM_PAYMENT, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqConfirmPaymentController));

// Order history
router.get(GET_ORDER_HISTORY, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqGetOrderHistoryController));

// Order download
router.get(DOWNLOAD_ORDER, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqDownloadOrderController));

// Invoice download
router.get(DOWNLOAD_INVOICE, authenticateToken, authorizeRoles('buyer', 'artist'), asyncHandler(reqDownloadInvoiceController));

export const data = router;



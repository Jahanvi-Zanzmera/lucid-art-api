import { addToLightboxController } from './lightbox/addToLightbox';
import { removeFromLightboxController } from './lightbox/removeFromLightbox';
import { listMyLightboxController } from './lightbox/listMyLightbox';
import { reportArtworkController } from './reportArtwork';
import { getCartController } from './cart/getCart';
import { addCartItemController } from './cart/addCartItem';
import { updateCartItemController } from './cart/updateCartItem';
import { removeCartItemController } from './cart/removeCartItem';
import { clearCartController } from './cart/clearCart';

export const reqAddToLightboxController = addToLightboxController;
export const reqRemoveFromLightboxController = removeFromLightboxController;
export const reqListMyLightboxController = listMyLightboxController;
export const reqReportArtworkController = reportArtworkController;
export const reqGetCartController = getCartController;
export const reqAddCartItemController = addCartItemController;
export const reqUpdateCartItemController = updateCartItemController;
export const reqRemoveCartItemController = removeCartItemController;
export const reqClearCartController = clearCartController;

// License customization requests (shared controllers)
import { createLicenseCustomizationRequestController } from '../common/licenseCustomization/createLicenseCustomizationRequest';
import { listMyLicenseCustomizationRequestsController } from '../common/licenseCustomization/listMyLicenseCustomizationRequests';

export const reqCreateLicenseCustomizationRequestController = createLicenseCustomizationRequestController;
export const reqListMyLicenseCustomizationRequestsController = listMyLicenseCustomizationRequestsController;

// Payment controllers
import { createCheckoutIntentController } from './payment/createCheckoutIntent';
import { createDirectCheckoutIntentController } from './payment/createDirectCheckoutIntent';
import { confirmPaymentController } from './payment/confirmPayment';

export const reqCreateCheckoutIntentController = createCheckoutIntentController;
export const reqCreateDirectCheckoutIntentController = createDirectCheckoutIntentController;
export const reqConfirmPaymentController = confirmPaymentController;

// Order history controller
import { getOrderHistoryController } from './order/getOrderHistory';
export const reqGetOrderHistoryController = getOrderHistoryController;

// Order download controller
import { downloadOrderController } from './order/downloadOrder';
export const reqDownloadOrderController = downloadOrderController;

// Invoice download controller
import { downloadInvoiceController } from './order/downloadInvoice';
export const reqDownloadInvoiceController = downloadInvoiceController;


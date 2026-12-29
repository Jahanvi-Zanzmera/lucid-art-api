// auth
export const SIGNUP = '/sign-up';
export const SIGNIN = '/sign-in';
export const REFRESH_TOKEN = '/refresh-token';
export const FORGOT_PASSWORD = '/forgot-password';
export const RESET_PASSWORD = '/reset-password';
export const SEND_OTP = '/send-otp';
export const RESEND_OTP = '/resend-otp';
export const VERIFY_OTP = '/verify-otp';
export const ACCEPT_TERMS = '/accept-terms';
export const SET_SESSION = '/set-session';
export const CLEAR_SESSION = '/clear-session';

// user
export const CHANGE_PASSWORD = '/change-password';
export const UPDATE_PROFILE = '/update-profile';
export const GET_CURRENT_USER = '/me';
export const LIST_USERS = '/users';
export const GET_USER_BY_ID = '/:userId';
export const GET_USER_NOTIFICATIONS = '/notifications';
export const MARK_NOTIFICATION_AS_READ = '/notifications/:notificationId/read';
export const MARK_ALL_NOTIFICATIONS_AS_READ = '/notifications/mark-read';
export const DELETE_NOTIFICATION = '/notifications/:notificationId';
export const DELETE_ALL_NOTIFICATIONS = '/notifications';
export const GET_NOTIFICATION_PREFERENCES = '/notification-preferences';
export const UPDATE_NOTIFICATION_PREFERENCES = '/notification-preferences';
export const GET_LUCI_PREFERENCES = '/luci-preferences';
export const UPDATE_LUCI_PREFERENCES = '/luci-preferences';

// admin
export const APPROVE_ARTIST = '/artist/:userId/approve';
export const SUSPEND_ARTIST = '/artist/:userId/suspend';
export const SOFT_DELETE_USER = '/user/:userId/soft-delete';
export const RESTORE_USER = '/user/:userId/restore';
export const GET_USER_DETAILS = '/users/:userId/details';
export const ADMIN_LIST_ARTWORKS = '/artworks';
export const GET_ADMIN_ARTWORK_BY_ID = '/artworks/:artworkId';
export const ADMIN_LIST_REPORTS = '/reports';
export const GET_REPORT_BY_ID = '/reports/:reportId';
export const UPDATE_REPORT_STATUS = '/reports/:reportId/status';

// buyer
export const ADD_TO_LIGHTBOX = '/lightbox/add';
export const REMOVE_FROM_LIGHTBOX = '/lightbox/remove';
export const LIST_MY_LIGHTBOX = '/lightbox';
export const REPORT_ARTWORK = '/report-artwork';
export const CART_BASE = '/cart';
export const CART_ITEMS = '/cart/items';
export const CART_ITEM = '/cart/items/:itemId';
export const GET_ORDER_HISTORY = '/orders/history';
export const DOWNLOAD_ORDER = '/orders/:orderId/download';
export const DOWNLOAD_INVOICE = '/orders/:orderId/invoice';

// artist
export const CREATE_ARTWORK = '/artworks';
export const LIST_MY_ARTWORKS = '/artworks';
export const UPDATE_ARTWORK = '/artworks/:artworkId';
export const UPDATE_ARTWORK_STATUS = '/artworks/:artworkId/status';
export const DELETE_ARTWORK = '/artworks/:artworkId';
export const BULK_DELETE_ARTWORKS = '/artworks/bulk-delete';
export const UPDATE_SINGLE_ASSET = '/artworks/:artworkId/assets/:assetIndex';
export const DELETE_SINGLE_ASSET = '/artworks/:artworkId/assets/:assetIndex';
export const LIST_PROJECTS = '/projects';
export const CREATE_PROJECT = '/projects';
export const UPDATE_PROJECT = '/projects/:projectId';
export const DELETE_PROJECT = '/projects/:projectId';
export const ARCHIVE_PROJECT = '/projects/:projectId/archive';
export const UNARCHIVE_PROJECT = '/projects/:projectId/unarchive';
export const UPDATE_ARTIST_PROFILE = '/profile';
export const GET_SALES_HISTORY = '/sales/history';


// questionnaire management (admin only)
export const CREATE_QUESTIONNAIRE_QUESTION = '/questionnaire/questions';
export const UPDATE_QUESTIONNAIRE_QUESTION = '/questionnaire/questions/:questionId';
export const DELETE_QUESTIONNAIRE_QUESTION = '/questionnaire/questions/:questionId';

// license configuration management (admin only)
export const LIST_LICENSE_CONFIGS = '/license-configs';
export const GET_LICENSE_CONFIG_BY_ID = '/license-configs/:id';
export const CREATE_LICENSE_CONFIG = '/license-configs';
export const UPDATE_LICENSE_CONFIG = '/license-configs/:id';
export const DELETE_LICENSE_CONFIG = '/license-configs/:id';
export const GET_LICENSE_CONFIG_STATS = '/license-configs/stats';

// license customization requests
export const ARTIST_LICENSE_CUSTOMIZATION_REQUESTS = '/license-requests';
export const BUYER_LICENSE_CUSTOMIZATION_REQUESTS = '/license-requests';
export const ADMIN_LICENSE_CUSTOMIZATION_REQUESTS = '/license-customization-requests';
export const ADMIN_LICENSE_CUSTOMIZATION_REQUEST = '/license-customization-requests/:id';

// license assignment management (admin only)
export const LIST_LICENSE_ASSIGNMENTS = '/license-assignments';
export const GET_LICENSE_ASSIGNMENT_BY_ID = '/license-assignments/:id';
export const CREATE_LICENSE_ASSIGNMENT = '/license-assignments';
export const UPDATE_LICENSE_ASSIGNMENT = '/license-assignments/:id';
export const DELETE_LICENSE_ASSIGNMENT = '/license-assignments/:id';
export const GET_LICENSE_ASSIGNMENTS_BY_ARTWORK = '/license-assignments/artwork/:artworkId';
export const GET_LICENSE_ASSIGNMENTS_BY_BUYER = '/license-assignments/buyer/:buyerId';
export const GET_LICENSE_ASSIGNMENT_STATS = '/license-assignments/stats';

// common endpoints (accessible to all user types)
export const GET_ARTWORK_DETAILS = '/artworks/:artworkId';
export const GET_STATISTICS = '/statistics';

// public endpoints (no auth required)
export const PUBLIC_LIST_ARTWORKS = '/artworks';
export const PUBLIC_LIST_ARTISTS = '/artists';

// admin analytics
export const GET_ANALYTICS = '/analytics';
export const GET_RECENT_ACTIVITY = '/activity/recent';

// admin content moderation
export const BULK_UPDATE_ARTWORKS = '/artworks/bulk-update';
export const GET_REVIEW_QUEUE = '/artworks/review-queue';

// admin notification management
export const LIST_EMAIL_TEMPLATES = '/email-templates';
export const GET_EMAIL_TEMPLATE_BY_ID = '/email-templates/:templateId';
export const CREATE_EMAIL_TEMPLATE = '/email-templates';
export const UPDATE_EMAIL_TEMPLATE = '/email-templates/:templateId';
export const DELETE_EMAIL_TEMPLATE = '/email-templates/:templateId';
export const SEND_SYSTEM_ANNOUNCEMENT = '/announcements/send';
export const GET_NOTIFICATION_HISTORY = '/notifications/history';

// payment endpoints
export const CREATE_CHECKOUT_INTENT = '/checkout/create-intent';
export const CREATE_DIRECT_CHECKOUT_INTENT = '/checkout/create-direct-intent';
export const CONFIRM_PAYMENT = '/checkout/confirm';
export const GET_PAYMENT_STATUS = '/payments/:paymentId/status';
export const STRIPE_WEBHOOK = '/webhooks/stripe';

// admin payment management
export const ADMIN_PLATFORM_SETTINGS = '/platform-settings';
export const ADMIN_LIST_PAYMENTS = '/payments';
export const ADMIN_GET_PAYMENT = '/payments/:paymentId';
export const ADMIN_LIST_PAYOUTS = '/payouts';
export const ADMIN_GET_PAYOUT = '/payouts/:payoutId';
export const ADMIN_PROCESS_PAYOUT = '/payouts/:payoutId/process';
export const ADMIN_LIST_REFUNDS = '/refunds';
export const ADMIN_PROCESS_REFUND = '/refunds/:refundId/process';
export const ADMIN_PAYMENT_ANALYTICS = '/payments/analytics';

// artist stripe connect
export const CREATE_STRIPE_CONNECT_ACCOUNT = '/stripe-connect/create-account';
export const GET_STRIPE_CONNECT_LINK = '/stripe-connect/account-link';
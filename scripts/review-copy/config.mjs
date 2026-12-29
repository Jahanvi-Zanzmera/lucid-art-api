/**
 * What the client may not see. Paths are relative to the repository root.
 * Private: this folder is never part of the review copy.
 */

/** Files and folders with business logic. They become stubs, or are left out when only withheld code uses them. */
export const withheld = [
    'src/service/analytics/',
    'src/service/artist/',
    'src/service/artwork/artworkSearch.service.ts',
    'src/service/artwork/relatedArtworks.service.ts',
    'src/service/aws/rekognitionService.ts',
    'src/service/cart/',
    'src/service/license/',
    'src/service/luci/',
    'src/service/moderation/',
    'src/service/order/',
    'src/service/payment/checkout.service.ts',
    'src/service/payment/fulfillment.service.ts',
    'src/service/payment/paymentRecords.service.ts',
    'src/service/payment/platformSettings.service.ts',
    'src/service/payment/pricing.service.ts',
    'src/service/payment/webhook.service.ts',
    'src/service/pdf/license-pdf.service.ts',
    'src/service/pdf/license-templates.ts',
    'src/service/qdrant/',
    'src/service/questionnaire/',
    'serverless/src/shared/ffmpeg.ts',
    'serverless/src/shared/watermark.ts',
];

/** Left out completely: private material, business data, and code that only makes sense with withheld parts. */
export const excluded = [
    'docs/private/',
    'scripts/',
    'src/model/luciMessage.model.ts',
    'src/model/luciSession.model.ts',
    'src/model/userBehavior.model.ts',
    'src/scripts/updateArtworkLicenses.ts',
    'serverless/tests/watermark.test.ts',
    'tests/businessRules.test.ts',
    'tests/pricing.test.ts',
    'tests/integration/business.test.ts',
    'tests/integration/payments.test.ts',
    'tests/integration/publicData.test.ts',
];

export const WITHHELD_COMMENT = 'Implementation withheld: proprietary business logic.';

/** Files whose comments describe commercial terms or product rules. */
export const withoutComments = [
    'src/interface/artwork.interface.ts',
    'src/interface/license-assignment.interface.ts',
    'src/interface/license.interface.ts',
    'src/interface/payment.interface.ts',
    'src/interface/platform-settings.interface.ts',
    'src/interface/questionnaire.interface.ts',
    'src/model/artwork.model.ts',
    'src/model/license.model.ts',
    'src/model/platform-settings.model.ts',
];

/** Return types of stubs that would otherwise describe internal data. */
export const opaqueReturns = {
    'BehavioralTracker.getUserBehavior': 'Promise<unknown>',
    'ChatEngine.process': 'Promise<Record<string, unknown>>',
    'SessionManager.getSession': 'Promise<{ history: unknown[] } & Record<string, unknown>>',
    'luciMessageService.getConversationHistory': 'Promise<unknown[]>',
};

/** Names of the live infrastructure, replaced everywhere. */
export const replacements = [
    ['buck-lucid-ai', 'example-bucket'],
    ['147845229256', '123456789012'],
];

/** Sections of CLAUDE.md that describe withheld parts or this process. */
export const privateSections = ['Assistant (Luci)', 'Client review copy'];

/** Types with text values that may be shown: request parameters that the controllers validate anyway. */
export const publicTypes = [
    'role?: "artist" | "buyer" | "guest";',
    "export type SassinessLevel = 'minimal' | 'general' | 'max';",
];

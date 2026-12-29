/**
 * Admin Luci Services - Index
 * Export all admin-related Luci services
 */

// Types
export * from './admin-intent.types';

// Services
export { adminIntentClassifier } from './admin-intent.classifier';
export { adminDataService } from './admin-data.service';
export { adminQueryHandler } from './admin-query.handler';

// Personality
export * from './admin-personality';

// Default export for convenience
import { adminIntentClassifier } from './admin-intent.classifier';
import { adminDataService } from './admin-data.service';
import { adminQueryHandler } from './admin-query.handler';
import { getAdminSystemPrompt, getAdminGreeting, ADMIN_QUICK_ACTIONS } from './admin-personality';

export default {
    classifier: adminIntentClassifier,
    dataService: adminDataService,
    queryHandler: adminQueryHandler,
    getSystemPrompt: getAdminSystemPrompt,
    getGreeting: getAdminGreeting,
    quickActions: ADMIN_QUICK_ACTIONS,
};

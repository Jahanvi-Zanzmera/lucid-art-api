/** Dummy configuration so modules that validate their environment can load. */
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-test-refresh-secret';
process.env.STRIPE_API_SECRET = 'stripe-test-placeholder';
process.env.STRIPE_WEBHOOK_SECRET = 'webhook-test-placeholder';
process.env.OPENAI_API_KEY = 'openai-test-placeholder';
process.env.QDRANT_URL = 'http://127.0.0.1:1';
delete process.env.REDIS_URL;
delete process.env.UPSTASH_REDIS_ENDPOINT;
delete process.env.UPSTASH_REDIS_REST_URL;

# Lucid Art API

Backend of the Lucid Art marketplace, where artists publish and license digital work. Built with Express 5, TypeScript, MongoDB (Mongoose), Stripe, AWS S3 and OpenAI.

`serverless/` holds two separate AWS Lambda functions that watermark uploaded images and videos. It has its own [README](serverless/README.md).

## Setup

You need Node.js 20 or later and a MongoDB replica set. A single-node replica set is enough: sign-up uses a transaction, which a standalone MongoDB does not support.

```bash
npm ci
cp .env.example .env   # then fill in the values
npm run serve
```

The API runs at `http://localhost:5000`. Its documentation is at `/api-docs`, and is off in production unless `ENABLE_API_DOCS=true`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run serve` | Start with reload |
| `npm run build`, then `npm start` | Compile to `dist/` and run |
| `npm run typecheck` | Type check sources and tests |
| `npm run lint` | Lint |
| `npm test` | Run the tests |
| `npm run worker` | Process queued artwork uploads (needs Redis) |
| `npm run admin:promote -- person@example.com` | Give an existing account the admin role |
| `npm run seed:questionnaire` | Fill an empty questionnaire |

Integration tests need a MongoDB replica set and are skipped without one. They create and drop their own `lucid_test_*` databases:

```bash
MONGODB_TEST_URI="mongodb://127.0.0.1:27017/?replicaSet=rs0" npm test
```

## Structure

```
api/              Vercel entry point
src/
  index.ts        Connects, listens and shuts down
  app.ts          Express app: middleware and routes
  config/         Environment, database, Redis, API docs
  routes/         Paths, authentication, validation
  controller/     Reads the request, calls a service, shapes the response
  service/        Business rules and external systems
  middleware/     Authentication, rate limits, validation, errors
  model/          Mongoose schemas
  interface/      Shared types
  workers/        Background jobs
  scripts/        Maintenance commands
  docs/           OpenAPI descriptions
tests/            Unit tests, and HTTP tests in tests/integration/
serverless/       Watermark Lambda functions
```

A request passes through `routes`, `middleware`, `controller` and `service` to `model`. Business rules belong in `service/` only. [CLAUDE.md](CLAUDE.md) lists the rules for contributors and AI assistants.

## Security

- Sign-in returns a short-lived access token and a refresh token. Changing the password ends all sessions.
- Admin accounts cannot be created through the API.
- Browsers may only call the API from `ALLOWED_ORIGINS`.
- Original artwork files are only given to the owner, admins and buyers with a license. Everyone else gets the watermarked version.
- Prices always come from the database, never from the request. Payments are checked with Stripe before a license is granted.

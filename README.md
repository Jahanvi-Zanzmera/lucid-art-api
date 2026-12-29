# lucid-art API (backend)

A Node.js/Express + TypeScript backend for Lucid Art with JWT auth, MongoDB (Mongoose), validation, and Swagger (OpenAPI) docs.

## Prerequisites

- Node.js 18+
- MongoDB instance (Local or cloud)

## Quick start

```bash
# from backend/
npm install

# copy env and edit values
cp .env.example .env  # if you have one, otherwise create .env (see below)

# start dev
npm run serve

# build & start
npm run build && npm run start
```

Server will run at `http://localhost:5000` by default.

## Scripts

```bash
npm run dev     # ts-node-dev with watch
npm run build   # tsc compile to dist
npm run serve   # node src/index.ts
```

## API base paths

- Auth routes: `http://localhost:5000/api/auth`
- User routes: `http://localhost:5000/api/user`

## Swagger docs

- UI: `http://localhost:5000/api-docs`
- JSON: `http://localhost:5000/swagger.json`

Swagger annotations live under `src/docs/*.ts`. Business logic remains separate.

## Project structure

```
backend/
  src/
    controller/        # route handlers
      auth/
      common/
    middleware/
      utils/           # auth middleware
      validation/      # express-validator rules
    model/             # Mongoose models
    interface/         # TS interfaces
    routes/            # Express routers
    docs/              # Swagger JSDoc annotations
    index.ts           # app bootstrap
```

## Development notes

- Validation uses `express-validator`.
- Auth uses JWT (`authenticateToken` middleware) and Mongoose User model.
- Full-text search: a MongoDB text index on `username`, `email`, `bio`.

## Health check

- GET `/health` → `{ status: "ok 🚀" }`


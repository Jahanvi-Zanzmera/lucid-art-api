# Rules for this repository

These rules bind every contributor and AI assistant. If a task conflicts with one, stop and ask.

## Before you finish

All four must pass. Report the real result, including failures.

```bash
npm run typecheck
npm run lint
MONGODB_TEST_URI="mongodb://127.0.0.1:27017/?replicaSet=rs0" npm test
npm run build
```

For changes in `serverless/`, also run `npm run typecheck` and `npm test` there. Tests that are skipped because `MONGODB_TEST_URI` is missing do not count as passed.

## Structure

- `routes/`: path, authentication, validation, controller. No logic.
- `controller/`: reads the request, calls services, shapes the response. No pricing, scoring, ranking, entitlement rules, aggregation pipelines or prompts.
- `service/`: business rules and external systems. Services never receive `req` or `res`. The only exception is response streaming in `service/luci/chat/chat.engine.ts`.
- `model/`: schemas and indexes only.
- `interface/`: shared types. `config/`: environment and connections. `utils/`: small helpers without business meaning.
- One responsibility per file. New files stay under 300 lines and new functions under 60. Do not grow a file that is already larger.
- Register fixed paths before paths with parameters (`/items/stats` before `/items/:id`).

## Code

- Strict TypeScript. No new `any`, `@ts-ignore` or non-null assertion on data from outside. `req.authUser!` is fine behind `authenticateToken`.
- Throw `CustomError(message, status)` for expected failures and let `errorHandler` answer. Do not catch an error only to return a 500.
- Never swallow an error. Log it with `console.error`, or rethrow it.
- No `console.log`, commented-out code, unused exports or unused dependencies.
- Comments explain why, not what.
- Do not add a dependency or an abstraction without a present need. Ask before adding a dependency.

## Security

- Every route has `authenticateToken` unless it is public on purpose. Add `authorizeRoles` where a role is required.
- Check ownership in the query or service whenever an id comes from the client. A valid token is not permission to read another user's data.
- Take the user id from `req.authUser`, never from the body or query.
- Validate all input. Convert query values to strings or numbers before they reach MongoDB, so operators such as `$ne` cannot get in. Never pass `req.body` to an update.
- Escape user text with `escapeHtml` before it goes into an email or HTML.
- Download user-supplied URLs only with `utils/safeDownload.ts`.
- Original artwork URLs and storage keys only go to the owner, admins and buyers with a license. Everyone else gets `toPublicAsset`.
- A file without a watermark must never be published. Fail instead.
- Never return or log passwords, tokens, one-time codes, API keys, connection strings, `secretId` or other users' emails. Responses with status 500 stay generic.
- Secrets come from environment variables. Add each new variable to `.env.example` without a value. If you find a real secret, report its place and type, never its value.
- New public or costly endpoints get a rate limit from `middleware/security.ts`.

## Payments

- Prices, currency and amounts come from the database, never from the client.
- A license is granted only after Stripe confirms the payment, the amount covers the items and the buyer matches.
- Granting must be safe to repeat.

## Assistant (Luci)

- Only data that is already public may be indexed or sent to the model. `service/luci/knowledgeBase.ts` is the only place that decides this.
- Model output is untrusted. It must never choose a collection, a query or a permission.

## Tests

- Test every bug fix and every change to payments, access control or business rules.
- Before refactoring untested critical code, write tests for its current behaviour.
- Never skip, weaken or delete a test to make a change pass.

## Git

- Small commits with a clear message. No AI co-author lines.
- Do not push, deploy, rewrite history, or run scripts from `src/scripts/` against a real database without explicit approval.

## Client review copy

- `scripts/review-copy/` builds the copy that the client sees. `config.mjs` lists what is withheld.
- When you add or move business logic, add its file to `config.mjs` in the same change. If you are unsure whether something is business logic, withhold it.
- Never edit the copy by hand, and never send or publish it. The owner does that.
- `docs/private/` and business details never go into the copy, public docs, comments or commit messages.

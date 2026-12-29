# Audit report (private)

Do not share this file with the client. The review copy never contains it.

Scope: the whole repository (Express API and the watermark Lambda functions in `serverless/`) and its git history, which was a single commit.

## Result

| Check | Before | After |
| --- | --- | --- |
| Type check, API | Passed | Passed, now including tests |
| Tests, API | None existed | 44 passed |
| Lint, API | Not set up. First run: 649 errors | 0 errors, 371 warnings, nearly all existing `any` types |
| Vulnerable packages, API | 64 (5 critical, 44 high) | 12 (2 critical, 10 moderate) |
| `npm ci`, Lambdas | Failed, lockfile out of date | Works |
| Tests, Lambdas | Failed to start | 5 passed |
| Vulnerable packages, Lambdas (runtime) | Not measurable | 3 (2 critical, 1 high) |

The API tests run against a real MongoDB replica set and over HTTP. The compiled server was started, answered requests and shut down cleanly. **Not tested:** live Stripe, OpenAI, Qdrant, S3, Brevo, Redis and Vercel, because no credentials were available.

**Secrets:** none found in the code, configuration or git history. Nothing needs to be rotated because of this repository.

## Critical, fixed

1. **The assistant could show any visitor all user records.** "Show me all users" returned raw documents, and the model's own output could name the collection. It now lists only published work and licenses, with chosen fields.
2. **Private data was indexed for the assistant.** Carts, payments, messages, emails and drafts of all users went into the vector database and were used as context in any visitor's chat. Only public documents and fields are indexed now. See "Do after deploying".
3. **The raw database was readable without signing in** through `/api/db` and `/api/luci/db`, password hashes included. These routes are now for admins, and secret collections are never returned.
4. **Anyone could register as an admin** by sending `role: admin`. Admins are now promoted with `npm run admin:promote`.
5. **Payments were not checked against the buyer or the price.** A payment could be confirmed for someone else, or for less than the items cost. Ownership and amount are now checked, and repeating a confirmation is safe.
6. **Anyone could change an artist's profile** without signing in. It now needs the owner's token.
7. **Original files were given away.** Public listings, artwork details and featured images returned the original URL and storage key instead of the watermarked version.

## High, fixed

1. **A failed watermark published the original** as if it were watermarked. This also happened when the logo was missing. The function now fails and is retried.
2. Other users' assistant sessions, history and behaviour could be read and deleted by guessing an id.
3. Vector database and category changes, including deleting everything, were open to anyone.
4. One-time codes had no enforced attempt limit, and sessions survived a password change.
5. The server downloaded any URL a user sent, including internal addresses (SSRF).
6. Upload links could be requested for any storage path.
7. Drafts, unpublished work and artist emails were visible to everyone.
8. User text went into HTML emails without escaping.
9. CORS accepted any `vercel.app` site, and there were no security headers or rate limits.
10. **The database connection asked for `snappy` compression, which is not installed.** In my test, every query failed against a server that supports it.
11. A buyer's purchase notification linked the original of the first file, even if they had bought another one.
12. 64 vulnerable packages, reduced to the 12 listed below.

## Medium, fixed

1. License statistics for admins were unreachable: `/license-assignments/stats` and `/license-configs/stats` were hidden by `/:id`. A test now guards against this.
2. Background uploads never saved the project and subject model.
3. Bulk artwork updates changed the data before checking that a reason was given.
4. The check for duplicate license assignments never matched.
5. TLS certificates were not verified for Redis.
6. Errors returned internal messages, and logs contained part of an API key and email addresses.
7. Converted media kept the wrong file type, for example JPEG data labelled as TIFF.
8. Some responses contained Mongoose internals, including fields meant to stay hidden.
9. The queue worker never connected to the database.
10. ZIP entries used artists' file names unchecked.

## Low, fixed

- 324 debug logs, dead modules, unused exports and unused packages were removed.
- A 5,142-line controller was split into services. Checkout, fulfilment, cart, search, ranking, statistics and licensing rules moved out of controllers.
- Cart pricing, the moderation queue and license statistics moved into services as well.
- 18 documented endpoints did not exist. A test now compares the API docs with the routes.
- The script that overwrites the licenses of every artwork now only previews, unless run with `--apply`.

## Open: needs a decision or infrastructure access

| Severity | Finding | Recommendation |
| --- | --- | --- |
| High | Originals in S3 appear to be publicly readable, and the key of a watermarked file contains the key of its original. | Make `artworks/` private and serve originals through signed links only. |
| High | A platform fee of exactly 15% with a minimum of 50 is reset to 0 on every read. This was meant to migrate old data. | Remove it from `platformSettings.service.ts` once the live settings are checked. |
| High | MongoDB driver advisories (2 packages rated critical) concern DNS-based connection strings and OIDC sign-in. The fix needs mongoose 9. | Plan the major upgrade. |
| High | The Lambda layer supplies `sharp`, which has known image library flaws. | Build a new layer with sharp 0.35.6 or later. |
| Medium | There is no unique index on payments, so two simultaneous confirmations could record a payment twice. | Add a unique index after checking for existing duplicates. |
| Medium | `username` is unique but defaults to `null`, so a second account without one can be refused. | Change to a partial index with a migration. |
| Medium | A partial refund marks only the first item as refunded. | Decide the rule, then store the item in the refund's metadata. |
| Medium | Mixed currencies are charged in the default currency. | Reject or convert. |
| Medium | Terms can be accepted for an account by email, without signing in. | Require a token once the frontend can send it. |
| Medium | Packages without a small fix: aws-sdk v2, archiver, bullmq (10 moderate). | Move to AWS SDK v3, then update the others. |
| Low | Rate limits are counted per server instance. | Use a shared Redis store. |
| Low | Guests choose their own chat id, which works like a password. | Issue random ids on the server. |
| Low | Large files remain: the chat engine (2,147 lines), vector service, admin data service, S3 service, and the create and update controllers for artworks and profiles. | Split them step by step, with tests first. |

## Do after deploying

1. As an admin, call `POST /api/luci/qdrant/recreate`, then `POST /api/luci/qdrant/sync` once with role `artist` and once with `buyer`. **Until then old private data stays in Qdrant**, and the assistant answers without platform context.
2. Set `ALLOWED_ORIGINS`, and `VERCEL_PREVIEW_SUFFIX` if you use previews. Other sites are now refused.
3. Check that the watermark logo exists at `WATERMARK_LOGO_KEY`.
4. If Redis uses a self-signed certificate, replace it.

## Changes the frontend may notice

- Saving an artist profile needs the access token.
- Assistant calls that use an account id need that account's token. Guest ids still work.
- Listings return `url` as the watermarked file, or `null` while there is none, and no longer return `key`.
- Changing the password signs the user out everywhere.
- Signing up as an admin is refused.
- Messages of status 500 are generic.
- `npm start` needs `npm run build` first, and the API docs are off in production.

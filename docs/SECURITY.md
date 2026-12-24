# Security Design

EntangledEcho runs on one machine with local storage. Its threat model covers two kinds of risk:

- other signed-in users of the same deployment;
- anything on the network that can reach the API.

## Identity

| Who | How they are identified | Where it's checked |
| --- | --- | --- |
| Creator (user) | Clerk session JWT, sent as `Authorization: Bearer` (or Clerk's `__session` cookie) | `authenticate` in `apps/api/src/middleware/auth.ts` verifies it with `CLERK_SECRET_KEY` |
| Administrator | `admin_session` cookie | Verified in both the Next.js middleware and the API |

The admin session cookie works as follows:

- **Format:** `<expiry>.<HMAC-SHA256(ADMIN_SESSION_SECRET, "admin:"+expiry)>`.
- **Properties:** HttpOnly, SameSite=Lax, valid for 12 hours.
- **How it's issued:** only by `POST /api/auth/login` after a constant-time password check.
- **When it's disabled:** when `ADMIN_PASSWORD` is not set. There is no default password.

## Authorization

| Resource | Rule |
| --- | --- |
| `/health`, `/api/media/*` | Public. Images must load in `<img>` tags; paths are confined to `storage/post-media` |
| Reading data | A signed-in user |
| Handle-specific data: account, posts, audience, CSV, niche, recommendations, feedback, predictions, personal training, scheduling, digests | The handle must be **linked** to the user (`apps/api/src/lib/user-links.ts`); admins can access any handle |
| Calendar, notifications, chat history | Keyed by Clerk user id, so only the owner sees them |
| Deleting or cancelling jobs, accounts and models; global training; queue controls; `/api/admin/*` | Admin session only |
| Scraping | Users: linked handles only, headless, at most 60 posts. Admin: unrestricted |
| `/internal/tick` | Admin session or a direct request from localhost |

### Linked handles

A user links a handle when they add it on the dashboard, connect it through Graph API login, or save their profile.

- Each user can link at most `MAX_LINKED_HANDLES` (default 5) handles, which prevents bulk enumeration.
- Users can unlink handles in Settings.

Instagram data is public and anyone can scrape it, so **linking is not proof of ownership**. Ownership is proven only by Meta Graph API login, which marks the handle as *verified*.

### Publishing

Live publishing uses the Meta token in `.env` (`META_GRAPH_ACCESS_TOKEN`). A post is only sent to Instagram when all of these hold:

1. The post's handle equals `META_IG_HANDLE`, the account the token belongs to.
2. The user who scheduled it has a Graph-verified link to that handle.

Every other post goes to the mock provider. This prevents one user's scheduled post from being published to another person's account.

## Input handling

- Handles are validated (`/^[a-z0-9._]{1,30}$/`, no leading dot) before they are used in any filesystem path. This blocks `.` and `..`, which previously could have deleted all of `storage/` through the account-delete route.
- Media paths are resolved and must stay inside `storage/post-media`.
- Uploads are size- and type-checked and processed in memory (see `scripts/test_upload_security.ts`).
- Rate limits apply per signed-in user (per IP for anonymous requests) on scraping, recommendations and chat.

## Transport and browser

- CORS allows only `WEB_ORIGIN`, with credentials.
- Security headers are tested by `scripts/test_security_headers.ts`.
- The ML service binds to 127.0.0.1 when started by `run.sh`.

## Secrets

- `.env` and `apps/web/.env.local` are git-ignored, and `scripts/scan_secrets.py` runs in CI.
- Meta tokens are encrypted at rest with AES-256-GCM (`TOKEN_ENC_KEY`).

## Data safety

- Writes are atomic: a temporary file is written, then renamed. Each file is protected by a per-file lock.
- `scripts/backup.sh` takes daily hard-linked snapshots of `storage/` and the models to `BACKUP_DIR`.

## Tests

- `apps/api/test/security.test.ts`: handle validation, the admin session, chat context.
- `apps/api/test/ownership.test.ts`: linking, the link cap, and the access guard.
- `scripts/test_admin_auth.ts`: forged and expired cookies, and the 401/403 boundaries over HTTP.
- `apps/web/e2e/pages.spec.ts`: a signed-in user is refused another user's account. This needs a Clerk test user.

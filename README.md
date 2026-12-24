# EntangledEcho — Quantum-Inspired Social Optimization & Publishing Platform

EntangledEcho is an AI-driven social media management and optimization platform tailored for creators and small businesses. It connects Instagram and Facebook accounts, ingests and normalizes engagement data, provides QUBO-based quantum-inspired post schedule optimization via simulated annealing, generates trend-aligned content recommendations, schedules and auto-publishes posts, and delivers audience analytics and alerts.

---

## 1. System Architecture

The platform is structured as an integrated monorepo:
* **Web Frontend** (`apps/web`): Next.js 15 App Router (React 19), TypeScript, Tailwind CSS, `@dnd-kit` Drag-and-Drop Calendar, Recharts analytics, Clerk authentication.
* **API Service** (`apps/api`): Node.js / Express, Playwright scraper, AES-256-GCM token encryption, 60s background publishing tick, weekly model retrain, local atomic JSON storage with mutual exclusion.
* **ML / Optimizer Service** (`services/ml`): Python 3.13, FastAPI, LightGBM engagement model on MiniLM caption embeddings, `dimod` / `dwave-samplers` QUBO scheduling.

### Everything runs locally

There is no database or cloud storage. All data lives on disk in `storage/` (git-ignored):

| Path | Contents |
| --- | --- |
| `storage/profiles/`, `storage/posts/` | Scraped creator profiles and posts (one JSON file per handle) |
| `storage/post-media/{handle}/{shortcode}/` | Downloaded post images, served by `GET /api/media/image` |
| `storage/jobs.json` | Scrape job queue |
| `storage/models.json` | Model registry (written by the ML service, read by the API) |
| `storage/predictions.jsonl` | Prediction log |
| `storage/niches/`, `storage/recommendations/`, `storage/preferences/` | Niche analysis, recommendation cache, feedback weights |
| `services/ml/artifacts/` | Trained model files (`.joblib`) and the caption-embedding cache |

### Backups

`scripts/backup.sh` snapshots `storage/` and `services/ml/artifacts/` into `BACKUP_DIR` (default `~/EntangledEcho-backups`). Unchanged files are hard links, so daily snapshots only cost what changed; the newest 14 are kept. When `BACKUP_DIR` is set in `.env`, the API takes a snapshot once a day. Restore with `scripts/backup.sh --restore <snapshot-dir>` while the app is stopped. Point `BACKUP_DIR` at an external drive or a cloud-synced folder to survive a disk failure.

### Data sources

* **Meta Graph API** (recommended for real accounts): the creator logs in with Meta, which proves ownership, gives private insights (reach, saves, shares) and is the only path to live publishing.
* **Playwright scraper** (research / demo): reads public profile data. It can break whenever Instagram changes its pages and scraping is against Instagram's terms, so use it for the research dataset and demos, not as the product's main data path.

### Logs

The API writes JSON logs to `logs/api.log` (rotated at 20 MB) as well as to the console.

---

## 2. Quickstart & Setup

### Prerequisites
* **Node.js**: v22+
* **pnpm**: v12.9+
* **Python**: 3.13 (with `pip`)
* **Operating System**: Linux / macOS recommended

### Installation & Run

1. **Clone and Install Dependencies**:
   ```bash
   pnpm install
   pip install torch --index-url https://download.pytorch.org/whl/cpu   # CPU build, much smaller
   pip install -r services/ml/requirements.txt
   ```

2. **Configure Environment**:
   Copy `.env.example` to `.env` and fill in at least the Clerk keys, `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET`:
   ```bash
   cp .env.example .env
   ```
   Next.js reads only `apps/web/.env.local`, so put the Clerk keys, `NEXT_PUBLIC_API_URL`, `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` there too (same values).

3. **Start All Services**:
   ```bash
   ./run.sh        # production build
   ./run.sh dev    # live reload
   ```
   `run.sh` only stops leftover EntangledEcho processes on ports 3000/4000/8001; if another program holds a port it tells you instead of killing it.
   Or using Docker Compose:
   ```bash
   docker compose up --build
   ```

Services will be accessible at:
* **Web Application**: [http://localhost:3000](http://localhost:3000)
* **Admin Control Panel**: [http://localhost:3000/admin](http://localhost:3000/admin) (password: `ADMIN_PASSWORD`; admin is disabled when it is unset)
* **API Backend**: [http://localhost:4000](http://localhost:4000)
* **ML Optimizer**: [http://localhost:8001](http://localhost:8001)

### Local Image Chat

Image Chat uses a local Ollama vision model. Images are validated and processed in memory by the API, sent to Ollama on the same machine, and are not saved by this feature.

1. Install [Ollama](https://ollama.com/download) and pull the vision model (about 3.2 GB):
   ```bash
   ollama pull qwen2.5vl:3b
   ```
2. Keep the default local settings in `.env`, or set:
   ```ini
   OLLAMA_BASE_URL=http://127.0.0.1:11434
   OLLAMA_VISION_MODEL=qwen2.5vl:3b
   ```
3. Start the application on the same machine as Ollama with `./run.sh dev`, sign in, and open [http://localhost:3000/chat](http://localhost:3000/chat).

The first response can take around half a minute on a CPU-only laptop. The chat can discuss an attached image over multiple turns, then help shape or revise captions. If Ollama is stopped or the model is missing, Image Chat displays a setup error instead of calling an external model API.

---

## 3. Data Modes (`DATA_MODE`)

The data layer supports three distinct operating modes configured via the `DATA_MODE` environment variable:

1. **`DATA_MODE=seed` (Default / Development / Demo)**:
   * Uses real, pre-scraped and normalized creator profiles and posts stored locally in `storage/profiles/` and `storage/posts/` (1,250 creators, 5,863 posts).
   * Fully offline: Requires zero external Meta Graph API tokens or scraping during runtime.
2. **`DATA_MODE=mock`**:
   * Uses static in-memory fixtures and simulated network delays for fast, deterministic unit and integration testing.
3. **`DATA_MODE=live`**:
   * Calls the official Meta Graph API v19 for authenticated Instagram Business / Creator accounts and Facebook Pages.
   * Fetches real user insights (`reach`, `impressions`, `shares`, `saved`), audience demographics (`audience_gender_age`, `audience_country`), and publishes media via the container creation flow.

---

## 4. Environment Variables

See `.env.example` for the full list. The important ones:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk sign-in (web) and token verification (API) |
| `ADMIN_PASSWORD` | Admin panel password. No default: admin is disabled when unset |
| `ADMIN_SESSION_SECRET` | Signs the HttpOnly admin session cookie; must match in `.env` and `apps/web/.env.local` |
| `WEB_ORIGIN` | Browser origins allowed to call the API (CORS), default `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL`, `ML_SERVICE_URL` | Service URLs (defaults `http://localhost:4000`, `http://localhost:8001`) |
| `GEMINI_API_KEY`, `NVIDIA_API_KEY` | LLMs for chat and recommendations (Gemini first, NVIDIA fallback) |
| `OLLAMA_BASE_URL`, `OLLAMA_VISION_MODEL` | Local vision model for Image Chat |
| `AUTO_RETRAIN`, `AUTO_RETRAIN_DAYS` | Weekly global retrain when new post data exists (on by default) |
| `AUTO_RESCRAPE_HANDLES`, `AUTO_RESCRAPE_DAYS` | Opt-in weekly re-scrape of the listed handles |
| `TOKEN_ENC_KEY` | AES-256-GCM key for Meta tokens at rest |

### Access control

* Every API route except `/health` and `/api/media/*` (images for `<img>` tags) needs a Clerk session token.
* Admin actions (deleting accounts, jobs and models, training the global model, queue controls, `/api/admin/*`) need the signed admin session from `/admin`.
* `/internal/tick` is accepted from the admin session or from this machine only.
* Users can only use the Instagram handles **linked** to their account (added on the dashboard, max 5, removable in Settings); admins can use any. Live publishing additionally needs a Meta-verified link. Full model: [`docs/SECURITY.md`](docs/SECURITY.md).

---

## 5. Verification & Benchmark Test Suite

Unit tests:

```bash
pnpm --filter api test                 # creator insights, timezones, handle validation, admin session, chat turns
python -m pytest -q services/ml/tests  # feature row alignment, leave-one-out baselines, model registry
```

Browser tests (start the app with `./run.sh` first):

```bash
pnpm --filter web test:e2e
```

Public pages always run. The signed-in page tests need a Clerk **development** test user: create one in the Clerk dashboard and add `E2E_CLERK_USER_EMAIL` and `E2E_CLERK_USER_PASSWORD` to `apps/web/.env.local`. Without them those tests are skipped.

How the engagement model works and how good it really is: [`docs/ML_MODEL.md`](docs/ML_MODEL.md).

All claims, requirements, and NFRs are validated by standalone test scripts in `scripts/`:

```bash
# Security & RBAC Tests
./apps/api/node_modules/.bin/tsx scripts/test_path_traversal.ts           # Path traversal & handle regex
./apps/api/node_modules/.bin/tsx scripts/test_upload_security.ts          # Magic bytes, size limit, Sharp re-encode
./apps/api/node_modules/.bin/tsx scripts/test_security_headers.ts         # Next.js security headers
./apps/api/node_modules/.bin/tsx scripts/test_token_encryption.ts         # AES-256-GCM encryption at rest (FR-08)
./apps/api/node_modules/.bin/tsx scripts/test_admin_auth.ts               # Admin role 403 checks (FR-06)
python scripts/scan_secrets.py                                            # Git history & code secret scan

# Functional Requirements (FR) Verification
./apps/api/node_modules/.bin/tsx scripts/test_fr24_feedback.ts            # FR-24 Accept/Reject learning loop
./apps/api/node_modules/.bin/tsx scripts/test_publishing_bench_and_retry.ts # FR-26/27/28 Publish bench & retry backoff
./apps/api/node_modules/.bin/tsx scripts/test_csv_export_count.ts         # FR-31 CSV export row count match
./apps/api/node_modules/.bin/tsx scripts/test_email_smtp_sink.ts          # FR-34 Live RFC 5321 SMTP email sink

# Non-Functional Requirements (NFR) Benchmarks
python scripts/benchmark_scheduler_runtime.py                             # NFR 4.1.3 Scheduler 30d/5-account (<10s)
./apps/api/node_modules/.bin/tsx scripts/test_concurrent_storage_writes.ts # JSON concurrent-write integrity (50 writes)
./apps/api/node_modules/.bin/tsx scripts/benchmark_caption_latency.ts     # NFR 4.1.4 Cold-cache caption latency (<5s)
./apps/api/node_modules/.bin/tsx scripts/test_publish_within_60s.ts       # NFR 4.1.5 Publishing within 60s
./apps/api/node_modules/.bin/tsx scripts/test_500_post_sync.ts            # NFR 4.1.6 500-post sync timing (<5 min)
./apps/api/node_modules/.bin/tsx scripts/benchmark_100_vus_crud.ts        # NFR 4.1.2 100 concurrent VUs CRUD test
./apps/api/node_modules/.bin/tsx scripts/benchmark_dashboard_load.ts      # NFR 4.1.1 Dashboard load latency
```

---

## 6. Known Limitations & Deviations

1. **Shares & Saves in Public Data (FR-16)**:
   * Instagram does not expose private metrics (`shares`, `saved`, `reach`) in public DOM or unauthenticated endpoints. These fields are strictly `null` for public scraped profiles and only populated when an account connects via Meta Graph API with `instagram_manage_insights`.
   * The ML models use log-engagement rate $\ln((\text{likes} + \text{comments}) / \text{followers})$ as the target.
2. **Competitor Reach & Demographics (FR-30, FR-32)**:
   * Meta Graph API enforces strict privacy boundaries: Competitor `reach`, `impressions`, and `demographics` cannot be queried for accounts you do not own. Competitor analysis uses Meta Business Discovery (public metrics: followers, media count, public likes/comments) or normalized local profiles.
3. **Cold-Cache Dashboard Load (NFR 4.1.1)**:
   * Cold-cache dashboard load averages 5.68 s (exceeding the 3.0 s target) due to initial SSR bundle evaluation and Clerk auth handshake redirect overhead. Warm cached page loads average 715 ms (passing SLA).
4. **Quantum-Inspired Solver (FR-17)**:
   * The scheduler formulates post assignment as a Quadratic Unconstrained Binary Optimization (QUBO) problem solved classically with D-Wave's Simulated Annealing Sampler (`dwave-samplers`). It is "quantum-inspired" and does not require quantum hardware.

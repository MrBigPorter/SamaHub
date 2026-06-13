# SamaHub

[![CI](https://github.com/your-org/samahub/actions/workflows/ci.yml/badge.svg)](https://github.com/your-org/samahub/actions/workflows/ci.yml)
[![Deploy](https://github.com/your-org/samahub/actions/workflows/deploy.yml/badge.svg)](https://github.com/your-org/samahub/actions/workflows/deploy.yml)

**Real-time messaging backend** — NestJS + GraphQL + Socket.IO + Prisma + PostgreSQL.

> **Why this stack?** NestJS provides a structured, opinionated framework (controllers, providers, modules) that scales well for monorepos. Prisma gives us type-safe database access with auto-generated TypeScript types. Socket.IO handles real-time WebSocket communication with automatic fallback. GraphQL (code-first) gives clients flexible data fetching.

---

## Table of Contents

- [Quick Start](#quick-start-one-click-deploy)
- [Architecture Overview](#architecture-overview)
- [Commands](#commands)
- [Configuration](#configuration)
- [File Storage (Multi-Mode)](#file-storage-multi-mode)
- [Nginx Proxy](#nginx-proxy)
- [CI/CD Pipeline](#cicd-pipeline)
- [Why This Architecture?](#why-this-architecture)
- [Interview Notes](#interview-notes)
- [Upgrade Path](#upgrade-path)

---

## Quick Start (One-Click Deploy)

### Prerequisites

- **Docker Desktop / Orbstack** — container runtime for PostgreSQL, Redis, and the app services
- **Node.js 20+** — only needed for the one-time setup wizard
- **OpenAI API Key** — the only required configuration

```bash
# 1. Clone
git clone https://github.com/your-org/samahub.git
cd samahub

# 2. One-click config (opens browser GUI)
make setup
```

This opens a browser configuration page. Fill in your OpenAI API Key — everything else (DB passwords, JWT secrets, Redis passwords, encryption keys) is **auto-generated** using `crypto.randomBytes()`.

```
┌──────────────────────────────────────────────────────┐
│  🔧 SamaHub Setup Wizard                             │
│                                                      │
│  ─── Required ───────────────────────                │
│  OpenAI API Key:  [sk-........................]      │
│                                                      │
│  ─── Optional ───────────────────────                │
│  AWS S3:          [.......................]           │
│  Firebase:        [.......................]           │
│  Sentry:          [.......................]           │
│  ...                                                  │
│                                                      │
│  ┌──────────────────────────────────────────────┐    │
│  │  Generate .env                                │    │
│  └──────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────┘
```

```bash
# 3. Start all services
make up
```

Done! Open http://localhost:4000 to access the API.

> **Zero-dependency wizard** — the setup script is a vanilla Node.js HTTP server with no npm dependencies. It generates cryptographically secure secrets, writes them to `deploy/.env.dev`, and creates a `.env` symlink. No npm install needed before `make up`.

---

## Architecture Overview

```
samahub/
├── apps/
│   └── backend/              # NestJS API (GraphQL + REST + WebSocket)
│       ├── src/               # Application source code
│       ├── prisma/            # Database schema & migrations
│       └── docker/            # Docker entrypoint (auto-migration)
├── services/
│   └── ai/                   # AI service (OpenAI / Claude / GLM)
├── packages/
│   └── shared/               # Shared types, DTOs, and utility functions
├── scripts/
│   └── setup.js              # Browser-based config wizard (zero deps)
├── deploy/
│   ├── .env.dev              # Local development config (gitignored)
│   ├── .env.prod             # Production config on VPS (gitignored)
│   └── init-vps.sh           # One-time VPS bootstrap script
├── docker-compose.yml        # 4-service Docker Compose
├── Makefile                  # Automation: setup, up, down, backup, etc.
└── .github/workflows/        # CI/CD pipelines (2 workflows)
```

### Services

| Service | Container Name | Port | Tech | Role |
|---------|---------------|------|------|------|
| `postgres` | `samahub-postgres` | 5432 | PostgreSQL 16 | Primary database |
| `redis` | `samahub-redis` | 6379 | Redis 7 | Cache, session store, BullMQ queue |
| `sama-backend` | `samahub-backend` | 4000 (host) | NestJS | GraphQL API + REST endpoints + WebSocket |
| `sama-ai` | `samahub-ai` | 5000 (internal only) | Node.js + AI SDKs | OpenAI / Claude / GLM proxy (not exposed to host) |
| `sama-nginx` 🛑 | `samahub-nginx` | 80 / 443 | Nginx (Alpine) | Standalone reverse proxy (disabled by default — see [Nginx Proxy](#nginx-proxy)) |

> ⚠️ `sama-nginx` is **disabled by default** in `docker-compose.yml`. SamaHub uses the shared JoyMini nginx for production. See the [Nginx Proxy](#nginx-proxy) section to understand the dual-layer approach.

### Module Breakdown (DDD Bounded Contexts)

| Module | Description | Key Patterns |
|--------|-------------|-------------|
| Identity | Registration, login, JWT, sessions | Access + Refresh tokens, bcrypt |
| Chat | 1-on-1 messaging, history, recall | CQRS with read receipts |
| Group | Group management, invites, roles | Admin/member hierarchy |
| Contact | Friends, search, friend requests | Bidirectional confirmation |
| Call | WebRTC signaling (LiveKit SFU) | Token-based room auth |
| File | S3 presigned URLs for upload/download | Client-side encryption |
| AI | Smart reply, content polish | Multi-provider abstraction |
| Notification | FCM push notifications | Device token management |
| Queue | BullMQ async job processing | Redis-backed job scheduler |

---

## Commands

| Command | Description |
|---------|-------------|
| `make setup` | Open browser config wizard |
| `make up` | Start all services (build + run) |
| `make down` | Stop all services gracefully |
| `make restart` | Restart all services |
| `make logs` | Tail combined container logs |
| `make show-secrets` | View all auto-generated credentials |
| `make db-backup` | Dump database to `backups/` directory |
| `make db-restore FILE=x.sql` | Restore database from backup |
| `make psql` | Interactive PostgreSQL shell |
| `make redis-cli` | Redis CLI (auto-authenticated) |
| `make nginx-up` | Start standalone Nginx proxy |
| `make nginx-down` | Stop standalone Nginx |
| `make nginx-logs` | Tail Nginx access + error logs |
| `make clean` | Stop + remove all containers and volumes |

---

## Configuration

**Only 1 required field**: `OPENAI_API_KEY`

The setup wizard auto-generates everything else with **cryptographically secure random values** (via `crypto.randomBytes(32).toString('hex')`). All optional services gracefully degrade when their config is empty.

| Config | Auto-generated | Why it's needed |
|--------|---------------|-----------------|
| `JWT_SECRET` | ✅ 64-char hex | Signs access tokens — without this, anyone could forge JWTs |
| `JWT_REFRESH_SECRET` | ✅ 64-char hex | Signs refresh tokens — separate from access secret for rotation |
| `POSTGRES_PASSWORD` | ✅ 32-char random | Database authentication — prevents unauthorized data access |
| `REDIS_PASSWORD` | ✅ 32-char random | Redis authentication — protects session/cache data |
| `ENCRYPTION_KEY` | ✅ 64-char hex | Application-level encryption for sensitive fields |
| `STORAGE_MODE` + R2/S3 fields | ❌ Optional (empty => skipped) | File uploads — see [File Storage section](#file-storage-multi-mode) for three modes |
| `FCM_*` | ❌ Optional (empty => skipped) | Push notifications — silently skips if unconfigured |
| `SENTRY_DSN` | ❌ Optional (empty => skipped) | Error monitoring — standard NestJS Sentry integration |
| `LIVEKIT_*` | ❌ Optional (empty => skipped) | WebRTC calls — feature-disabled when absent |

---

## File Storage (Multi-Mode)

File uploads support **three storage modes** — choose based on your infrastructure preference and budget. The default is **Cloudflare R2** (10GB free tier, no egress fees).

### Quick Comparison

| Mode | Env Value | Primary Storage | Backup | Use Case |
|------|-----------|-----------------|--------|----------|
| ☁️ **R2** | `r2` | Cloudflare R2 | — | Solo devs, small teams, free tier (10GB) |
| 📦 **S3** | `s3` | AWS S3 + CloudFront CDN | — | Production, existing AWS infra |
| 🛡️ **Dual** | `dual` | AWS S3 (primary) | R2 (async sync) | Enterprise, disaster recovery |

**Why three modes?** Different deployment stages have different needs. A solo developer doesn't need AWS billing complexity — R2's free tier is enough. A startup at scale benefits from S3 + CloudFront's CDN performance. An enterprise handling sensitive data needs geo-redundant backup.

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Client (Browser / Mobile)                                  │
│                                                             │
│  1. Request presigned PUT URL  ──►  GET /generatePresignedUrl│
│  2. Upload file directly to S3/R2  ──►  PUT (presigned URL) │
│  3. Confirm upload  ──►  Mutation confirmUpload(key)        │
└──────────────────────────┬──────────────────────────────────┘
                           │
                  ┌────────┴────────┐
                  │   FileService   │
                  │  (NestJS)       │
                  └────────┬────────┘
                           │
          ┌────────────────┼────────────────┐
          │ r2 mode        │ s3 mode        │ dual mode
          ▼                 ▼                 ▼
   ┌────────────┐   ┌──────────────┐   ┌──────────────┐
   │ Cloudflare │   │   AWS S3    │   │  AWS S3 ──► R2 │
   │    R2      │   │ + CloudFront│   │ (primary) (backup)│
   └────────────┘   └──────────────┘   └──────────────┘
```

### Public vs. Private Buckets

Files are separated into **public** and **private** buckets based on their module:

| Module | Bucket | Access |
|--------|--------|--------|
| `avatar`, `message`, `group`, `post`, `common` | **Public** | Permanent CDN URL — no auth required |
| `ticket`, `kyc`, `contract` | **Private** | 5-minute signed GET URL — user must own the key |

**Why separate buckets?** Public files (avatars, images) benefit from CDN caching. Private files (KYC docs, contracts) must not be publicly enumerable. Two buckets means we can set different bucket policies — public bucket allows `s3:GetObject` for all, private bucket denies by default and only grants access via presigned URLs.

### How It Works (Code Flow)

The implementation is in [`file.service.ts`](apps/backend/src/modules/file/file.service.ts) and [`file.resolver.ts`](apps/backend/src/modules/file/file.resolver.ts):

1. **`generatePresignedUrl(userId, fileName, mimeType, module)`** — Returns a 10-minute presigned PUT URL. The client uploads directly to storage without exposing credentials.
2. **`confirmUpload(key, module, userId)`** — Calls `HeadObject` to verify the upload succeeded. Returns file metadata (size, mime type, public URL).
3. **`getDownloadUrl(key, module, userId)`** — Public files return a permanent CDN URL. Private files return a 5-minute signed GET URL. Ownership is enforced for private modules.
4. **Dual-write** (dual mode only) — After writing to S3, the service non-blocking syncs to R2 as a backup. Failures log a warning but don't block the response.

```typescript
// Storage mode determines which client to use
private getActiveClient(): S3Client {
  if (this.storageMode === 'r2') return this.r2Client;
  return this.s3Client;
}

// Public/private bucket selection
private getBucketConfig(module: string) {
  const privateModules = ['ticket', 'kyc', 'contract'];
  const isPrivate = privateModules.includes(module);
  if (this.storageMode === 'r2') {
    return { bucket: isPrivate ? this.r2PrivateBucket : this.r2PublicBucket, isPrivate };
  }
  return { bucket: isPrivate ? this.s3PrivateBucket : this.s3PublicBucket, isPrivate };
}

// Dual mode: sync to R2 as backup (non-blocking)
if (this.storageMode === 'dual') {
  try {
    await this.r2Client.send(new PutObjectCommand({ ... }));
  } catch (r2Error) {
    this.logger.warn(`Dual: Failed to sync to R2 — ${String(r2Error)}`);
  }
}
```

### Configuration via `make setup`

The setup wizard includes a storage mode selector. Depending on the mode selected, the corresponding fields (R2 or S3) are shown dynamically.

### Setting Up Cloudflare R2 (Free Tier)

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/) → R2
2. Create two buckets: `samahub-images` (public) and `samahub-private` (private)
3. Go to R2 → Overview → Account ID — copy your **Account ID**
4. Go to R2 → Manage R2 API Tokens → Create API Token — generate **Access Key ID** + **Secret Access Key**
5. (Optional) For custom domain: R2 → Bucket → Settings → Public URL → Connect Domain

```bash
CF_R2_ACCOUNT_ID=your-account-id
CF_R2_ACCESS_KEY_ID=your-access-key-id
CF_R2_SECRET_ACCESS_KEY=your-secret-access-key
```

> **No egress fees** — unlike AWS S3, Cloudflare R2 charges $0 for data transfer out. This is the biggest cost saving for projects with frequent file downloads.

### Setting Up AWS S3 + CloudFront

1. Create two S3 buckets: `samahub-images-prod` (public) and `samahub-private-prod` (private)
2. Create an IAM user with `AmazonS3FullAccess` policy — generate **Access Key ID** + **Secret Access Key**
3. Create a CloudFront distribution for the public bucket with Origin access control (OAC)
4. Copy the CloudFront distribution domain name (e.g., `d123.cloudfront.net`)

```bash
S3_REGION=ap-southeast-1
S3_ACCESS_KEY_ID=your-aws-access-key
S3_SECRET_ACCESS_KEY=your-aws-secret-key
S3_PUBLIC_DOMAIN=https://d123.cloudfront.net
```

> **CloudFront CDN caching**: Public files are cached at edge locations worldwide (300+ PoPs). Cache TTL is controlled via CloudFront behavior settings.

### GraphQL API

```graphql
# Get a presigned URL for uploading
query GeneratePresignedUrl($module: String!, $fileName: String!, $mimeType: String!) {
  generatePresignedUrl(module: $module, fileName: $fileName, mimeType: $mimeType) {
    url        # Presigned PUT URL (10 min expiry)
    key        # Storage key: uploads/{module}/{userId}/{uuid}_{file}
    cdnUrl     # Permanent CDN URL (null for private modules)
    isPrivate  # Whether this module uses a private bucket
  }
}

# Confirm upload succeeded
mutation ConfirmUpload($key: String!, $module: String!) {
  confirmUpload(key: $key, module: $module) {
    key, mimeType, size, publicUrl, module
  }
}

# Get download URL
query GetDownloadUrl($key: String!, $module: String!) {
  getDownloadUrl(key: $key, module: $module)
}
```

### Key Design Decisions

| Decision | Why |
|----------|-----|
| **Presigned URLs** (not proxy upload) | Client uploads directly — server never handles file bytes, avoiding memory pressure and timeouts |
| **Dual S3Client** (not a single client switching endpoint) | R2 uses `region: 'auto'` + Cloudflare endpoint; S3 uses different config. Different configs need different clients |
| **Non-blocking dual-write** | If R2 is down, the primary S3 write still succeeds. The sync failure is logged for alerting |
| **Key ownership assertion** | `assertOwnedKey()` verifies `uploads/{module}/{userId}/` prefix — prevents user A reading user B's private files |
| **Backward-compatible env vars** | Old `S3_BUCKET` and `S3_PUBLIC_BUCKET` still work as aliases |

### Interview Notes

**"Why presigned URLs instead of uploading through the server?"**
Uploading through the server would: (a) consume server memory for every file, (b) double bandwidth costs (client → server → S3), (c) tie upload throughput to server capacity. Presigned URLs let clients upload directly to S3/R2 — the server only generates a token.

**"How do you handle file security?"**
- Private module files require key ownership (`assertOwnedKey()`)
- Presigned URLs expire after 10 minutes (PUT) or 5 minutes (GET)
- Bucket policies deny public listing — files are only accessible via known keys or signed URLs

**"How would you migrate from R2 to S3 with zero downtime?"**
Set `STORAGE_MODE=dual` — writes go to S3 (primary) + R2 (backup). Run a batch migration to copy existing files. Switch `STORAGE_MODE` to `s3` or `r2`. Verify all files are accessible. Remove old storage credentials.

---

---

## Nginx Proxy

SamaHub uses a **dual-layer Nginx architecture** — a shared global Nginx (in the JoyMini monorepo) for production, and a standalone backup Nginx (in this repo) for independent deployments.

### Architecture: Two Layers

```
Internet (Cloudflare Flexible SSL)
        │
        ▼  (port 80 → 301 redirect to 443)
┌──────────────────────────────────────────┐
│  Layer 1: JoyMini Shared Nginx           │  ← /opt/joymini/nginx/conf.d/60-samahub.conf
│  (runs in Docker on VPS)                 │
│                                          │
│  server_name: api.samahub.com            │
│               samahub.com                │
│  proxy_pass: ↑ host.docker.internal:4000 │
└──────────────────┬───────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────┐
│  Layer 2: SamaHub Backend (NestJS)       │
│  http://localhost:4000 (exposed to host)  │
│  http://sama-backend:4000 (Docker net)   │
└──────────────────────────────────────────┘
```

**Layer 1 — Shared Nginx** (active by default)
- Config lives in the JoyMini monorepo: [`nginx/conf.d/60-samahub.conf`](nginx/conf.d/60-samahub.conf)
- Uses `host.docker.internal:4000` to reach SamaHub's backend across compose stacks
- Inherits JoyMini's global configs: rate limiting zones, gzip, DNS resolver, bot blocking (444), security headers (HSTS, XSS, CSP), WebSocket proxy (3600s timeout), CORS headers
- Listens on port 443 (SSL) + port 80 (HTTP→HTTPS redirect)
- **Why shared?** Single VPS, single Nginx serving all projects (JoyMini API, blog, HyperPush, SamaHub) through different server blocks → no port conflicts, unified SSL management

**Layer 2 — Standalone Nginx** (backup, not auto-started)
- Config lives in this repo: [`nginx/nginx.conf`](nginx/nginx.conf)
- Uses internal Docker DNS (`sama-backend:4000`) for proxy_pass — no host.docker.internal dependency
- Fully self-contained: includes `events {}` and `http {}` blocks, rate limiting, bot blocking, security headers, WebSocket support
- Activated via `make nginx-up` (enables the commented-out `sama-nginx` service in `docker-compose.yml`)
- **Why standalone?** For deployments that don't have the JoyMini monorepo. The standalone Nginx provides identical functionality without external dependencies.

### Port Allocation

| Project | Service | Port (Host) | Notes |
|---------|---------|-------------|-------|
| JoyMini API | Backend (NestJS) | 3000 | Internal only |
| JoyMini Blog | Frontend (Next.js) | 3001 | Via shared Nginx |
| HyperPush | Admin (Next.js) | 3002 / 3003 | Via shared Nginx |
| **SamaHub** | **Backend (NestJS)** | **4000** | **Exposed for shared Nginx proxy** |
| **SamaHub** | **AI Service** | **— (internal only)** | `expose: [5000]`, not mapped to host |
| JoyMini Monitor | Grafana | 3000 mapped | Via shared Nginx |

> No port conflicts with JoyMini projects. SamaHub uses 4000 (backend) which is unique across all stacks.

### Why Nginx Instead of Direct Access?

Without Nginx, SamaHub would be accessible only via `http://your-vps-ip:4000` (non-standard port, no SSL). Nginx provides:

| Need | Nginx Solution |
|------|---------------|
| **Standard ports** | 80 (HTTP) + 443 (HTTPS) — no `:4000` in URLs |
| **SSL termination** | Self-signed certs at host (Cloudflare Flexible SSL on edge) |
| **Bot blocking** | 444 for `.env`, `.git`, `wp-login.php`, common exploit paths |
| **Security headers** | HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, CSP |
| **Rate limiting** | 50 requests/second per IP (shared zone across all server blocks) |
| **WebSocket** | Longer timeout (3600s) with HTTP/1.1 upgrade for Socket.IO |
| **CORS** | Fine-grained Access-Control-Allow-Origin for cross-stack requests |
| **Single entry point** | Multiple projects on one VPS, differentiated by `server_name` |

### Activation Guide

**Default (production via JoyMini shared Nginx):**
```bash
# No action needed. Port 4000 is exposed on host.
# JoyMini Nginx handles api.samahub.com:443 → host.docker.internal:4000
make up
```

**Standalone (no JoyMini dependency):**
```bash
# 1. Start SamaHub services
make up

# 2. Start standalone Nginx
make nginx-up

# 3. Verify
curl http://localhost/health

# 4. View logs
make nginx-logs

# 5. Stop when done
make nginx-down
```

**DNS Configuration:**
Point `api.samahub.com` and `samahub.com` A-records to your VPS IP. Cloudflare handles SSL termination (Flexible mode) — Nginx only needs self-signed certs at the host level.

---

## CI/CD Pipeline

> This section explains not just *what* the CI/CD does, but *why* each decision was made — useful for both beginners learning CI/CD and interviewers evaluating architectural thinking.

### Overview: Two Workflows, One Goal

Rather than a single monolithic pipeline, we split CI and CD into **two workflows** for separation of concerns:

| Workflow | File | When | What |
|----------|------|------|------|
| **CI** | [`ci.yml`](.github/workflows/ci.yml) | Every push/PR to `main` | Quality gates (type check, lint, build) |
| **Deploy** | [`deploy.yml`](.github/workflows/deploy.yml) | Push to `main` + path filter | Build Docker → Push to GHCR → SSH Deploy |

**Why split them?** 
1. **Speed**: CI runs on every PR (often 10+ times/day). Deploy runs only when production code changes. Combining them would waste runner minutes on documentation-only PRs.
2. **Security**: Deploy requires `environment: production` protection rules. CI doesn't need production access.
3. **Clarity**: A failed CI check is "code quality issue." A failed deploy is "production incident." Different signals, different teams.

---

### CI Workflow: Quality Gates

```yaml
# Trigger: push/PR to main
# Job: check (runs on ubuntu-latest)
# Concurrency: cancel-in-progress (save money on redundant runs)

Steps:
  1. Checkout      → actions/checkout@v4
  2. Setup Node 20 → actions/setup-node@v4 (with npm cache)
  3. Install deps  → npm ci (exact lockfile — no surprises)
  4. Prisma gen    → npx prisma generate (required for TS types)
  5. Build shared  → npm run build -w packages/shared
  6. Type check    → npm run check-types (tsc --noEmit, 3 projects)
  7. ESLint        → npm run lint
  8. Build backend → npm run backend:build
  9. Build AI      → npm run ai:build
```

**Why these steps? What do they catch?**

| Check | Catches |
|-------|---------|
| `npm ci` (not `npm install`) | **Lockfile drift** — if `package-lock.json` is out of sync with `package.json`, `npm ci` fails immediately. This prevents "works on my machine" bugs. |
| `npx prisma generate` | **Schema/types mismatch** — if the Prisma schema changed but generated types weren't committed, this step regenerates them and the subsequent type check validates all queries. |
| `tsc --noEmit` | **Type errors** — the most valuable gate. Catches: undefined property access, wrong argument types, missing imports, incorrect generic usage. Runs across all 3 workspaces. |
| `ESLint` | **Code quality/style** — catches unused variables, prohibited patterns, import ordering issues. |
| `npm run build` | **Compilation errors** — even if TypeScript passes, bundling/transpilation can fail. This is the final "does it actually compile?" check. |

**Concurrency strategy**: `cancel-in-progress: true` — if you push a fix while CI is still running on the previous commit, the old run is cancelled automatically. On GitHub Actions billing ($0.008/min), this saves real money at scale.

---

### Deploy Workflow: Build → Push → Deploy → Verify

```mermaid
flowchart LR
    A[Push to main] --> B{Quality Gate}
    B -->|Fail| C[❌ Stop - fix code]
    B -->|Pass| D[🐳 Build Docker]
    D --> E[📤 Push to GHCR]
    E --> F[🔑 SSH Deploy to VPS]
    F --> G[🩺 Health Check]
    G -->|Pass| H[✅ Done]
    G -->|Fail| I[⏪ Auto Rollback]
    I --> J[🔔 Alert]
```

The deploy workflow has **3 sequential jobs** — each job can only start if the previous one succeeded:

```
quality → build → deploy
```

This is a **pipeline** (not parallel) by design. You wouldn't deploy code that failed quality checks.

#### Job 1: Quality (reuses CI checks)

Identical to the CI workflow. Why duplicate? Because the deploy's quality check runs on the **exact commit being deployed** — if CI passed on commit A but deploy is running on commit B (from a merge), we re-verify.

#### Job 2: Build — Multi-stage Docker + GHCR Push

**Two images are built** (backend + AI), each with its own Dockerfile:

```
ghcr.io/<owner>/samahub-backend:latest
ghcr.io/<owner>/samahub-backend:sha-<commit>   # immutable tag
ghcr.io/<owner>/samahub-ai:latest
ghcr.io/<owner>/samahub-ai:sha-<commit>        # immutable tag
```

**Why two tags per image?**
- `latest` — convenient for the deploy script to reference
- `sha-<commit>` — immutable pointer for rollback. If `latest` gets overwritten, the SHA tag still points to the exact version.

**Why GHCR over Docker Hub?**
- **Free for public repos** — same as Docker Hub, but integrated with GitHub's permission model
- **No rate limits** — Docker Hub has anonymous pull limits (100 pulls/6h). GHCR uses `GITHUB_TOKEN` with no such limits
- **Same credential** — `secrets.GITHUB_TOKEN` auto-generated per workflow run, no manual token setup needed for push

**Docker layer caching**: Uses `type=gha` (GitHub Actions cache) for BuildKit layer caching. This means the second build of a Dockerfile (after changing a line of source code) reuses cached layers from the first build, cutting build time from ~5min to ~30s.

#### Job 3: Deploy — SSH with Safety Nets

The deploy script runs on the VPS via `appleboy/ssh-action@v1.2.0`. Key design decisions:

**Preflight validation** (before any changes):
```bash
# Probe SSH port from the GitHub runner before attempting deploy
for i in 1 2 3; do
  if nc -zvw5 "$SSH_HOST" "$SSH_PORT"; then
    OK=1; break
  fi
done
```
Why? SSH failures during deploy leave the system in an inconsistent state. We validate connectivity first.

**Retry with backoff** for network-sensitive operations:
```bash
retry() {
  local max="$1" delay="$2" n=1
  shift 2
  while true; do
    if "$@"; then return 0; fi
    [ "$n" -ge "$max" ] && return 1
    n=$((n + 1)); sleep "$delay"
  done
}
```
Applied to: `docker login`, `docker pull`, `curl` checks. Network blips shouldn't cause deployment failures.

**Migration strategy**: Runs Prisma migrations in a **temporary container** (not the running backend). This means:
- If migration fails, the old backend is still running — zero downtime
- The temporary container uses the same network as PostgreSQL for direct connection
- After migration succeeds, the backend is restarted with the new image

**Health check + auto-rollback**:
```bash
for i in $(seq 1 30); do  # max 90 seconds polling every 3s
  if docker exec samahub-backend wget -qO- http://localhost:4000/health; then
    HEALTHY=true; break
  fi
  sleep 3
done

if [ "$HEALTHY" = false ]; then
  echo "❌ Rolling back..."
  # Restore PREV_IMAGE_SHA saved before restart
  docker compose up -d --no-build --force-recreate sama-backend
  exit 1
fi
```
**Why save the previous image SHA before restart?** If `latest` was just overwritten by the deploy, and the new image is broken, we can't simply re-pull `latest`. We need the exact SHA of the previous working image.

**Why 90 seconds?** Most startup failures (port conflicts, DB connection errors, missing env vars) surface within 30s. 90s accounts for cold starts (Prisma migration on first run, TypeScript decorator registration, module initialization).

---

### Prerequisites: Setting Up Deployment

#### Step 1: One-time VPS bootstrap

```bash
ssh root@your-vps-ip 'bash -s' < deploy/init-vps.sh
```

This script:
1. Creates `/opt/samahub` directory structure
2. Installs Docker if missing (via `get.docker.com`)
3. Installs Docker Compose plugin (as a CLI plugin, not standalone binary)
4. Generates a `.env.prod` template for you to fill in

#### Step 2: Configure GitHub Secrets

Every repository needs 5 Secrets for the deploy workflow. These are stored encrypted at rest by GitHub (AES-256) and injected as environment variables only during workflow execution.

| Secret | Why it's needed | Where to get it |
|--------|----------------|-----------------|
| `SSH_HOST` | Target VPS IP for SSH connection | Your VPS provider dashboard |
| `SSH_USERNAME` | SSH login user (usually `root`) | Your VPS setup |
| `SSH_PRIVATE_KEY` | Key-based SSH auth (no passwords) | `cat ~/.ssh/id_ed25519` |
| `SSH_PORT` | SSH port (default `22`, but security best practice is a non-standard port) | Your SSH config |
| `VPS_GHCR_PAT` | VPS needs a PAT to pull images from GHCR (since `GITHUB_TOKEN` only works in Actions runners) | GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens |

> **Security note**: The `SSH_PRIVATE_KEY` must be the *private key* file content (starting with `-----BEGIN OPENSSH PRIVATE KEY-----`). This is the file you **never share** — keep it out of your repo, out of screenshots, out of logs. Use `ssh-keygen -t ed25519` to generate a dedicated deploy key for CI/CD.

#### Step 3: Edit production secrets on VPS

```bash
ssh root@your-vps-ip 'vi /opt/samahub/deploy/.env.prod'
```

Fill in `OPENAI_API_KEY` and other production values. The `.env.prod` file is **never committed to git** — it lives only on the VPS.

---

### What Happens on Each `git push origin main`

```
You push → CI runs (3-5 min)
           ├─ ✓ TypeScript check
           ├─ ✓ ESLint
           └─ ✓ Build passes

If CI passes → Deploy triggers (6-10 min total)
                ├─ ✓ Quality re-checked
                ├─ ✓ Docker images built + pushed to GHCR
                ├─ ✓ docker-compose.yml synced to VPS
                ├─ ✓ GHCR login + images pulled
                ├─ ✓ PostgreSQL + Redis verified running
                ├─ ✓ Prisma migration run
                ├─ ✓ Backend restarted with new image
                ├─ ✓ Health check (90s max)
                ├─ ✓ AI service restarted
                ├─ ✓ AI health check (60s max)
                ├─ ✓ Old images pruned
                └─ ✓ External verification from runner

If health check fails → Automatic rollback to previous version
                         └─ Alert sent
```

---

## Why This Architecture?

This section answers common interview questions about the architectural decisions.

### Why Docker Compose instead of Kubernetes?

**Short answer**: K8s is overkill for a 4-service application on a single VPS.

**Long answer**: Docker Compose gives us:
- **Declarative config** — `docker-compose.yml` defines the entire stack in ~100 lines
- **Dependency management** — `depends_on: condition: service_healthy` ensures services start in order
- **DNS resolution** — containers find each other by service name (`postgres:5432`, `redis:6379`)
- **Resource limits** — `deploy.resources` can cap memory/CPU per container

Kubernetes adds value at 10+ microservices with autoscaling, but adds operational complexity (etcd, CNI, ingress controllers, cert managers). The upgrade path is clear: Docker Compose → Docker Swarm → K8s.

### Why 2 Docker images instead of 1 monolith?

**Backend** (NestJS, 4000) and **AI** (Fastify/Express, 5000) have different:
- **Scaling needs** — AI service is CPU-bound (LLM inference), backend is I/O-bound (DB queries, WebSocket connections)
- **Dependency profiles** — AI needs openai/anthropic SDKs, backend needs Prisma/GraphQL
- **Failure isolation** — if the AI service OOMs on a large prompt, the chat API keeps running

### Why `make setup` (browser GUI) instead of CLI prompts?

The browser GUI provides:
- **Input validation** — real-time feedback on API key format, URL validity
- **Visual feedback** — toggle switches for optional services, auto-generated values highlighted
- **Zero terminal interaction** — non-technical users can configure without touching the command line

The underlying `scripts/setup.js` is a zero-dependency Node.js HTTP server (~20KB). No React, no Express, no npm install needed.

### Why `entrypoint.sh` for migrations?

Prisma migrations run **inside the container entrypoint** rather than as a separate CI/CD step. This means:
- **Idempotent startup** — every container starts by waiting for DB (`pg_isready`), then running pending migrations
- **No external migration runner needed** — the container is self-bootstrapping
- **Safe on first run** — empty database with zero migrations → `prisma migrate deploy` is a no-op

The trade-off: slightly slower container startup (10-15s for migration check). The benefit: simplified deployment pipeline.

---

## Interview Notes

If you're using this project in a job interview or portfolio, here are talking points:

### CI/CD Questions

**"How would you improve the CI/CD pipeline?"**
- Add **matrix testing** (Node 18, 20, 22) to catch version-specific issues
- Add **integration tests** (Docker Compose test containers) for real DB/Redis interaction
- Add **dependency scanning** (`npm audit`, Snyk, or Dependabot) for supply chain security
- Add **deployment previews** for PR environments (spin up a temporary VPS for each PR)

**"How do you handle secrets rotation?"**
- JWT secrets can be rotated by updating `.env.prod` and restarting the backend (existing tokens remain valid until expiry)
- Database passwords require a multi-step process: create new user, grant permissions, update connection string, drop old user
- CI/CD secrets are managed through GitHub's encrypted Secrets API (can be rotated from GitHub UI or CLI)

**"How would you scale this beyond single-server?"**
- Phase 1: Managed PostgreSQL (AWS RDS) + Redis (ElastiCache) — remove state from the Docker host
- Phase 2: Load balancer (ALB/Nginx) with multiple backend instances behind it
- Phase 3: Kubernetes (EKS/K8s) with Horizontal Pod Autoscaler, ClusterIP services, and Ingress

### Architecture Questions

**"Why NestJS over Express/Fastify?"**
- **Modularity** — NestJS modules mirror DDD bounded contexts (IdentityModule, ChatModule, etc.)
- **Decorators** — `@Resolver()`, `@Mutation()`, `@Subscription()` make GraphQL code declarative
- **Guards/Interceptors** — cross-cutting concerns (auth, logging, rate-limiting) are separated from business logic
- **DI container** — built-in dependency injection makes testing easier (mock providers in test modules)

**"Why both GraphQL and REST?"**
- **GraphQL** for complex client queries (e.g., "fetch user profile with their last 10 messages and friend list")
- **REST** for simple operations and file uploads (S3 presigned URLs, health checks)
- **WebSocket** (Socket.IO) for real-time events (new messages, typing indicators, call notifications)

---

## Upgrade Path

This project follows an **infrastructure-first upgrade path** — application code doesn't need to change:

```
Docker Compose (single VPS)
    │
    ├─ Phase 1: Managed services
    │   ├─ PostgreSQL → AWS RDS
    │   └─ Redis → AWS ElastiCache
    │   (Change DATABASE_URL + REDIS_URL in .env.prod)
    │
    ├─ Phase 2: High availability
    │   ├─ Add Nginx reverse proxy (SSL termination, rate limiting)
    │   ├─ Multiple backend instances behind load balancer
    │   └─ Read replicas for PostgreSQL
    │
    └─ Phase 3: Kubernetes
        ├─ Deployments with Horizontal Pod Autoscaler
        ├─ ConfigMaps + Secrets for configuration
        └─ Service Mesh (Istio/Linkerd) for observability
```

**Why no application changes needed?** Because:
- `DATABASE_URL` is an environment variable — switching from Docker PostgreSQL to RDS is a config change
- `REDIS_URL` is an environment variable — same reason
- `AI_SERVICE_URL` is an environment variable — the AI service can be deployed independently
- Health checks (`/health`) are HTTP endpoints — load balancers and orchestrators all understand HTTP health checks

---

## Development

```bash
# Local development (requires local PostgreSQL + Redis)
npm install
npm run dev

# Or use Docker for infrastructure only
docker compose up -d postgres redis
npm run dev

# Or full Docker environment
make up
make logs
```

---

## License

MIT
# SamaHub

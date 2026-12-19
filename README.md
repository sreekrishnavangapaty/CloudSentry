# CloudSentry — Cloud Configuration Risk Review & Remediation Tracker

CloudSentry is a full-stack **MERN** web application (MongoDB, Express.js, React.js, Node.js) that analyzes cloud-resource configuration JSON snapshots using a transparent, deterministic rule engine, explains why flagged settings may be risky, and tracks remediation status in MongoDB.

> **Important Scope Notice:** CloudSentry is a demonstration application built for offline configuration review using sample or uploaded JSON files (`schemaVersion: "1.0"`). It does **not** connect to, scan, or modify real cloud accounts or live infrastructure.

---

## Table of Contents

1. [Problem Statement & Overview](#problem-statement--overview)
2. [Features & Scope](#features--scope)
3. [Technology Stack](#technology-stack)
4. [Architecture & Folder Structure](#architecture--folder-structure)
5. [Prerequisites](#prerequisites)
6. [Installation & Setup](#installation--setup)
7. [MongoDB Setup](#mongodb-setup)
8. [Running the Application](#running-the-application)
9. [Running Tests](#running-tests)
10. [Sample Configuration Format](#sample-configuration-format)
11. [REST API Documentation](#rest-api-documentation)
12. [Known Limitations](#known-limitations)
13. [Demonstration Flow](#demonstration-flow)
14. [Screenshots](#screenshots)
15. [Development Workflow & Code0 / CodeZero Note](#development-workflow--code0--codezero-note)

---

## Problem Statement & Overview

Cloud misconfigurations (publicly exposed storage buckets, open SSH/database firewall ports, wildcard IAM permissions, disabled encryption, and unconfigured backups) are common causes of avoidable security exposure. Developers and students reviewing sample infrastructure configs often need a clear, repeatable way to:

- Validate configuration input before analysis.
- Inspect *which* exact setting triggered a rule and *why* it matters in plain English.
- Track remediation progress (`Open` → `In Progress` → `Resolved`) with notes and history persisted in a database.

CloudSentry provides a focused, beginner-readable implementation of this workflow.

## Features & Scope

- **Overview Dashboard:** Live MongoDB-computed KPIs (reviewed resources, total findings, severity breakdown, open vs. resolved progress, recent reviews, most triggered rules).
- **Guided Configuration Review:** Choose from 3 built-in demonstration snapshots, upload a `.json` file (up to 1 MB), or paste JSON. Includes dry-run **Validate Input** before persisting.
- **Transparent Deterministic Rule Engine:** 11 documented rules covering `storage_bucket`, `security_group`, `iam_policy`, and `database` resources (see [RULE_SCHEMA.md](./RULE_SCHEMA.md)).
- **Findings Management:** Server-side search, severity filter, status filter, rule/review scoping, sorting, and pagination.
- **Finding Details & Remediation Tracking:** Evidence JSON excerpt, trigger condition, plain-English explanation, remediation steps, assumptions/limits, status updater (`open`, `in_progress`, `resolved`) with notes, and chronological status history.
- **Configuration History:** Searchable/sortable history of saved reviews, full snapshot inspection, and safe deletion with confirmation modal (cascades to findings).
- **Rule Catalog:** In-app viewer showing every active rule's trigger condition, remediation, and assumptions.
- **Input Safety:** Rejects non-JSON uploads, payloads > 1 MB, malformed JSON, unsupported resource types, prototype-pollution keys, and credential-like field names (`aws_secret_access_key`, `password`, `privateKey`, etc.).

## Technology Stack

- **Frontend:** React 18 (JavaScript), Vite 6, plain CSS design system (no heavy UI or state frameworks).
- **Backend:** Node.js (ES modules), Express 4, Multer (in-memory `.json` upload guard), CORS, dotenv.
- **Database:** MongoDB with Mongoose 8.
- **Testing:** Node.js built-in test runner (`node --test`) and `node:assert/strict`.
- **No paid services required** for local development or demonstration.

## Architecture & Folder Structure

```text
Browser (React 18 + Vite, :5173)
   │  HTTP/JSON via Vite /api proxy
   ▼
Express API (Node.js ESM, :5000)
   ├── Middleware: CORS allowlist, security headers, 1 MB JSON limit, Multer .json guard, requireDb
   ├── Routes & Controllers: health, overview, samples, rules, reviews, findings
   ├── Engine: schemaValidator.js -> analyzer.js -> rules.js (11 deterministic rules)
   └── Mongoose Models: Review & Finding
          │
          ▼
     MongoDB (reviews, findings collections)
```

```text
CloudSentry/
├── client/                          # React + Vite frontend
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js               # Proxies /api -> http://localhost:5000 in dev
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                  # Hash router + top-level API health check
│       ├── api/client.js            # Dedicated HTTP/JSON fetch wrapper
│       ├── utils/formatters.js      # Label/date formatting helpers
│       ├── styles/                  # Plain CSS tokens, base, layout, components
│       ├── components/              # Layout, badges, bar breakdown, modal, alerts, icons
│       └── pages/                   # Dashboard, Review, Findings, FindingDetail, History, ReviewDetail, Rules
├── server/                          # Express + Mongoose backend
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── index.js                 # Loads env, connects MongoDB, starts HTTP server
│   │   ├── app.js                   # Express app factory (security headers, CORS, JSON limit, routes)
│   │   ├── config/                  # env.js, db.js
│   │   ├── constants/domain.js      # Shared enums, limits, forbidden keys
│   │   ├── engine/                  # schemaValidator.js, rules.js, analyzer.js
│   │   ├── data/samples/            # Built-in demo configs + loader catalog
│   │   ├── models/                  # Review.js, Finding.js Mongoose schemas
│   │   ├── middleware/              # requireDb, validateObjectId, uploadJson, requestLogger, errorHandler
│   │   ├── controllers/             # Health, overview, sample, rule, review, finding controllers
│   │   └── routes/                  # Modular /api/* Express routers
│   └── tests/
│       ├── ruleEngine.test.js       # Unit tests for validator + 11 rules + determinism
│       ├── api.test.js              # Express API + disconnected DB + Mongoose schema validation tests
│       └── persistence.test.js      # Full MongoDB CRUD & restart-persistence tests
├── samples/                         # Standalone sample JSON files for manual upload testing
│   ├── ecommerce-risky-demo.json
│   ├── production-safe-demo.json
│   └── invalid-config-example.json
├── screenshots/                     # Genuine screenshots from live Atlas-backed app
│   ├── 01-dashboard.png
│   ├── 02-new-review.png
│   ├── 03-invalid-upload-error.png
│   ├── 04-findings.png
│   ├── 05-finding-detail-remediation.png
│   ├── 06-review-history.png
│   ├── 07-rule-catalog.png
│   └── 08-mobile-dashboard.png
├── .env.example
├── .gitignore
├── package.json                     # Convenience workspace scripts
├── RULE_SCHEMA.md                   # Exact schema v1.0 & rule catalog documentation
├── PROJECT_GUIDE.md                 # Beginner-friendly walkthrough & interview prep
├── evidence/                        # Genuine CodeZero VS Code activity evidence (5/5, 23 unique PNGs)
│   ├── codezero-activity-1-architecture*.png                  # 4 PNGs: architecture summary
│   ├── codezero-activity-2-security-review*.png               # 5 PNGs: backend security review
│   ├── codezero-activity-3-test-coverage-review*.png          # 8 PNGs: test coverage & reliability review
│   ├── codezero-activity-4-cross-file-trace*.png              # 2 PNGs: end-to-end request trace
│   └── codezero-activity-5-factcheck-db-resolved*.png         # 4 PNGs: DB-fallback & resolved fact-check
└── CODE0_CHECKLIST.md               # Verified Code0 / CodeZero VS Code checklist & findings log
```

## Prerequisites

- **Node.js** `>= 20.0.0` (tested on Node `v24.20.0`)
- **npm** `>= 10`
- **MongoDB** (local Community Server **or** a MongoDB Atlas free-tier cluster)
- **Git** (optional, for version control)

## Installation & Setup

1. Install backend and frontend dependencies:

   ```bash
   npm run install:all
   ```

   *(Or install separately inside `server/` and `client/` with `npm install`.)*

2. Create the backend environment file from the example:

   **Windows (PowerShell):**
   ```powershell
   Copy-Item server\.env.example server\.env
   ```

   **macOS / Linux:**
   ```bash
   cp server/.env.example server/.env
   ```

3. Edit `server/.env` and set your MongoDB connection string:

   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb://127.0.0.1:27017/cloudsentry
   CLIENT_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
   ```

   Never commit `server/.env` or real credentials to Git.

## MongoDB Setup

CloudSentry **does not silently fall back** to an in-memory array when MongoDB is unavailable. If MongoDB is disconnected, database-backed endpoints respond with HTTP `503` (`DATABASE_UNAVAILABLE`) and the UI displays an honest error state and status indicator.

### Option A: Local MongoDB Community Server (Recommended for offline demos)

1. Install **MongoDB Community Server** from https://www.mongodb.com/try/download/community.
2. Start the MongoDB service (on Windows, ensure the `MongoDB` service is running in `services.msc`, or run `mongod --dbpath <path>`).
3. Use `MONGODB_URI=mongodb://127.0.0.1:27017/cloudsentry` in `server/.env`.

### Option B: MongoDB Atlas Free Tier (Safest practical option if local install is skipped)

1. Create a free M0 cluster on https://www.mongodb.com/atlas.
2. Under **Database Access**, create a **dedicated least-privilege user** (not an org admin) with `readWrite` access restricted to `cloudsentry` (and `cloudsentry_test` if running persistence tests).
3. Under **Network Access**, allowlist **only your current IP address** (if your ISP rotates outbound IPv4 addresses across a CGNAT pool and TLS fails with `SSL alert number 80`, add the narrowest covering CIDR block instead of `0.0.0.0/0`).
4. Copy the Node.js connection string into `server/.env` (URL-encode special characters in the password, or use letters and numbers only):
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/cloudsentry?retryWrites=true&w=majority
   ```
   *(Never commit, screenshot, or paste this filled `.env` file into Git or chat.)*

## Running the Application

Start backend and frontend in two separate terminals from the project root:

**Terminal 1 — Backend API (`http://localhost:5000`):**
```bash
npm run dev:server
```
*(Or `npm start` for non-watch mode.)*

**Terminal 2 — React Frontend (`http://localhost:5173`):**
```bash
npm run dev:client
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests directly to `http://localhost:5000`.

To build the frontend for production:
```bash
npm run build
```

## Running Tests

Run all backend tests:
```bash
npm test
```

Run individual suites inside `server/`:
```bash
cd server
npm run test:engine       # Validator + 11 rules + determinism
npm run test:api          # Express API, malformed JSON, 503 DB-down guard, Mongoose schema validation
npm run test:persistence  # Live MongoDB CRUD, filter/sort, status update, reconnect & cascade delete
```

To run `persistence.test.js` against a specific database (for example, Atlas):
```powershell
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017/cloudsentry_test"
npm --prefix server run test:persistence
```
> **Safety Guard:** `persistence.test.js` validates the target database name before connecting or cleaning up and **refuses** to run `deleteMany({})` unless the database name is explicitly `cloudsentry_test` (preventing accidental wipes of `cloudsentry` or any ambiguous target).

If no MongoDB instance is reachable on `127.0.0.1:27017` and `TEST_MONGODB_URI` is unset, `persistence.test.js` marks itself **skipped** honestly rather than faking a pass.

### Verified Test & Runtime Results (MongoDB Atlas Free M0)

> Automated persistence tests, restart verification, and interactive UI screenshot captures used the dedicated **`cloudsentry_test`** database (cleaned up afterward). Read-only connectivity and empty-state checks verified **`cloudsentry`** remained untouched (`0` reviews, `0` findings).

| Check | Command / Method | Actual Result |
|---|---|---|
| Atlas connectivity (`cloudsentry`, read-only) | `connectDatabase()` via `server/.env` | **Connected** (`status: connected`, `dbName: cloudsentry`, `0` reviews, `0` findings) |
| Persistence DB safety guard | `TEST_MONGODB_URI` set to `cloudsentry` and empty DB name | **Passed** — refused destructive cleanup (`exit code 1`) on both unsafe targets |
| Persistence integration tests (`cloudsentry_test`) | `node --test tests/persistence.test.js` (with `TEST_MONGODB_URI` → `cloudsentry_test`) | **6 passed, 0 failed, 0 skipped** (`duration_ms 4192.1ms`, rerun in final verification pass) |
| Real backend process restart persistence | Separate Node.js processes (`PID 14480` → `PID 27304`) on `cloudsentry_test` | **Passed** (prior pass) — review, finding status (`in_progress`), note, and `statusHistory` survived restart; test review deleted afterward |
| Rule engine & schema validator unit tests | `node --test tests/ruleEngine.test.js` | **12 passed, 0 failed, 0 skipped** (`duration_ms 201.6ms`, rerun in final verification pass) |
| Express API & disconnected-DB tests | `node --test tests/api.test.js` | **14 passed, 0 failed, 0 skipped** (`duration_ms 1744.3ms`, rerun in final verification pass) |
| Combined backend test suite total | `test:engine` + `test:api` + `test:persistence` (`cloudsentry_test`) | **32 passed, 0 failed, 0 skipped** across 4 suites (`npm test` / `npm --prefix server test` runs `node --test tests/*.test.js`) |
| Missing `MONGODB_URI` guard | `node src/index.js` with empty `MONGODB_URI` | **Passed** (prior pass) — exited with code `1` and clear `.env` setup message |
| Multer 2.x upload guard | Multipart smoke test (`.txt` vs `.json`) | **Passed** (prior pass) — `.txt` rejected (`400 UNSUPPORTED_FILE_TYPE`), `.json` accepted (`200`) |
| Frontend production build | `vite build` (`npm --prefix client run build`) | **Passed** (`vite v6.4.6`, `dist/index.html`, `21.29 kB` CSS, `196.59 kB` JS, `2.54s`, rerun in final verification pass) |
| Live Atlas browser E2E workflows (Chrome) | Real Express + Vite + headless Chrome | **23/23 checks passed, 0 uncaught JS exceptions** (prior pass — empty state on `cloudsentry`; full CRUD, `.json` upload, `400` validation errors, pagination, search, filter, sort, remediation updates, browser reload persistence, delete modal, rule catalog, mobile `390×844` drawer on `cloudsentry_test`) |
| Responsive layout audit (Chrome) | 5 viewports (`1440×900`, `1024×768`, `768×1024`, `390×844`, `320×700`) × 7 screens + 2 `320×700` edge cases | **0 overflow/clipping issues** (prior pass — dropped from `144` before CSS fixes; stress-test labels verified visually) |
| Security & secret hygiene scan | Regex scan across all 109 candidate Git files & ZIP | `0` real credentials, `0` private keys, `0` emails, `0` local user-path leaks; `.env` files ignored by Git & excluded from ZIP |

**Tests / checks not in the automated suite:**
- No automated frontend test suite exists under `client/` (browser E2E and responsive checks were executed via headless Chrome in an earlier verification pass, not rerun in this final pass).
- No automated multipart file-upload test exists in `server/tests/` (`api.test.js` tests raw JSON payloads > 1 MB; `.txt` vs `.json` multipart behavior was smoke-tested separately earlier).
- No automated boundary tests yet for `MAX_RESOURCES` (`200`) / `MAX_NESTED_ITEMS` (`100`), allowed-origin / `OPTIONS` CORS preflight, `PATCH /api/findings/:id/status` while MongoDB is disconnected, or live `index.js` degraded-mode subprocess startup.
- No hosted/deployed live demo URL is provided; CloudSentry runs locally against MongoDB Community Server or MongoDB Atlas, with genuine screenshots below.

## Sample Configuration Format

Minimal valid example (`schemaVersion: "1.0"`):

```json
{
  "schemaVersion": "1.0",
  "environment": "demo-staging",
  "isDemonstrationData": true,
  "resources": [
    {
      "id": "stg-01",
      "name": "demo-invoices-bucket",
      "type": "storage_bucket",
      "region": "ap-south-1",
      "environment": "production",
      "config": {
        "publicAccess": true,
        "encryptionEnabled": false,
        "dataClassification": "confidential"
      }
    }
  ]
}
```

Ready-to-upload files are located in `samples/`:
- `samples/ecommerce-risky-demo.json` — triggers 11 findings across 4 risky resources (while leaving the public static-assets bucket clean).
- `samples/production-safe-demo.json` — triggers 0 findings.
- `samples/invalid-config-example.json` — rejected cleanly with HTTP `400` validation details.

See [RULE_SCHEMA.md](./RULE_SCHEMA.md) for the complete schema and rule table.

## REST API Documentation

All endpoints return JSON using `{ ok: true, data, meta? }` on success and `{ ok: false, error: { code, message, details? } }` on error.

| Method | Endpoint | Description | DB Required |
|---|---|---|---|
| `GET` | `/api/health` | Service health + MongoDB connectivity (`200` connected, `503` degraded) | No |
| `GET` | `/api/overview` | Live computed dashboard stats, severity/status counts, recent reviews, top rules | Yes |
| `GET` | `/api/samples` | List built-in demonstration configurations | No |
| `GET` | `/api/samples/:sampleId` | Fetch full built-in sample JSON | No |
| `GET` | `/api/rules` | List all 11 rule definitions with conditions & assumptions | No |
| `POST` | `/api/reviews/validate` | Dry-run schema validation + estimated finding summary (does not save) | No |
| `POST` | `/api/reviews` | Analyze & save a review (`{ sampleId, title? }` or `{ config, title?, sourceType? }`) | Yes |
| `POST` | `/api/reviews/upload` | Upload multipart `.json` file (`file` field, max 1 MB), analyze & save | Yes |
| `GET` | `/api/reviews` | List saved reviews (`?search=&sort=newest\|oldest\|findings_desc\|resources_desc`) | Yes |
| `GET` | `/api/reviews/:id` | Retrieve single review with sanitized `snapshot` and associated findings | Yes |
| `DELETE` | `/api/reviews/:id` | Delete a review and cascade-delete all linked findings | Yes |
| `GET` | `/api/findings` | Query findings (`?search=&severity=&status=&ruleId=&reviewId=&sort=&page=&limit=`) | Yes |
| `GET` | `/api/findings/:id` | Retrieve single finding with populated source review summary | Yes |
| `PATCH` | `/api/findings/:id/status` | Update status (`open`, `in_progress`, `resolved`) and optional `note` | Yes |

## Known Limitations & Future Improvements

### Known Limitations
- Analyzes only offline sample/uploaded JSON snapshots matching `schemaVersion: "1.0"`.
- Does **not** integrate with AWS/Azure/GCP APIs or modify live cloud infrastructure.
- No user authentication or role-based access control (single-workspace demo scope).
- Updating a finding status records progress in MongoDB only; it does not remediate a cloud resource or re-run IaC.
- No automated cloud compliance scoring (e.g., CIS percentages) is fabricated.
- `persistence.test.js` skips when neither a local MongoDB instance (`127.0.0.1:27017`) nor `TEST_MONGODB_URI` targeting `cloudsentry_test` is configured.
- ISPs that rotate outbound IPv4 addresses via CGNAT may require a narrow CIDR block in MongoDB Atlas Network Access (avoid leaving `0.0.0.0/0` open).

### Future Improvements
- Optional user authentication with JWT/session support for multi-user workspaces.
- CSV/JSON export of filtered findings and remediation history.
- Additional resource types and rule packs (e.g., container registries, load balancers, TLS policies).
- Automated CI workflow running unit tests and `vite build` on pull requests.

## Demonstration Flow

1. Start MongoDB, the Express backend (`npm run dev:server`), and the React frontend (`npm run dev:client`).
2. Confirm the sidebar footer shows **MongoDB connected**.
3. Open **New Review** → choose **E-Commerce Stack (Intentional Risks)** → click **Validate Input** → click **Run Analysis & Save** (11 findings saved).
4. Optionally upload `samples/production-safe-demo.json` (0 findings) and `samples/invalid-config-example.json` (HTTP `400` validation error banner).
5. Open **Findings**, test search (`postgres`), filter by severity (`Critical`), and switch sorting.
6. Click a finding → inspect the JSON evidence, trigger reason, and remediation guidance → change status to **In Progress** or **Resolved** with a note → click **Save Remediation Status**.
7. Restart the backend server and refresh the browser to verify the review history and updated status survive a restart in MongoDB.
8. Open **Review History**, inspect a saved snapshot, and test deleting a review via the confirmation modal.

## Screenshots

Genuine screenshots captured directly from the running CloudSentry application connected to **MongoDB Atlas Free M0** (using the isolated `cloudsentry_test` database with demonstration configurations, cleaned up afterward; no credentials or real infrastructure data appear).

### Overview Dashboard
![CloudSentry Overview Dashboard](./screenshots/01-dashboard.png)

### New Configuration Review (Built-in Samples & JSON Preview)
![CloudSentry New Configuration Review](./screenshots/02-new-review.png)

### Invalid JSON Upload Validation Error
![CloudSentry Invalid Upload Validation Error](./screenshots/03-invalid-upload-error.png)

### Findings List (Search, Filter, Sort & Pagination)
![CloudSentry Findings List](./screenshots/04-findings.png)

### Finding Detail & Remediation Tracking
![CloudSentry Finding Detail and Remediation Tracking](./screenshots/05-finding-detail-remediation.png)

### Configuration Review History
![CloudSentry Configuration Review History](./screenshots/06-review-history.png)

### Rule Catalog
![CloudSentry Rule Catalog](./screenshots/07-rule-catalog.png)

### Responsive Mobile Dashboard (`390×844`)
![CloudSentry Mobile Dashboard](./screenshots/08-mobile-dashboard.png)

## Git & GitHub Repository

- **Public repository:** https://github.com/sreekrishnavangapaty/CloudSentry
- **Default branch:** `main`
- **Tracked files exclude:** `server/.env`, `.env*` (except `.env.example` templates), `node_modules/`, `client/dist/`, logs, private keys, and `*.zip` archives (enforced via `.gitignore`).

To clone and run locally:

```bash
git clone https://github.com/sreekrishnavangapaty/CloudSentry.git
cd CloudSentry
npm run install:all
cp server/.env.example server/.env   # On Windows PowerShell: Copy-Item server\.env.example server\.env
# Edit server/.env to set MONGODB_URI (local MongoDB or Atlas Free M0)
```

## Development Workflow & Code0 / CodeZero Note

Application code, tests, and initial documentation in this repository were generated with **Antigravity**. Antigravity does **not** have direct access to the **Code0 / CodeZero VS Code extension**, and no Antigravity interaction counts as CodeZero usage.

- **Completed manually (`5/5` — 23 unique PNGs verified under `evidence/`):**
  1. Activity 1 (architecture summary) — `CodeZero` (`OpenRouter` · `Auto (free)` · `Code-Zero` agent), 4 PNGs (`evidence/codezero-activity-1-architecture*.png`). Mostly accurate; minor duplicate/omission slips noted in `CODE0_CHECKLIST.md`.
  2. Activity 2 (read-only backend security & input-validation review) — `CodeZero`, 5 PNGs (`evidence/codezero-activity-2-security-review*.png`). Substantially accurate; confirmed documented no-auth demo scope and caught 3 minor overstated/line-ref inaccuracies.
  3. Activity 3 (read-only test coverage & reliability review) — `CodeZero`, 8 PNGs (`evidence/codezero-activity-3-test-coverage-review*.png`). **Scope note:** substituted for the checklist's original suggested `CS-STG-001`/`CS-DB-003` edge-case prompt (not run). Partially accurate; confirmed 3 backend suites / 0 client suites and real upload/boundary/preflight gaps while flagging overstated claims on CORS, stack traces, and skip behavior.
  4. Activity 4 (cross-file trace for `Run Analysis & Save`) — `CodeZero`, 2 PNGs (`evidence/codezero-activity-4-cross-file-trace*.png`). Mostly accurate; traced `handleRunReview` → `requireDb` `503` → `analyzeConfiguration` → `Review.create` → `Finding.insertMany` + compensating `findByIdAndDelete`, with minor line/omission corrections documented.
  5. Activity 5, Option A (fact-check: DB fallback & `resolved` status) — `CodeZero`, 4 PNGs (`evidence/codezero-activity-5-factcheck-db-resolved*.png`). **Fact-check objective satisfied** (no in-memory fallback exists; `resolved` behavior verified). Caught a **major CodeZero error** claiming `startServer()` calls `process.exit(1)` on connection failure (in reality `server/src/index.js:16-30` enters degraded mode and starts Express so `/api/health` and `requireDb` return HTTP `503`; only missing `MONGODB_URI` at `L8-14` exits), plus minor discrepancies listed in **[CODE0_CHECKLIST.md](./CODE0_CHECKLIST.md)**.
- **Still open before final external submission:**
  - Optional: add your own 1-sentence personal reflection per activity in `CODE0_CHECKLIST.md`.
  - Any separate original assignment PDF attachment was not present in the workspace; verification was checked against the assignment email requirements supplied in chat.
  - MongoDB Atlas Network Access review: `103.103.208.0/24` remains active (manual user step if testing a narrower CIDR such as `103.103.208.64/28`).
  - Note on Activity 3 screenshot: `evidence/codezero-activity-3-test-coverage-review.png` shows the truncated local OS directory name from CodeZero's attempted `ls` command (no secrets, tokens, emails, or DB URIs appear).

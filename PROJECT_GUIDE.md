# CloudSentry Project Guide (Beginner-Friendly Walkthrough)

This guide explains how CloudSentry works in plain English so you can read the code confidently, debug problems on your own, and explain your design clearly in an interview.

---

## 1. What CloudSentry Does

CloudSentry reads a JSON file describing sample cloud resources (storage buckets, firewall security groups, IAM policies, and databases). It checks each resource against **11 clear, predefined rules** and saves:

1. A **Review** record (metadata + a snapshot of the resources you submitted).
2. One **Finding** record per rule match (what went wrong, which exact JSON setting triggered it, why it matters, and how to fix it).

You can then search, filter, sort, inspect, and update each finding's status (`open`, `in_progress`, `resolved`) inside MongoDB.

> Remember: Changing a status to `resolved` only updates your tracker in MongoDB. It does **not** change any real cloud account.

---

## 2. How the MERN Stack Works Together

Think of CloudSentry as four cooperating layers:

```text
[ Browser / React ]  --(HTTP JSON)-->  [ Express API / Node.js ]  --(Mongoose)-->  [ MongoDB ]
  (client/src/)                         (server/src/)                               (database)
```

1. **React (`client/`)** draws the UI and handles clicks, forms, filters, and loading/error states. It never connects directly to MongoDB and never holds secrets.
2. **Express + Node.js (`server/`)** receives HTTP requests like `GET /api/findings?severity=critical`, checks inputs, runs the rule engine, and returns structured JSON.
3. **Mongoose (`server/src/models/`)** acts as a translator and rule-checker between JavaScript objects and MongoDB documents (for example, rejecting invalid `severity` values).
4. **MongoDB** stores the `reviews` and `findings` collections on disk so your data is still there after you restart the server.

During local development, Vite (`client/vite.config.js`) forwards any request starting with `/api` to `http://localhost:5000`, so the frontend can call `/api/overview` cleanly.

---

## 3. Folder-by-Folder Map

### Backend (`server/src/`)
- `index.js`: Startup entry point. Loads `.env`, connects to MongoDB, and starts Express listening on `PORT`.
- `app.js`: Builds the Express app with CORS, security headers, JSON size limits, routes, and error handling. Kept separate from `index.js` so tests can load the app cleanly.
- `config/env.js`: Reads `PORT`, `MONGODB_URI`, and `CLIENT_ORIGIN` from environment variables. Includes `redactMongoUri()` so passwords are never printed in logs.
- `config/db.js`: Connects/disconnects Mongoose and exposes `isDatabaseConnected()`.
- `constants/domain.js`: Single source of truth for allowed severities, statuses, resource types, size limits, and forbidden secret field names.
- `engine/schemaValidator.js`: Strictly checks every field in the uploaded JSON before any rule runs.
- `engine/rules.js`: Defines all 11 rule objects and their `evaluate(resource)` functions.
- `engine/analyzer.js`: Runs validation first, then executes every matching rule, sorts findings deterministically, and counts severities.
- `models/Review.js` & `models/Finding.js`: Mongoose schemas with validation and database indexes.
- `middleware/`: Reusable request guards (`requireDb`, `validateObjectId`, `uploadJson`, `requestLogger`, `errorHandler`).
- `controllers/`: The business logic for each resource (health, overview, samples, rules, reviews, findings).
- `routes/`: Maps HTTP URLs and methods to middleware and controllers.

### Frontend (`client/src/`)
- `api/client.js`: One centralized helper around `fetch()`. Every page calls `api.getOverview()`, `api.createReview()`, etc., instead of repeating `fetch()` boilerplate.
- `styles/`: Plain CSS split cleanly into `tokens.css` (colors/spacing), `base.css` (reset & accessibility), `layout.css` (sidebar & responsive grid), and `components.css` (cards, tables, badges, forms).
- `components/`: Small reusable UI pieces (`Layout`, `StatCard`, `SeverityBadge`, `StatusBadge`, `BarBreakdown`, `AlertBanner`, `ConfirmModal`, `JsonPreview`, `EmptyState`, `LoadingSpinner`).
- `pages/`: One file per screen (`DashboardPage`, `ReviewPage`, `FindingsPage`, `FindingDetailPage`, `HistoryPage`, `ReviewDetailPage`, `RulesPage`).
- `App.jsx`: Listens to the URL hash (like `#/findings?severity=critical`) and renders the matching page inside `Layout`.

---

## 4. Request Lifecycle: Submitting a Configuration

Trace what happens when you click **Run Analysis & Save** on a sample or uploaded JSON file:

1. `ReviewPage.jsx` validates basic syntax client-side and calls `api.createReview(...)` (or `api.uploadReviewFile(...)`).
2. Vite proxies the request to `POST /api/reviews` (or `POST /api/reviews/upload`) on Express.
3. `requireDb` middleware checks `isDatabaseConnected()`. If MongoDB is down, Express immediately returns HTTP `503`.
4. `reviewController.js` calls `analyzeConfiguration(rawConfig)`.
5. `analyzeConfiguration()` calls `validateConfiguration()`. If anything is invalid (e.g., unknown resource type, string `"yes"` instead of boolean `true`, or a credential-like key name), Express returns HTTP `400` with exact field errors and **saves nothing**.
6. If valid, every matching rule's `evaluate(resource)` function runs and returns `{ evidenceKey, triggerReason, evidence }`.
7. Findings are sorted deterministically by severity and IDs.
8. `Review.create(...)` saves the review document first, then `Finding.insertMany(...)` saves all findings linked by `reviewId`. If saving findings fails, the newly created review is deleted so no orphan record remains.
9. Express returns HTTP `201` with the saved review summary and finding count.
10. `ReviewPage.jsx` displays a green success banner with links to **Inspect Review** and **Open Findings**.

---

## 5. How Remediation Status Updates Work

1. On `FindingDetailPage.jsx`, you select a new status (e.g., `resolved`) and optional note, then submit.
2. `api.updateFindingStatus()` sends `PATCH /api/findings/:id/status` with `{ status, note }`.
3. `validateObjectId('id')` checks the URL ID format first (malformed IDs return `400`).
4. `findingController.js` verifies `status` is one of `open`, `in_progress`, or `resolved`, updates `finding.status`, sets or clears `resolvedAt`, appends an entry to `statusHistory`, and calls `await finding.save()`.
5. When you return to **Overview** or **Findings**, those pages re-fetch live data from MongoDB aggregations (`Finding.aggregate(...)`), so the updated counts always match the database.

---

## 6. Key API Endpoints at a Glance

- `GET /api/health` → Is the server up and MongoDB connected? (`200` or `503`)
- `GET /api/overview` → Live dashboard totals computed via MongoDB aggregation.
- `GET /api/samples` & `GET /api/rules` → Built-in demo configs and rule catalog.
- `POST /api/reviews/validate` → Dry-run schema check (safe even when MongoDB is off).
- `POST /api/reviews` & `POST /api/reviews/upload` → Analyze and persist a review.
- `GET /api/findings?search=&severity=&status=&sort=&page=` → Filtered finding queries.
- `PATCH /api/findings/:id/status` → Update remediation tracker status.
- `DELETE /api/reviews/:id` → Delete a review and its child findings.

---

## 7. Common Errors & How to Debug Them

| Symptom | Likely Cause | How to Check / Fix |
|---|---|---|
| Sidebar shows **MongoDB disconnected** / API returns `503` | MongoDB service is stopped or `MONGODB_URI` in `server/.env` is wrong | Check `GET http://localhost:5000/api/health`, verify `server/.env` exists, and start `mongod` or check Atlas Network Access. |
| **Backend unreachable** | Express server is not running on port 5000 | Run `npm run dev:server` and check terminal output for port conflicts or missing `MONGODB_URI`. |
| Upload returns `400 INVALID_CONFIGURATION` | JSON doesn't match schema v1.0 | Read the bullet list of `field: message` errors in the alert banner and compare against `RULE_SCHEMA.md`. |
| Upload returns `400 UNSUPPORTED_FILE_TYPE` | File does not end in `.json` | Export/rename the config file to `.json` (plain JSON text). |
| CORS error in browser console | Frontend running on a different origin/port | Update `CLIENT_ORIGIN` in `server/.env` to match the browser URL (default `http://localhost:5173,http://127.0.0.1:5173`). |
| `persistence.test.js` shows `skipped` or refuses to run | No live MongoDB on `127.0.0.1:27017` and `TEST_MONGODB_URI` not set (or URI does not target `cloudsentry_test`) | Start MongoDB or set `TEST_MONGODB_URI` to a dedicated `cloudsentry_test` database URI and re-run `npm --prefix server run test:persistence`. |
| Atlas TLS fails with `SSL alert number 80` (`ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR`) | Your outbound IP does not match the Atlas **Network Access** allowlist (common when ISPs rotate IPv4 addresses via CGNAT) | Verify the entry is `Active` in the same Atlas project, compare Node's outbound IPv4 against the allowlist, and add the narrowest covering CIDR block instead of `0.0.0.0/0`. |
| Atlas DNS fails with `querySrv EBADNAME` | Unencoded special characters in password (such as `@` or `#`) | Reset password to letters/numbers or URL-encode special characters (`@` → `%40`, `#` → `%23`) inside `server/.env`. |

---

## 8. Key Concepts to Understand Before an Interview

1. **Why separate `app.js` from `index.js`?**
   So automated tests can import `createApp()` and bind to a random port without automatically connecting to a hardcoded database or port.
2. **Why store `Review` and `Finding` in separate collections instead of embedding all findings inside one Review document?**
   Separate `Finding` documents let you filter, search, sort, paginate, and update status on individual findings cleanly with indexes (`status`, `severity`, `ruleId`) without rewriting a giant parent array every time.
3. **Why use `select('-snapshot')` in `GET /api/reviews`?**
   Review lists only need summary metadata (`title`, `resourceCount`, `findingCount`). Skipping the full resource JSON snapshot keeps list responses small and fast.
4. **Why distinguish schema validation errors (`400`) from security findings?**
   If someone uploads broken JSON or `"publicAccess": "yes"`, reporting "no findings" or guessing would be misleading. Strict validation guarantees rules only evaluate well-typed fields.
5. **Why is an omitted optional field not automatically flagged?**
   Under schema v1.0, fields like `accessLoggingEnabled` and `backupRetentionDays` are optional. Flagging missing optional fields creates false positives; explicit unsafe values (`false`, `0`, `null`) are flagged reliably.
6. **Why does CloudSentry avoid `eval()` or arbitrary user rules?**
   Executing user input as code is a severe remote-code-execution risk. Pure, predefined JavaScript functions in `rules.js` make behavior auditable, deterministic, and safe.
7. **Why avoid falling back to an in-memory array when MongoDB fails?**
   A silent fallback hides real database outages and loses user data on restart. Failing transparently with HTTP `503` demonstrates honest engineering and reliable persistence guarantees.
8. **How does the app protect against XSS and secret leaks?**
   React automatically escapes rendered text (no `dangerouslySetInnerHTML`), `schemaValidator.js` blocks secret-like field names and never echoes their values, `redactMongoUri()` masks DB passwords in logs, and `errorHandler.js` omits stack traces from HTTP responses.

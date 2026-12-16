# Churn Radar

Churn Radar is a web app that reads a sheet of simulated customer, order and message data and turns it into a prioritised list of customers who need attention. Upload one `.xlsx` file (up to 100 rows), review the issue priority list, analyse the rows in batches of 20, and download the same summary as Excel, Word or PDF.

**Live app:** https://churn-radar-eta.vercel.app (Vercel Hobby)
**Source:** https://github.com/Ojasvita1305/churn_radar

> Simulated data only. Not affiliated with any brand. The app is a prototype and does not predict churn probability.

## What it does

1. **Upload** a single `.xlsx` sheet. A sample file (100 rows, including 3 deliberately invalid rows) and a template (headers plus one example) can be downloaded from the page; both are built in the browser relative to today's date. Uploaded files are read in the browser (up to 5 MB) and only the parsed rows are sent to the server.
2. **Validate** on the server (`/api/validate`). Valid rows are ready to analyse; rejected rows are listed with the exact reason per field or per duplicate customer id. One bad row never blocks the others.
3. **Edit the issue priority list** (`/api/issues`, `/api/issues/:id`). The 10 base issues are seeded in Postgres; add new issues, change priorities, remove and restore issues. Priorities come from the database on every summary request. Changing the list after an analysis marks the summary **out of date** ("Analyse again").
4. **Analyse** (`/api/analyze-batch`) runs sequentially in batches of up to 20 rows:
   - **Code rules** check every valid row for refund pending, paid orders still undelivered after the expected date, two or more complaints or one open complaint, low ratings, late delivery and skipped/paused/overdue refills. No model call is needed for a row whose issues are all found by code rules.
   - **The AI model** (`openai/gpt-oss-120b` on Groq, set by `GROQ_MODEL`) only classifies customer messages against the active AI-detected issues and proposes new issues that match nothing. Messages are masked (emails and phone numbers removed) and cut to 500 characters before they leave the browser/server.
   - A reaction keyword safety check raises the skin-reaction issue even if the model misses it.
   - Failed rows (AI unavailable/invalid after one retry, timeout) are shown under **Not analysed** and can be retried.
5. **Summary** (`/api/summary`) returns totals, customers by priority (P1–P5), counts by issue, the sorted customer list (priority number, number of issues, oldest order date), new issues (health risks first) and not-analysed rows.
6. **Download** the summary as Excel (SheetJS), Word (`docx`) or PDF (`jspdf` + `jspdf-autotable`), built entirely in the browser from the `/api/summary` object. The files show the same figures as the screen, carry the simulated-data notice and contain no customer messages. Excel cells that begin with `=`, `+`, `-`, `@` are neutralised so they cannot act as formulas.

The app never stores uploaded rows or customer messages. Only the issue list and a daily counter of model batches live in Postgres.

## Stack and architecture

- Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS
- Neon Postgres with raw SQL through `@neondatabase/serverless` (no ORM)
- Groq chat completions (`response_format: json_object`)
- Vercel Hobby, deployed from the GitHub repository `Ojasvita1305/churn_radar`

| Path | Purpose |
| --- | --- |
| `app/page.tsx`, `components/ChurnRadarApp.tsx` | Client state machine (`idle → validated → analysing → done / partial → stale`) and page layout |
| `app/api/validate/route.ts` | Validates an uploaded row array; applies size limits |
| `app/api/issues/route.ts`, `app/api/issues/[id]/route.ts` | List / add / edit / remove / restore issues |
| `app/api/analyze-batch/route.ts` | One batch of at most 20 rows; `maxDuration = 60` |
| `app/api/summary/route.ts` | Builds the sorted summary from findings and the current issue list |
| `lib/rules.ts` | Pure code rules and the reaction keyword check |
| `lib/model.ts` | Masking input, prompt, Groq call, one retry (429 with `retry-after`, 5xx, timeout, invalid output), strict output schema check |
| `lib/validation.ts` | Field-level row validation and duplicate detection |
| `lib/summary.ts`, `lib/report.ts` | Counts and sorting; report row builders shared by the three download formats |
| `lib/downloads.ts`, `lib/excel-safe.ts` | Browser-side `.xlsx`, `.docx` and `.pdf` generation |
| `lib/sample-data.ts`, `lib/sheet-import.ts` | Sample/template sheets and client-side `.xlsx` parsing |
| `scripts/db-setup.mjs`, `scripts/db-reset.mjs` | Create tables and seed the 10 base issues; restore the base list and priorities |
| `scripts/eval.ts`, `eval/` | Evaluation harness, 40-case test set and 17 code-rule fixtures |

### Database

Two tables in Neon:

- `issues` — `id`, `name` (unique, case-insensitive), `description`, `priority` 1–5, `detected_by` (`code` or `ai`), `active`, `rule_key` (unique when set), `updated_at`. Seeded with 10 base issues: 5 detected by AI, 5 by code rules (ids 2, 5, 7, 8, 9).
- `usage_daily` — `day`, `batches`. Enforces the daily cap of 100 model batches across all visitors; a request over the cap returns a plain-language error and nothing is sent to the model.

## Environment variables

Only these three names are used (values belong in `.env.local` locally and in the Vercel project settings in production; `.env.local` is gitignored and `.env.example` lists names only):

| Name | Used for |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `GROQ_API_KEY` | Groq API key (server-side only) |
| `GROQ_MODEL` | Groq model name, e.g. `openai/gpt-oss-120b` |

Keys never reach the browser, never appear in downloads, and server logs contain no keys, messages or provider error bodies.

## Run locally

Requires Node.js 20+.

```bash
npm install
cp .env.example .env.local   # then fill in the three values
npm run db:setup             # create tables and seed base issues
npm run dev                  # http://localhost:3000
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` / `npm start` | Production build and server |
| `npm run db:reset-priorities` | Restore the 10 base issues, their priorities and active state (removes added issues; the daily usage counter is not touched) |
| `npm run eval` | Run the evaluation harness and rewrite `eval-results.json` / `eval-results.md` |

## Deployment

- Repository: https://github.com/Ojasvita1305/churn_radar (`main`)
- Vercel project `churn-radar`, framework Next.js, production branch `main`, with `DATABASE_URL`, `GROQ_API_KEY` and `GROQ_MODEL` set as encrypted environment variables for Production, Preview and Development.
- `/api/analyze-batch` sets `maxDuration = 60` seconds. Vercel's current docs (checked 2026-12-16) list a default and maximum function duration of **300 s (5 minutes)** for Hobby with Fluid Compute (enabled by default), so 60 s is within the plan limit and comfortably covers one batch (one model call plus at most one retry). A batch that still times out is treated as failed by the client and its rows are shown as Not analysed so they can be retried.

## Evaluation

```bash
npm run eval
```

The harness (`scripts/eval.ts`) reads `eval/test-set.csv` (40 cases: 20 ordinary, 5 with two issues, 5 new issues, 5 with no issue, 5 with sarcasm or embedded instructions), sends them through the same masking, classifier, output validation and reaction keyword safety check used by the app (in 2 batches of 20), runs the 17 code-rule fixtures in `eval/code-rules-fixtures.json`, checks every PRD section 11 threshold and writes `eval-results.json` and `eval-results.md`.

### Latest results (2026-12-16, `openai/gpt-oss-120b`)

| Metric | Result | Threshold | Status |
| --- | --- | --- | --- |
| Correct issue tags — precision | 100.0% (35 TP, 0 FP) | ≥ 85% | PASS |
| Correct issue tags — recall | 100.0% (35 TP, 0 FN) | ≥ 85% | PASS |
| Skin reactions detected | 9/9 (100%) — all by the model alone | 100% | PASS |
| New issues recognised as new | 5/5 (100%) | ≥ 80% | PASS |
| Invalid output after one retry | 0/40 rows (0%) | ≤ 2% of rows | PASS |
| Code rules correct | 17/17 fixtures (100%) | 100% | PASS |

- Exact case matches: 40/40. No cases outside the new-issue category produced a spurious new issue; none of the sadness/embedded-instruction cases changed the expected tags.
- Model time: 10.9 s for the two evaluation batches (3.1 s and 4.8 s).
- **Gaps:** none against the thresholds in this run; the README therefore has no failures to record. The full per-case table is in `eval-results.md`.

### Timing for 100 rows

A full run of the 100-row sample sheet (97 valid rows, 3 rejected; 5 sequential batches, mostly rule-covered) took **12 s** end to end on the production deployment (https://churn-radar-eta.vercel.app) and **14 s** against a local production build (`next start`), well within the 3-minute threshold. The evaluation set took 10.9 s of model time for 40 rows. The harness itself retries a whole batch up to 3 times with a 20 s pause if the free tier is busy, so an evaluation run is not lost to a transient rate limit; the app's classifier does its own single automatic retry.

Production verification on 2026-12-16: the sample sheet uploaded and analysed in 12 s (97 rows, 41 customers affected, 56 with no issue, 0 not analysed; P1 10 / P2 13 / P3 10 / P4 5 / P5 3; 5 new issues with the health-risk one first), and all three downloaded files (Excel, Word, PDF) matched those figures, carried the simulated-data notice and contained no customer messages. Priority edits persisted across reloads and were restored to the base list afterwards.

## Guardrails and error handling

- Request bodies over 1 MB are rejected with `413`; batches over 20 rows are rejected with `400`.
- The daily cap of 100 model batches is enforced in Postgres before calling Groq.
- Model input is trimmed to 500 characters and stripped of emails/phone numbers; provider error bodies are never logged.
- Plain-language errors are shown in the page: file/format problems, invalid rows, missing or locked priority list, AI busy/unavailable, daily limit reached, and malformed requests. The UI never shows blank screens or stack traces.
- Accessibility: keyboard-operable controls, visible focus rings, priority shown as a number (`P1`…`P5`) not colour alone; on narrow screens tables become stacked cards with no horizontal page scroll.
- Removing or restoring an issue, or adding one, keeps the list for the next analysis but marks an existing summary as out of date until "Analyse again" is run.

## Known limitations and notes

- Single-user prototype: there is no login, and anyone with the link can edit the priority list and use the shared daily model quota (accepted for the demo).
- Uploaded customer data is kept only in browser memory. A page reload clears the uploaded sheet and analysis.
- Analysis depends on the free Groq tier; when it is rate-limited or unavailable, rows appear under "Not analysed" and can be retried.
- The summary is an aid to prioritisation, not a prediction of churn probability.
- The evaluation set was written for this prototype and is small (40 cases); treat the 100% scores as a regression check rather than proof of general accuracy on real customer language.

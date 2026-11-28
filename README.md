# AI Job Hunter

A mobile-first PWA + Cloudflare Worker/D1 backend for a single-candidate job search. It is designed around the user's Bengaluru/India-remote criteria and an assisted application workflow.

## What is implemented
- Scheduled discovery from public job APIs (Arbeitnow, Remotive, Jobicy) plus manual job URL/import.
- Dedupe by canonical URL, freshness checks, role/location/remote filters, and transparent 0–100 matching.
- Resume text extraction in-browser (PDF.js) and evidence-based profile extraction. Gemini is optional; heuristic parsing works without an AI key.
- Application drafts and a hard approval gate. The app never submits applications: it opens the employer's application page only after the user reviews the draft. CAPTCHA and platform controls are never bypassed.
- Cloudflare Worker API, D1 persistence, and a 9:00 AM IST Monday–Saturday cron (03:30 UTC).
- Installable PWA.

## Important source limitations
Job-board APIs and public feeds do not expose every listing from LinkedIn, Naukri, Indeed, Glassdoor, etc. Those sites may restrict scraping/automation. This app uses public APIs, employer career pages, and user-supplied links; it does not scrape logged-in pages or claim comprehensive coverage. Eligibility and salary are marked unknown unless the source explicitly provides them. The user must verify the employer's application page before applying.

## Deploy (free-tier path)
1. Create a Cloudflare account.
2. Install Wrangler: `npm install` then `npx wrangler login`.
3. Create D1: `npx wrangler d1 create ai-job-hunter`; copy the returned database_id into `wrangler.toml`.
4. Apply schema: `npx wrangler d1 execute ai-job-hunter --remote --file=./schema.sql`.
5. Set secrets: `npx wrangler secret put APP_ACCESS_KEY` (choose a long random key). Optional: `npx wrangler secret put GEMINI_API_KEY` (Google AI Studio key).
6. Deploy API: `npx wrangler deploy`.
7. In `web/app.js`, set `API_BASE` to the deployed Worker URL, then publish the `web/` folder using Cloudflare Pages (or GitHub Pages). For GitHub Pages, the repository workflow can publish it after Pages is enabled.
8. Open the PWA, enter the same access key, upload your resume, and save your profile details.

## Local development
`npm install`, `npm run dev`. Worker local D1 uses the schema in `schema.sql`.

## Data and privacy
Resume text and profile data are sent only to your configured Worker when you explicitly save/analyze. If Gemini is configured, resume/job context may be sent to Google's Gemini API for extraction/drafting. Do not enter sensitive information you do not want processed. Use a private Cloudflare D1 database and keep APP_ACCESS_KEY secret.

## Android
The PWA can be installed from Chrome on Android (menu → Install app / Add to Home screen). A native APK still requires an Android build environment; this repository does not pretend a PWA is an APK.

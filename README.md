# AI Job Hunter

Android-capable job-search app with a mobile web interface, Cloudflare Worker API and D1 database. No R2 bucket is required.

## Included features

- Mobile-first job dashboard and Android debug APK workflow.
- Job discovery from Arbeitnow, Remotive and Jobicy plus public Greenhouse, Lever and Ashby career boards.
- Optional internal search across LinkedIn, Naukri, Indeed, Wellfound, Hirist, Instahyre, Cutshort, Foundit, Shine, Glassdoor, AmbitionBox, Michael Page, FlexJobs, Collaborator, RemoteJobs.io and Google Jobs through SerpAPI search results. Results are ingested into the same internal job list and deduplicated.
- Role/location filtering and a transparent 0–100 heuristic match score.
- PDF, DOCX and TXT resume text extraction in the browser. The original resume file stays on the user's device; only extracted text and candidate profile fields are saved in D1.
- Manual application workflow: listings link to original application pages. No automatic application submission.
- Scheduled public-feed refresh at 09:00 India time Monday–Saturday (03:30 UTC).

## Cloudflare setup (no R2 required)

1. The D1 database is named `ai-job-hunter-db`. Its ID is configured in `wrangler.toml`.
2. In Cloudflare Dashboard, open **Storage & databases → D1 → ai-job-hunter-db → Console**.
3. Paste the complete contents of `schema.sql` into the SQL console and click **Execute**. This creates the jobs, profile and applications tables.
4. Deploy the Worker from this repository using Cloudflare Workers & Pages Git integration, or locally with `npm install`, `npx wrangler login`, and `npx wrangler deploy`.
5. Set the Worker secret `APP_ACCESS_KEY` to a long private value. To enable internal search across the named job boards and Google Jobs, create a SerpAPI account and set the Worker secret `SERPAPI_KEY` to its API key. The current free plan lists 250 searches per month. Each full app scan uses 5 searches (four grouped job-board searches plus Google Jobs), so the free quota supports about 50 full scans monthly. The scheduled Monday–Saturday scan uses roughly 130 searches in a typical month, leaving about 120 for manual refreshes. Check current plan terms and quota before enabling it. Optional: set `GEMINI_API_KEY` for AI-assisted cover-letter drafting.
6. In the app Settings, enter the deployed Worker URL and the same app access key.

The Worker needs the D1 binding configured in `wrangler.toml`. No R2 bucket, R2 binding, or storage activation is needed. Do not publish the app key or commit it to Git.

## Android APK

In GitHub, open Actions → Build Android APK → Run workflow. Download the `ai-job-hunter-debug-apk` artifact and extract `app-debug.apk`. This is a debug APK for testing, not a Play Store release-signed package.

## Important limits

Internal search uses a third-party search API to retrieve indexed public results for the listed boards and Google Jobs; these are search-engine-indexed results, not direct authenticated scans of each site. Some listings may be missing, delayed, blocked from indexing, or lack a reliable original posting date. Restricted/private pages are not scraped. The default shortlist requires a match score of at least 75 and a posting date within 17 days; undated results remain available when the user switches to all matching jobs. Salary and India eligibility must be verified on the original posting. The user reviews each draft and submits applications on the employer's site.

## Privacy

The original resume file is processed locally in the app to extract text and is not uploaded to Cloudflare. Extracted resume text and profile fields are sent to the configured Worker and stored in D1 when the user saves the profile. If Gemini is configured, resume/job context used for drafting is sent to Google's Gemini API.

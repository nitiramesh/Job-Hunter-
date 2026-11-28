# AI Job Hunter

Android-capable job-search app with a mobile web interface, Cloudflare Worker API and D1 database. No R2 bucket is required.

## Included features

- Mobile-first job dashboard and Android debug APK workflow.
- Job discovery from Arbeitnow, Remotive and Jobicy plus public Greenhouse, Lever and Ashby career boards.
- Role/location filtering and a transparent 0–100 heuristic match score.
- PDF, DOCX and TXT resume text extraction in the browser. The original resume file stays on the user's device; only extracted text and candidate profile fields are saved in D1.
- Manual application workflow: listings link to original application pages. No automatic application submission.
- Scheduled public-feed refresh at 09:00 India time Monday–Saturday (03:30 UTC).

## Cloudflare setup (no R2 required)

1. The D1 database is named `ai-job-hunter-db`. Its ID is configured in `wrangler.toml`.
2. In Cloudflare Dashboard, open **Storage & databases → D1 → ai-job-hunter-db → Console**.
3. Paste the complete contents of `schema.sql` into the SQL console and click **Execute**. This creates the jobs, profile and applications tables.
4. Deploy the Worker from this repository using Cloudflare Workers & Pages Git integration, or locally with `npm install`, `npx wrangler login`, and `npx wrangler deploy`.
5. Set the Worker secret `APP_ACCESS_KEY` to a long private value. Optional: set `GEMINI_API_KEY` for AI-assisted cover-letter drafting.
6. In the app Settings, enter the deployed Worker URL and the same app access key.

The Worker needs the D1 binding configured in `wrangler.toml`. No R2 bucket, R2 binding, or storage activation is needed. Do not publish the app key or commit it to Git.

## Android APK

In GitHub, open Actions → Build Android APK → Run workflow. Download the `ai-job-hunter-debug-apk` artifact and extract `app-debug.apk`. This is a debug APK for testing, not a Play Store release-signed package.

## Important limits

The Discover screen provides targeted domain searches for LinkedIn, Naukri, Indeed, Wellfound, Hirist, Instahyre, Cutshort, Foundit, Shine, Google Jobs, Glassdoor, AmbitionBox, Michael Page, FlexJobs, Collaborator and RemoteJobs.io. These open search results in the browser; they are not automated crawlers. Restricted sites are not scraped. Posting dates, salary and India eligibility remain unconfirmed when sources do not provide evidence. The user reviews each draft and submits applications on the employer's site.

## Privacy

The original resume file is processed locally in the app to extract text and is not uploaded to Cloudflare. Extracted resume text and profile fields are sent to the configured Worker and stored in D1 when the user saves the profile. If Gemini is configured, resume/job context used for drafting is sent to Google's Gemini API.

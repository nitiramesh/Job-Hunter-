# AI Job Hunter

Android-capable job-search app with a mobile web interface, Cloudflare Worker API, D1 database and private R2 resume storage.

## Included features

- Mobile-first job dashboard and Android debug APK workflow.
- Public job discovery feeds: Arbeitnow, Remotive and Jobicy. Coverage is limited to listings those feeds expose.
- Role/location filtering and a transparent 0–100 heuristic match score. Remote roles are only shown when the feed location suggests India, worldwide, anywhere, Asia or APAC; confirm eligibility with the employer.
- Resume upload for PDF, DOCX and TXT (8 MB maximum). Original file is stored privately in Cloudflare R2; extracted text and profile fields are saved in D1. Resume download and deletion are authenticated.
- PDF and DOCX text extraction in the browser; basic resume-supported skill detection for matching.
- Application cover-letter drafts, missing-information notes and an explicit approval gate. Approval opens the employer's application page; the app does not submit forms or bypass CAPTCHA.
- Scheduled public-feed refresh at 09:00 India time Monday–Saturday (03:30 UTC).

## Cloudflare setup (free-tier path)

1. Install Node.js, then run `npm install` and `npx wrangler login`.
2. Create the D1 database: `npx wrangler d1 create ai-job-hunter`. Copy its `database_id` into `wrangler.toml`, replacing the placeholder.
3. Create the R2 bucket: `npx wrangler r2 bucket create ai-job-hunter-resumes`.
4. Apply the database schema: `npx wrangler d1 execute ai-job-hunter --remote --file=./schema.sql`.
5. Set a long private app key: `npx wrangler secret put APP_ACCESS_KEY`.
6. Optional: set `GEMINI_API_KEY` to enable AI-assisted cover-letter drafting. Without it, the app uses a conservative non-AI draft template.
7. Deploy the API: `npx wrangler deploy`.
8. Publish the `web/` folder using Cloudflare Pages or another HTTPS static host.
9. Open the app, go to Settings, and enter the deployed Worker URL and the same app key. Upload your resume in My profile.

The R2 bucket and D1 database must exist in the same Cloudflare account as the Worker. Do not publish the app key or commit it to Git.

## Android APK

In GitHub, open Actions → Build Android APK → Run workflow. When the run succeeds, download the `ai-job-hunter-debug-apk` artifact and extract `app-debug.apk`. This is a debug APK for testing, not a Play Store release-signed package.

## Important limits

The connected feeds do not represent every job on LinkedIn, Naukri, Indeed, Glassdoor or other boards. Some sites prohibit automated scraping or form submission. The app does not bypass those restrictions. Posting dates, salary and India eligibility remain unconfirmed when the source does not provide evidence. The user must review each draft and submit applications on the employer's site.

## Privacy

Profile data and extracted resume text are sent to your configured Worker when you save them. Original resume files are stored in your private R2 bucket and are served only through authenticated API routes. If Gemini is configured, the resume/job context used for drafting is sent to Google's Gemini API. Avoid uploading information you do not want processed.

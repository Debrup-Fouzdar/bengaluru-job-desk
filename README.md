# Bengaluru Job Desk

**One place to find Bengaluru internships, apply and remember where you’ve already sent your résumé.**

Built by [Debrup Fouzdar](https://github.com/Debrup-Fouzdar) · Chrome Manifest V3 · JavaScript

Choose roles or let a local PDF reader suggest them. Filter Bengaluru jobs and internships by pay and work mode, then track each application from shortlist to interview.

[Installation](docs/SETUP.md) · [Architecture](docs/ARCHITECTURE.md) · [Run the tests](docs/TESTING.md) · [60-second demo](docs/PORTFOLIO.md)

![Dark dashboard with three portal columns, daily progress and matching employer listings. All figures are illustrative.](docs/dashboard.png)

## Fill the four sections

1. **LinkedIn, Naukri and Wellfound** each show up to 10 matching jobs. Open a portal from its column and load a page of Bengaluru results. Click the pinned Job Desk icon → **Import jobs from this page**. Repeat on another page for more matches. Use this only where permitted.
2. **Other sites · Autofill** shows 10 matching employer forms at a time. Click **Find openings**, then **Show 10 more** if available. These jobs come from public employer feeds.
3. Save a listing or mark it applied to bring the next match into view. The count of available jobs is separate from today's application goal.

**Show new jobs** skips listings already shown across portals. **Previously shown** lets you revisit recent cached matches. Save promising jobs before moving on.

On Wellfound, Job Desk filters rendered roles on Bengaluru search pages it opens. Click the extension to import. On LinkedIn and Naukri the importer reads visible cards when you click it. It skips cards it cannot identify. A portal may change its layout. You can always track an individual listing or use optional email alerts. [Import troubleshooting](docs/SETUP.md#portal-results)

## What happens when you apply?

Imagine finding a frontend internship on LinkedIn and the same role on an employer board. Once you record the application, Job Desk hides matching recommendations using the posting ID or a normalized company and title. If a submission has no receipt, it stays in **Check receipt** so the next scan won't put it back in your queue.

| Channel | What Job Desk does | What you do |
| --- | --- | --- |
| Greenhouse and Lever | Scans 57 configured public boards. Fills supported forms and can submit a selected batch. | Review eligibility, approve the batch and answer missing questions. |
| LinkedIn, Naukri and Wellfound | Separates saved jobs, matched email alerts and application progress by portal. | Save in the popup before applying on a portal. The same tab can detect a new success message. Gmail checks and manual confirmation are fallbacks. |
| Gmail | Prepares an editable email with the role, company and profile. Can send the current PDF after confirmation. | Verify recipient, message and attachment. |
| Excel | Exports the application history and can update a dedicated workbook even with the dashboard closed. | Choose an empty file once. Resume if Chrome loses write access. |

## A fresh list every day

Each portal has its own target of 10. Today’s counters reset at midnight in India. Past applications stay in the tracker and continue blocking duplicates. A missing receipt keeps the application pending. Direct applications and email have their own totals.

Newest postings appear first. Choose **Last 24 hours**, **Last 3 days** or **Last 7 days** to exclude undated listings and email leads. A refresh or edit never counts as a new posting.

Employer feeds refresh every 15 minutes while Chrome runs. Matches expire after an hour. Before sharing your details, the extension checks that the employer still lists the same role. A published job can still close without warning. Email leads are shown separately and need verification on the portal.

## Try it locally

1. Download **Code → Download ZIP** and extract it. No build step or API key is needed for search.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the directory containing `manifest.json`.
3. Open **Preferences**. Enter comma-separated roles or upload a text PDF under **My résumé** and select **My résumé** matching. The comma-separated field fills with suggested roles and detected skills. Switch to **My roles** to recover your manual entries. Choose jobs, internships or both. Set your annual range in ₹ lakh, save and click **Find openings**.
4. Start in **Manual** mode. To submit supported forms, save your details and PDF, choose **Auto · selected forms**, select listings and choose **Review & apply**. Keep the dashboard open. Answer on the employer page when prompted. Consent, CAPTCHA and complex forms require personal review.

**Upgrading or connecting Gmail?** Follow the [setup guide](docs/SETUP.md) first. Your profile and résumé are stored unencrypted in this Chrome profile. Optional Gmail checks request mailbox-wide read access. Leave them disabled if you prefer manual tracking.

## Engineering notes

- PDF.js extracts text locally. Matching rules expose the skill tags behind each suggestion. Scanned images need manual roles.
- Sessions bind permission to a tab, posting, profile and PDF revision. Replacing your résumé cancels pending work.
- Salary filters compare overlapping disclosed INR ranges. Undisclosed salaries stay visible unless you hide them.
- Run `node checks.cjs` for the offline test suite. The [Chromium smoke test](docs/smoke.py) uses simulated sites and accounts.

[Design decisions and limitations](docs/ARCHITECTURE.md) · [Setup and dependency credits](docs/SETUP.md)

# Bengaluru Job Desk

A local Chrome extension for finding Bengaluru internships and early-career jobs, preparing applications and keeping a searchable Excel tracker. Dark by default, with a light theme switch.

## Install or update

1. Download the source from GitHub using **Code → Download ZIP** and extract it.
2. For a first install, enable Developer mode at `chrome://extensions`, select **Load unpacked** and choose the folder containing manifest.json.
3. For an update, export a backup first. Replace files **in the same installed folder** and click Reload on the extension. Keep the same folder and Chrome profile to retain local records. Avoid uninstalling. If you use Gmail, keep your configured manifest.json for the first reload. In the updated dashboard, click **Download updated manifest** under Wellfound. Replace your installed manifest.json with that downloaded file and reload again. This preserves your personal Gmail client ID and adds access to Wellfound role searches. Keep the personal file private. Without Gmail, use the supplied manifest directly.
4. Pin Job desk. Save Applicant details, choose **Update résumé**, then **Preview PDF**. Use a PDF up to 4 MB. Replacing or removing it stops remaining queued applications. Check existing open forms separately.
5. Select **Find openings**. The dashboard refreshes public employer feeds every 15 minutes while Chrome is running. Check unavailable boards and deadlines manually. These are title and location matches, not verified eligibility.

## Portal results

Pin the extension. Open a portal from the dashboard, sign in if needed and run a Bengaluru search. Scroll to load result cards. Click Job Desk → **Import jobs from this page**. Repeat for each portal and for additional pages. Use it only on sites where permitted. The importer does not click Apply, read passwords or access other tabs.

If LinkedIn shows **Unable to load the page** beside a visible results list, scroll the list and click **Import visible LinkedIn jobs** in the extension. Open a matching title in the popup to bypass the broken preview. On a standalone job page, **Read this LinkedIn job** fills the tracking fields when the company, title and Bengaluru location are readable. Check the details before saving. Removed jobs cannot be reopened.

On Naukri, the main link opens the Campus fresher search. In combined mode use **Search internships** for the separate internship search. Job Desk applies date filters to imported cards locally. On LinkedIn choose **Import visible LinkedIn jobs**. The extension can read identifiable left-hand list buttons even when a selected listing fails. It skips the failed ID. In combined mode with zero years of experience the main search starts with internships. Use **Entry-level jobs** for a separate search. Wellfound can group multiple roles under the same company. Each role still needs its own Bengaluru location.

**Show new jobs**, **Find openings** and reopening the dashboard skip previously displayed recommendations. Reimporting rotates that portal. Job Desk remembers IDs and normalized company/title pairs across portals in local Chrome storage. This can also suppress a genuinely new listing with the same company and title. Use **Previously shown** for recent cached items and save interesting roles before moving on. Import additional pages to replenish the pool. On LinkedIn and Naukri, importing can hide identifiable repeated rows until you undo or refresh.

Each column shows the first ten matching leads plus the number in reserve. **Tracked jobs** holds saved and submitted items. The extension keeps up to 120 parsed results per portal locally and stops recommending imports after 24 hours. Imported titles, URLs, employer names, locations, pay and date fields stay in Chrome. Check eligibility and current availability on the site.

If you see fewer than ten results, load another page, select **Newest first** to include undated roles, or review pay, work mode and role filters. The importer skips jobs without readable company, location, job link or early-career details. A portal may use an unsupported layout. In that case open an individual job and save it from the popup. **Find openings** refreshes the employer feeds independently.

## Applications

- **Manual** opens an employer form and fills common fields and a résumé. Verify before submitting. Opening the plain listing link does not autofill.
- **Auto** lets you select individual direct forms or all eligible visible forms. Review the full list, including selections from other filters, then approve one batch. Keep the dashboard open. The queue tries one form at a time. Stop queue cancels remaining work. Already delivered data cannot be recalled.
- Supported form hosts are Greenhouse and Lever. Use only where permitted. Complex questions, consent, verification, cross-site actions and incomplete uploads can block submission. The extension cannot guarantee detection of every question or restriction. Check **Shortlist** for skipped forms and **Applications** for uncertain receipts. Check for a real confirmation before retrying.
- Use LinkedIn, Naukri and Wellfound directly. Their cards open portal searches. Use the pinned popup to track individual listings or enter a link manually. Each has a daily goal of ten. The daily totals reset at midnight IST. History remains in Chrome. Saving through the popup watches the current listing for a newly displayed success message for 30 minutes. Navigation ends the watch. There is no automated portal submission.
- Hybrid only checks explicit labels in the title, location or workplace metadata. For manual records include Hybrid in the listed location. Verify the Bengaluru option on multi-city postings.
- Only enter real information. Fill in the optional Introduction and Availability fields for your own email template. Review and edit it before reuse. Never pay to apply.

## Gmail

1. Choose **New Gmail application** or **Gmail draft** on a listing. Use the verified application address from the job posting. Edit the generated subject and body. Templates use your saved profile, company and role.
2. **Open Gmail draft** uses the signed-in Gmail web session. In the new compose tab click the pinned extension and choose Attach. It tries to match the recipient and subject and drop the current PDF into the editor. Check the actual attachment, upload completion and From address. If Gmail's layout blocks this, attach manually. Send yourself and mark the record sent. The compose URL may be retained in browser history.
3. **Send with PDF** is optional. It sends the edited message and PDF through Gmail API after a final confirmation. It requires the following one-time local setup. No passwords or client secrets belong in the extension.

### Optional send-only API setup

- Sign into Chrome with the intended Gmail account. Save that same email under Applicant details.
- Use your own [Google Cloud project](https://console.cloud.google.com/). Enable Gmail API, configure Google Auth Platform branding and audience, add your account as a test user if in testing, and enable the scopes `gmail.send` and `userinfo.email`. Public distribution of configured clients may require Google verification.
- In **Clients** create a **Chrome Extension** OAuth client. Use the exact extension ID shown under **Gmail settings**. A different install path can change the ID.
- Paste only the client ID into Gmail settings and download the configured manifest. Replace the installed manifest.json locally with that file. Do not commit the configured copy. Reload the extension, reopen the dashboard and select **Connect Gmail**. Review Google's permission screen. The dashboard checks the signed-in email. Sending alone does not require reading mail.
- Approved messages use Gmail's send endpoint. The log records Gmail acceptance, not recruiter delivery or selection. If delivery is uncertain, check Sent before retrying. Revoke access in Google Account settings when no longer needed.

## Optional portal checks

Enable the gmail.readonly scope in your Google project if needed. Select **Enable Gmail checks** and review the separate consent. This scope allows reading the entire mailbox. The extension requests up to 60 recent messages using a 14-day search for LinkedIn, Naukri and Wellfound. It reads matching messages in memory and stores parsed listings, dates and status changes locally. Checks run about hourly while Chrome runs. Turn checks off in the dashboard and revoke Google access separately to withdraw permissions.

Save a portal job **before** applying. A clear receipt subject with one tracked match can update its status. Alerts need a direct job link, a recognizable early-career title, company and Bengaluru location. Redirects, different templates or missing locations may be skipped. Treat email matches as hints. The From header alone cannot establish authenticity. Verify on the portal and correct the tracker when necessary.

## Excel

**Start Excel sync** creates a fresh dedicated workbook. The Daily progress sheet counts submissions by IST date and portal. Every tracker change regenerates the workbook from the local log, adding new records and updating statuses by listing ID. Use **Resume Excel sync** to select the last unchanged synced workbook after reopening. The background worker updates the file even with the dashboard closed. Chrome must be running with file access. If permission expires, close Excel and use Resume Excel sync. Stop Excel sync disconnects the file. External edits, file locks and existing unrelated workbooks are unsupported. Use **Export Excel** or **Export CSV** for independent snapshots.

Dates use IST. Drafts and unconfirmed attempts have no applied date. Update screening, assessment, interview, offer, rejection and withdrawal in the dashboard. Recognition of employer confirmation pages is best effort. Different posting URLs can represent the same vacancy.

## Privacy and development

The profile, PDF and tracker live in unencrypted local Chrome storage. Never commit them. The extension uses the active tab for explicitly invoked helpers, public board APIs for search, and optional Google identity for email and portal checks. Forms can save partial entries. No third-party AI service is called.

Edit core.js for employer lists, desk.js for templates and tracking, queue.js for batch selection, and style.css for the theme. Run `node checks.cjs` to test filtering and simulated application state. Reload the unpacked extension after editing. Bundled dependencies retain their original notices in [ExcelJS-LICENSE.txt](../ExcelJS-LICENSE.txt) and [PDFjs-LICENSE.txt](../PDFjs-LICENSE.txt).

### Filtering by experience

Enter your years of professional experience and save preferences. Use 0 for a fresher, 0.5 for six months. The board compares your experience with stated minimums and keeps its early-career focus. A range starting at zero qualifies. Review the full description because listing text can omit requirements or describe a preference.

Wellfound role searches opened from Job Desk automatically hide unsuitable rows when readable. Choose **Show all** to undo. To import on Wellfound open the extension and choose **Filter & import Wellfound jobs**. This filters the loaded rows using your saved preferences. Click **Show all** to undo. Run it again after loading more results or changing preferences. Reimport cards from earlier versions. Wellfound listings without a number need an internship or other explicit entry-level signal. Unverified Wellfound email leads stay out of recommendations. Saved jobs and application history are preserved.

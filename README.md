# Bengaluru Job Desk

A local Chrome extension for finding Bengaluru internships and early-career jobs, preparing applications and keeping a searchable Excel tracker. Dark by default, with a light theme switch.

## Install or update

1. Download the source from GitHub using **Code → Download ZIP** and extract it.
2. For a first install, enable Developer mode at `chrome://extensions`, select **Load unpacked** and choose the folder containing manifest.json.
3. For an update, export a backup first. Replace files **in the same installed folder** and click Reload on the extension. Keep the same folder and Chrome profile to retain local records. Avoid uninstalling. Reconfigure local OAuth if the manifest changes.
4. Pin Job desk. Save Applicant details, choose **Update résumé**, then **Preview PDF**. Use a PDF up to 4 MB. Replacing or removing it stops remaining queued applications. Check existing open forms separately.
5. Select **Find openings**. The dashboard refreshes public employer feeds daily while Chrome is running. Check unavailable boards and deadlines manually. These are title and location matches, not verified eligibility.

## Applications

- **Manual** opens an employer form and fills common fields and a résumé. Verify before submitting. Opening the plain listing link does not autofill.
- **Auto** lets you select individual direct forms or all eligible visible forms. Review the full list, including selections from other filters, then approve one batch. Keep the dashboard open. The queue tries one form at a time. Stop queue cancels remaining work. Already delivered data cannot be recalled.
- Supported form hosts are Greenhouse and Lever. Use only where permitted. Complex questions, consent, verification, cross-site actions and incomplete uploads can block submission. The extension cannot guarantee detection of every question or restriction. Check **Shortlist** for skipped forms and **Applications** for uncertain receipts. Check for a real confirmation before retrying.
- Use LinkedIn, Naukri and Wellfound directly. Their cards open portal searches. Use the pinned popup to track individual listings or enter a link manually. Each has a daily goal of ten. No portal scraping or automated portal submission.
- Hybrid only checks explicit labels in the title, location or workplace metadata. For manual records include Hybrid in the listed location. Verify the Bengaluru option on multi-city postings.
- Only enter real information. The example text is written for an ECE student applying to software positions. Review and edit it before reuse. Never pay to apply.

## Gmail

1. Choose **New Gmail application** or **Gmail draft** on a listing. Use the verified application address from the job posting. Edit the generated subject and body. Templates are local and role-dependent.
2. **Open Gmail draft** uses the signed-in Gmail web session. In the new compose tab click the pinned extension and choose Attach. It tries to match the recipient and subject and drop the current PDF into the editor. Check the actual attachment, upload completion and From address. If Gmail's layout blocks this, attach manually. Send yourself and mark the record sent. The compose URL may be retained in browser history.
3. **Send with PDF** is optional. It sends the edited message and PDF through Gmail API after a final confirmation. It requires the following one-time local setup. No passwords or client secrets belong in the extension.

### Optional send-only API setup

- Sign into Chrome with the intended Gmail account. Save that same email under Applicant details.
- Use your own [Google Cloud project](https://console.cloud.google.com/). Enable Gmail API, configure Google Auth Platform branding and audience, add your account as a test user if in testing, and enable the scopes `gmail.send` and `userinfo.email`. Public distribution of configured clients may require Google verification.
- In **Clients** create a **Chrome Extension** OAuth client. Use the exact extension ID shown under **Gmail settings**. A different install path can change the ID.
- Paste only the client ID into Gmail settings and download the configured manifest. Replace the installed manifest.json locally with that file. Do not commit the configured copy. Reload the extension, reopen the dashboard and select **Connect Gmail**. Review Google's permission screen. The dashboard checks the signed-in email. No inbox-reading permission is requested.
- Approved messages use Gmail's send endpoint. The log records Gmail acceptance, not recruiter delivery or selection. If delivery is uncertain, check Sent before retrying. Revoke access in Google Account settings when no longer needed.

## Excel

**Start Excel sync** creates a fresh dedicated workbook. Every tracker change regenerates the workbook from the local log, adding new records and updating statuses by listing ID. Use **Resume Excel sync** to select the last unchanged synced workbook after reopening. Keep one dashboard tab open. External edits, file locks and existing unrelated workbooks are unsupported. Use **Export Excel** or **Export CSV** for independent snapshots.

Dates use IST. Drafts and unconfirmed attempts have no applied date. Update screening, assessment, interview, offer, rejection and withdrawal in the dashboard. Recognition of employer confirmation pages is best effort. Different posting URLs can represent the same vacancy.

## Privacy and development

The profile, PDF and tracker live in unencrypted local Chrome storage. Never commit them. The extension uses the active tab for explicitly invoked helpers, public board APIs for search, and optional Google identity for direct email. Forms can save partial entries. No third-party AI service is called.

Edit core.js for employer lists, desk.js for templates and tracking, queue.js for batch selection, and style.css for the theme. Run `node checks.cjs` to test filtering and simulated application state. Reload the unpacked extension after editing. ExcelJS 4.4.0 is included under the MIT license in ExcelJS-LICENSE.txt.

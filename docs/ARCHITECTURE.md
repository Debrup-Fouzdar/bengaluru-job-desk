# From listing to receipt

~~~mermaid
flowchart TD
  A[Employer feeds] --> B[Service worker]
  C[Optional Gmail checks] --> B
  B --> D[Local jobs and application log]
  E[PDF text or chosen roles] --> F[Match and deduplicate]
  D --> F
  F --> G[Dashboard]
  G --> H[Approved queue]
  H --> I[Employer form]
  I --> J{Missing answer?}
  J -->|Yes| K[Ask on page]
  K -->|Continue| I
  J -->|No| L[Validate and attempt]
  L --> M[Check receipt]
  M -->|Confirmation| D
  G --> N[Excel export]
~~~

## Boundaries

| Files | Responsibility |
| --- | --- |
| portal.js, popup.js | Read visible search cards on request, check the portal domain and keep a bounded local list per portal. |
| core.js, discover.js | Normalize listing links, rank role families, filter pay, render portal columns. |
| worker.js, inbox.js | Fetch boards, schedule optional checks, match receipts and serialize application events. |
| desk.js, queue.js | Manage local records, export sheets and run a reviewed batch sequentially. |
| apply.js, receipt.js, popup.js | Inspect supported employer forms, prompt in a shadow root, observe submission and confirmation. |
| gmail.js, attach.js | Build MIME messages or assist with attaching a PDF in Gmail. |

## Matching trade-offs

PDF.js reads at most eight pages. The extension retains the uploaded PDF and saved skill tags locally. For example, React and JavaScript support Frontend, while a database tag also supports Backend. Users can override broad suggestions by entering their own terms. Text tags cannot establish proficiency or eligibility.

A ₹30,000 monthly Lever range endpoint becomes ₹3.6 lakh annually. An opening offering ₹4–7 LPA overlaps a ₹7–9 LPA preference at the boundary. Undisclosed pay never becomes zero. Check stipend duration independently.

A canonical URL removes tracking parameters. A second comparison strips common legal suffixes and location words from company and title. This can hide two distinct openings sharing a title. Different spellings can slip through. Preserve the tracker when updating, since it supplies the exclusion history.

## Why submission and confirmation are separate

The queue checks the current profile, PDF revision and job before filling. A short-lived grant in Chrome session storage ties work to the selected listing and tab. Missing answers pause the form for up to 15 minutes. Continue rechecks the form. Skip leaves it for review. Stop cancels remaining work. Consent and verification require manual attention.

A click can fail validation or lose its network response. The extension records an attempted submission as **Check receipt**. A matching confirmation page or user verification advances the record. A closed tab, redirect or unrecognized thank-you page can leave it uncertain. Inspect the employer portal before retrying. Application dates use IST and survive later status edits.

## Data handling

The dashboard runs locally without an application server. Chrome storage is unencrypted. Employers may save partially filled forms. Gmail checks use a separate read permission and parse a limited set of messages locally. A recognizable receipt subject and a unique listing ID or company and role match are required. Sender names and email templates can mislead this heuristic. Booking, replying and accepting invitations are outside this workflow.

Bundled dependencies include PDF.js 5.4.624 and ExcelJS 4.4.0. Their licenses are in the repository root. Keep configured manifests, personal PDFs, tokens and workbook exports out of commits.

# Reproduce the checks

Run from the repository root with a current Node.js environment.

~~~sh
node checks.cjs
~~~

This exercises synthetic employer feeds, city and seniority exclusions, hybrid labels, INR conversion, range boundaries, skill matching, equivalent listings, ambiguous email receipts, session cancellation and application dates.

## Chromium smoke test

Use Python 3 in a disposable virtual environment.

~~~sh
python -m pip install playwright
python -m playwright install chromium
python docs/smoke.py
python docs/portal_test.py
python docs/import_test.py
~~~

Set CHROMIUM to an existing Chromium executable to use that browser. The script loads the dashboard as a local page, mocks Chrome APIs and Gmail, and intercepts the example employer URL. It checks the theme, profile, replacement PDF, workbook export, attachment content, manual and automatic form behavior, verification and an unanswered start-date field. No credentials are needed.

The portal test intercepts all search page requests with synthetic cards. It exercises three portal parsers, four groups of ten, rejection of closed or out-of-city jobs, and replacement of an applied listing from the remaining results. Live page layouts may differ.

## Before relying on a release

1. Load the unpacked extension in a separate Chrome profile. Verify that the service worker starts, a refresh reports unavailable boards, and the popup opens the dashboard.
2. Try a text PDF and a scanned PDF. Check the suggested tags and the manual fallback. Replace the PDF and verify the prior tags clear.
3. Save a test listing, record a confirmed application and refresh. Check the portal column, exclusion from Matches and the date in Excel.
4. Use an authorized sandbox form to test cancellation, consent, slow uploads and confirmation redirects. Verify that an uncertain attempt stays out of the next queue.
5. If using Gmail, test with your own account. Confirm sending and read permissions separately and verify revocation.

The automated checks use fixtures. They cannot establish live OAuth, portal template coverage, employer acceptance or deliverability.

## Portal layout regression checks

The import test uses example cards modeled on Naukri Campus, a selected LinkedIn search result and multiple Wellfound roles under one employer. It runs the card reader, popup and dashboard with simulated browser messaging and storage. It checks that a Chennai role and a senior role stay out of Bengaluru recommendations. For an end-to-end check, load the extension in Chrome and confirm that one eligible listing from each portal appears with the right employer and location. Do not submit an application for a test.

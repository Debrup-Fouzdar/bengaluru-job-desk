# A 60-second product walkthrough

**0–15 seconds** · Open Preferences. Compare manual roles with the tags extracted from a sample PDF. Show how a salary boundary changes the matches.

**15–30 seconds** · Show the three portal columns. Mark a synthetic listing applied and explain why a second copy disappears from recommendations.

**30–45 seconds** · Use the simulated employer test to demonstrate a missing start date. Show the pause and explain why the user must supply that answer.

**45–60 seconds** · Show the Excel tracker. Explain what happens if a network request fails after clicking submit. Never send a real application for a demo.

## Project summary

Built a Manifest V3 Chrome extension that matches early-career roles across 25 configured employer feeds using local PDF extraction, salary filters and cross-source duplicate detection. Implemented a user-approved form queue with missing-answer prompts, receipt tracking and Excel export.

## Interview prompts

1. **Why keep two identifiers?** A posting URL is stable within a portal. Normalized company and title can bridge portals, with a risk of hiding distinct vacancies.
2. **What happens after a timeout?** Inspect the pending log before retrying. A missing receipt does not prove that the employer rejected the request.
3. **How do you avoid sending a stale résumé?** Bind approval to the current PDF revision and invalidate pending work when it changes.
4. **How would you measure matching quality?** Label a sample of openings, record false positives and missed roles, then compare precision and recall before changing rules.
5. **What would you change for wider distribution?** Review OAuth requirements, reduce mailbox access where possible and add controlled end-to-end fixtures for employer layout changes.

Development used AI assistance. The most useful demonstration is explaining the decisions, reproducing the tests and discussing where the automation can fail.

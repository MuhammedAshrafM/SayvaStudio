# Project Picker §04 Delete — Documentation Reconciliation

- **Date:** 2026-12-19
- **Scope:** Planning Document, Design Inventory, Design Handoff, and this note.
- **Repository baseline:** branch phase-1-design-system-foundation, HEAD 83aa4a2781ad8cca5fd5ca1bb5bb2abe06cb0a2e.

## Sources and authority

- Current design baseline: Sayva Web – Sayva Studio Screens3.html.
- Owner approval: the Owner explicitly approved Screens3 on 2026-12-19. This approval supersedes the export's embedded FOR OWNER REVIEW — NOT YET APPROVED status, which is stale. Screens3 was not modified.
- Owner decisions: phase-2-lifecycle-final-decision-resolution-report (2).md (2026-11-21); authoritative for lifecycle decisions.
- Audit evidence: phase-2-picker-04-design-reconciliation-review.md (2026-12-05). The review audited Screens2; its findings were checked against the current Screens3 baseline.

The documentation records the approved hard Delete: the row action follows Duplicate; the destructive SyDialog uses the approved exact copy; open Create or Duplicate drawers are replaced first; late results are handled according to U5 and U16; and the Picker has no Save UI under LC-2. The review's drawer-replacement, trace-ID, Save/Archive, retry, focus-fallback, and server-result findings are reconciled to the current baseline and report. Archive is outside Phase 2 and is reconsidered in Phase 3 under LC-10; U2's impact-preview gate applies before Projects can own Languages. Delete implementation still awaits separate authorization.

## Reconciliation and unresolved source wording

The Planning Document now records the approved row order, dialog states and exact copy, read-before-remove behavior, focus rules, live announcements, narrow-window disabled reason, dialog wrapping rule, and server-result handling. The Inventory recipe and screen 17 entry and the Handoff row now describe the same approved specification. Stale claims that Delete, Save, or Archive remain undecided have been corrected in those authorized documents.

One source-text discrepancy remains unresolved. Screens3 L10 says a late failure moves focus to the affected row's Retry when focus remains inside that row or focus has been lost. The same lost-focus Retry wording appears in Screens3's open-item list, which marks that fallback for checking against the report. The authoritative Final Decision Resolution Report remains the decision source: U5-C limits Retry focus movement to when focus remains inside the affected row; U5 item 4's lost-focus next-target rule applies to late deleted and not-here outcomes. The documentation follows the report, and the discrepancy is not resolved in Screens3, which remains unchanged.

For last-row success, focus goes to the header's New Project (U12); if that target is unavailable, the Picker h1 is programmatically focusable with tabIndex=-1 and is not a Tab stop (U16). When a following row exists but its Delete target is unavailable, its Open is the approved fallback.

## Verification gaps retained

No screen-reader or browser verification is claimed. The report's open items remain:

- **V-1:** no real screen-reader pass, including potentially close announcements.
- **V-2:** rendered SyDialog width and long-name wrapping are unverified; exact classes still need browser verification.
- **V-3:** usability of an open Delete dialog after narrowing below 900px is unverified.
- **V-4:** the repository does not establish the full scope of AC14.
- **V-5:** U5 item 6 relies on code reading; a request never sent before the browser closes does not reach the server.

These are verification gaps, not unresolved Owner decisions and not a claim that testing occurred.

## Documentation validation

- Inventory JSON parsing with PowerShell ConvertFrom-Json: passed; the file was not rewritten or formatted.
- git diff --check: passed.

These checks cover JSON syntax and diff whitespace only. No browser or screen-reader verification was performed; the checks do not close V-1 through V-5.

## Scope and preservation

This follow-up changes only the authorized planning document, design inventory, design handoff, and this note. The Inventory's pre-existing Workspace Entry addition and the pre-existing README and Workspace Entry commission/design changes are preserved and were not changed by this follow-up. The source export, ADRs, roadmap, code, tests, and other files were not edited.

## Update — 2026-12-25

The text above records the state on 2026-12-19 and is kept as written, apart from removing local folder paths from the three source names. Since then Delete was separately authorized and implemented, and the Owner approved V-2 and V-3. Current status is in [the Phase 2 closure record](./phase-2-closure.md).

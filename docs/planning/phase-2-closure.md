# Phase 2 — Project Management: Closure Record

**Status:** **CLOSED** — Frozen/Complete as of 2026-12-25, merged into `main` as `cb041b9`. See the [Merge record](#merge-record).
**Prepared and closed:** 2026-12-25
**Authority:** the Owner's Phase 2 Final Closure authorization (2026-12-25) and the Owner decisions listed under [Owner decisions](#owner-decisions-in-this-closure)

## Contents

- [What Phase 2 delivers](#what-phase-2-delivers)
- [Acceptance checklist](#acceptance-checklist)
- [Lifecycle decisions LC-1 to LC-11](#lifecycle-decisions-lc-1-to-lc-11)
- [Verification gates V-1 to V-5](#verification-gates-v-1-to-v-5)
- [Defect found and fixed during closure](#defect-found-and-fixed-during-closure)
- [Final verification results](#final-verification-results)
- [Owner decisions in this closure](#owner-decisions-in-this-closure)
- [Accepted limitations and open items](#accepted-limitations-and-open-items)
- [Merge record](#merge-record)

---

## What Phase 2 delivers

From the Project Picker an author can open, create, duplicate and delete a Project. Each Project is one `.sayva` file. Create leads straight into the temporary Workspace Entry, which shows the Project's name and its zero-Language state. Every Command that writes does so atomically, and there is no separate Save control (LC-2). Archive is not part of this phase (LC-10).

## Acceptance checklist

| Criterion | Source | Result | Evidence |
|---|---|---|---|
| Unit tests on Project invariants: Name required, SchemaVersion compatible | Roadmap, Phase 2, criterion 1 | **Passed** | Domain suite, 48 tests |
| Integration test: create → save → reopen against the real filesystem | Roadmap, Phase 2, criterion 2 | **Passed** | Infrastructure suite, 116 tests |
| Manual: create / open / duplicate / delete through the UI | Roadmap, Phase 2, criterion 3, as amended by LC-10 | **Passed** | Real-browser lifecycle run, 35 of 35 checks |
| Freeze point: created, opened, saved, duplicated and deleted end to end | Roadmap, Phase 2, as read by LC-2 and LC-11 | **Passed** | Same run; each result was compared with the files on disk |
| Delete implemented and verified | LC-11; the accepted Delete plan | **Passed** | 119 Delete tests; the same run; V-1 below |
| Lifecycle documentation authored | LC-11 | **Passed** | ADR-003 SR-10 and SR-11, ADR-004 WS-06, ADR-005, the Roadmap, the Picker design |
| §04 re-exported, and the inventory and handoff reconciled | LC-11 | **Passed** | The Screens3 export the Owner approved 2026-12-19; the [reconciliation note](./phase-2-picker-04-design-reconciliation-note.md) |
| AC14, absence states | Design handoff audit | **Passed**, scoped by the Owner | V-4 below |
| Definition of Done | [definition-of-done.md](./definition-of-done.md) | **Passed** | The pull request's own checklist; CI in the merge record |

## Lifecycle decisions LC-1 to LC-11

| Decision | Status |
|---|---|
| LC-1 A Project may be deleted from any lifecycle state | Implemented; Delete does not look at the state |
| LC-2 "Saved" is each Command's atomic write | Implemented; no Save control exists |
| LC-3 `saveProjectUseCase` stays unexposed | Held; no action or screen calls it |
| LC-4 Hard delete | Implemented |
| LC-5 R20's soft delete does not apply to Project | Recorded in ADR-004 WS-06 |
| LC-6 `Delete` is the third text-labelled row action | Implemented |
| LC-7 A Project must be readable before it is deleted | Implemented |
| LC-8 Delete's design, with U1–U17 and K-1–K-13 | Implemented as specified in the [Picker design](./phase-2-project-picker-design.md) §7 |
| LC-9 Deleting at a root that is a file fails at the root | Implemented |
| LC-10 Archive is not part of Phase 2 | Held; no Archive code or control |
| LC-11 The freeze reading | Met |

## Verification gates V-1 to V-5

| Gate | Result |
|---|---|
| **V-1** Real screen-reader pass | **Passed 2026-12-25**, with one gap the Owner accepted (below) |
| **V-2** Dialog width and long names | **Approved by the Owner 2026-12-25** |
| **V-3** Narrowing below 900px while the dialog is open | **Approved by the Owner 2026-12-25** |
| **V-4** AC14's scope | **Passed 2026-12-25**, scoped by the Owner to the states that can occur |
| **V-5** U5 item 6 | **Accepted limitation** |

### V-1 — screen reader

**Environment:** NVDA 2026.3.3 (portable), Google Chrome 159.0.8154.108, Windows 11 Pro, the production build on Next.js 16.5.3.
**Method:** NVDA ran against a visible Chrome window that had the system's focus. A script pressed the page's keys (Tab, Enter, Escape). The results below are what NVDA's own speech log says it spoke, not the page's markup. NVDA's own commands, such as reading line by line, were not used.

| Scenario | What NVDA said |
|---|---|
| Tab through a row | "Open, button", "Duplicate, button", "Delete, button" |
| Dialog opens | "Delete Project?", then the impact text with the Project's name, then both buttons |
| `Escape`, and `Cancel` | "Delete, button": focus was back on the row |
| Success with the dialog open (Case A) | "busy", the next row's "Delete, button", "Deleted Alpha Curriculum" |
| `Escape` while deleting, late success (Case B) | "Delete, button, busy", then the next row's "Delete, button", "Deleted Bravo Pilot" |
| Late success after focus moved elsewhere | "Deleted Charlie Foundations" only; focus was not moved |
| Late success while another row's Duplicate drawer is open | "Deleted Delta Reference" only; the drawer kept focus, and closing it repeated nothing |
| Not here, dialog open | "Can't find that project" and the next row's "Delete, button" |
| Can't read, then a retry that fails again | "Can't delete the project", the location and the trace ID, each time with a new trace ID |
| Retry once the file is readable | "Deleted Foxtrot Survey" and the next row's "Delete, button" |
| Late failure after the dialog was closed | "Retry, button" only. **See the gap below** |
| Page opened below 900px | "button, unavailable, Delete, Deleting a project needs a window at least 900px wide" |
| Narrowed while the dialog is open, then `Escape` | "Open, button": focus was on the same row's `Open` |
| Last Project deleted | "Deleted Hotel Archive", then "New Project, button" |

Every result announcement was spoken exactly once, and none was cut off. The page always moves focus before it announces. NVDA chose its own order in three cases (not here, the successful retry, the last Project) and spoke the announcement first; both parts were still heard in full.

**The gap.** When a failure arrives after the dialog was closed, the row shows the whole error and focus moves to its `Retry`, as U5-C and K-7 specify. NVDA then says only "Retry, button" and not what failed. This comes from the frozen `SyStateBlock`, which puts focus inside its own alert. Open's row error uses the same block; it was not tested with a screen reader. The Owner accepted this on 2026-12-25 as a recorded limitation, with the fix as separate follow-up work. That work has since been done: see [Accepted limitations and open items](#accepted-limitations-and-open-items).

### V-2 — dialog width and long names

Checked at 480×800 with a 218-character unbroken name and the dialog open: 16px padding, nothing clipped, no horizontal scrolling, and the full content and both buttons visible. The edge-to-edge dialog and the absence of a scrim are accepted.

### V-3 — narrowing while the dialog is open

The dialog stays usable. `Cancel` or `Escape` moves focus to the same row's `Open`, or to the Picker's heading if that is gone. A successful Delete still follows U16.

### V-4 — AC14

AC14 asks every collection to show all six `SyStateBlock` variants correctly, and names what fails: "A blank pane, a bare spinner, or an error without a trace ID and a retry." The Owner ruled on 2026-12-25 that Phase 2 is measured on the states that can occur.

| State | Applies | Evidence, in a real browser |
|---|---|---|
| `loading` | Yes | The Picker's streamed page starts with a named loading state, and so does the Workspace Entry's |
| `first-run` | Yes | Shown after the last Project is deleted |
| `error` | Yes | List, row, Create, Duplicate, Delete and Workspace Entry: each shows the location, a trace ID and a way to retry. In the Delete dialog the confirm button is the retry (U9a) |
| `filtered-empty` | Not applicable | There are no filters (Picker design §6) |
| `no-permission` | Not applicable | There is no authentication in v1 (Picker design §6) |
| `offline` | Not applicable | The filesystem is local (Picker design §6) |

### V-5 — a request that was never sent

**U5 item 6** rests on reading the code. A request never sent, because the browser closed first, never reaches the server. Recorded limitation.

## Defect found and fixed during closure

**What happened.** On the production build, a successful Delete sometimes left its dialog open and busy with the Project still listed, although the file was gone. A successful Duplicate sometimes did not show the copy. Both lasted until something else redrew the page. It happened in 11 of 100 operations. The development build and the test suites, which replace the router, had not shown it.

**Cause.** A React bug, not the Picker's code: an update that finishes loading during a render could lose its wake-up ([React issue 35821](https://github.com/facebook/react/issues/35821), fixed by [pull request 36134](https://github.com/facebook/react/pull/36134)). Next.js 16.2.12 bundles a React build from before that fix. Applying only that fix to the served script, with nothing else changed, gave 0 failures in 100.

**Fix.** Next.js 16.2.12 → 16.5.3, approved by the Owner on 2026-12-25. On the upgraded build, 0 of 200 operations failed. No Picker code changed. The upgrade also clears the 16 security advisories published against 16.2.12, one of them remote code execution on Windows-hosted servers; none was published against 16.5.3 on 2026-12-25.

**Watch.** [React issue 38035](https://github.com/facebook/react/issues/38035), a different stuck-update report against newer React builds, was open on 2026-12-25. It did not appear in the 200 operations.

## Final verification results

Run on 2026-12-25 on the final code, after the upgrade.

| Check | Result |
|---|---|
| Workspace tests | 1,420 passed: Domain 48, Application 118, Infrastructure 116, Design System 652, Studio 486 |
| Picker tests / Delete tests | 411 passed / 119 passed, with automated accessibility checks on the Delete dialog open, busy and failed |
| Lint, type checks, `tsc -b` | Passed |
| Format, dependency rules, `git diff --check` | Passed; 204 modules, 0 violations |
| Production build | Passed, 6 of 6 packages |
| Mutation checks on the Picker | 45 of 46 deliberate breakages caught, M8 included. The other, S1, removes a guard that a second guard duplicates, so nothing can observe it |
| Real-browser lifecycle | 35 of 35 checks, no page errors |
| Real-browser error and loading states | 5 of 5 checks |
| Repeated Duplicate and Delete | 0 of 200 failed |

## Owner decisions in this closure

All on 2026-12-25:

1. The Delete follow-up implementation, Case A, Case B with its focus-ownership reading, the in-dialog not-here, V-2 and V-3 are approved.
2. V-4: Phase 2 is measured on the absence states that can occur.
3. Next.js is upgraded to 16.5.3.
4. V-1 closes as passed, with the late-failure gap recorded as an accepted limitation.
5. Phase 2 is merged into `main` together with Phases 0 and 1, which had not been merged before.

## Accepted limitations and open items

- **Late failure and screen readers.** The V-1 gap above. Follow-up: have the error block's `Retry` read out the error it belongs to, in the design system.
  - **Changed after this closure, approved by the Owner 2026-12-25.** An error is announced by its action or as an alert, never both:
    - Its action takes focus as it appears: the error's heading, line and trace ID are that action's accessible description, and the block is not an alert.
    - Its action does not take focus: the block is the alert, as before, and the action has no description.

    This narrows "errors are assertive" wherever the Phase 2 designs cite `SyStateBlock` for it. `SyButton` now keeps a description its caller gives it, which it used to drop.
  - **Cause.** NVDA skips an alert that focus is already inside. Every error that hands `Retry` focus was affected, not only the late Delete failure: Open's row error, the list error after a Retry, the Create and Duplicate drawers, and the Workspace Entry.
  - **Heard with NVDA on 2026-12-25.** NVDA 2026.3.3 (portable), Chrome 159.0.8154.108, production build, from NVDA's own speech log. "Full" is the heading, the location and the trace ID. The middle column is the first version of this change, which kept the alert; its repeats are why the alert was removed.

    | Error that takes focus | Before | Described, still an alert | Described, not an alert (now) |
    |---|---|---|---|
    | Row: Open failed | "Retry, button" only, 4 of 4 | Full, once, 5 of 5 | Full, once, 5 of 5 |
    | Row: late Delete failure | "Retry, button" only, 1 of 1 | Full, once, 5 of 5 | Full, once, 5 of 5 |
    | Create drawer | "Retry, button" only, 1 of 1 | Full, once, 5 of 5 | Full, once, 5 of 5 |
    | Duplicate drawer | "Retry, button" only, 1 of 1 | Full, once, 5 of 5 | Full, once, 5 of 5 |
    | List, after a Retry | "Retry, button" only, 8 of 9; full, as the alert, 1 of 9 | Full, once, 11 of 13; three times, 2 of 13 | Full, once, 21 of 21 |
    | Workspace Entry, after a Retry | "Retry, button" only, 4 of 4 | Full, once, 4 of 5; three times, 1 of 5 | Full, once, 13 of 13 |
    | Workspace Entry, arriving from Open | Not run | Full, once, 5 of 5 | Full, once, 5 of 5 |

    A late Delete failure that finds focus elsewhere is read once, as the alert (4 of 4). Pressing `Retry` on an error that was there on page load does not read that error again (4 of 4).
  - **The Workspace Entry's heading, heard twice on arrival from Open.** The main landmark carried the same name (WE-A2). The Owner approved removing that name on 2026-12-25.
  - **Not tested:** JAWS, Narrator and VoiceOver.
  - **Closed 2026-12-26.** The final evidence for this follow-up is in [its own closure record](./error-announcement-closure.md).
- **V-5**, above.
- **Repeated button names.** Each row's buttons are named only `Open`, `Duplicate` and `Delete`. ADR-005 leaves open whether they need more.
- **`saveProjectUseCase`'s comment** is misleading under LC-2 (LC-3). Correcting it needs its own authorization.
- **A missing source.** The attachment `Pasted markdown(20261221-104701).md` was not available, so nothing here was reconciled against it. The Owner's 2026-12-25 authorization is the authority used instead.
- **`Created → Active`** still has no trigger. Nothing in this phase depends on it.
- **Carried to Phase 3:** reconsidering Archive (LC-10), and the gate on Project delete's impact preview before a Project can own Languages (U2).

**Next planning milestone:** Phase 3 — Language Management. It has not started, and this record does not authorize it.

## Merge record

| | |
|---|---|
| Pull request | [MuhammedAshrafM/SayvaStudio#2](https://github.com/MuhammedAshrafM/SayvaStudio/pull/2), Phases 0, 1 and 2 |
| Merge commit | `cb041b950622bb2a5e8964d3a7fb36a5720378aa`, into `main` |
| Merged | 2026-12-25 |
| Closure commits | `86754bd` Next.js upgrade, `493a47b` Picker lifecycle, `116cd51` documents |
| CI on the pull request | [Passed](https://github.com/MuhammedAshrafM/SayvaStudio/actions/runs/51810409722) |
| CI on `main` after the merge | [Passed](https://github.com/MuhammedAshrafM/SayvaStudio/actions/runs/51810740884) |

This record's closing edit was made after that merge, so it reaches `main` in a later, documents-only pull request.

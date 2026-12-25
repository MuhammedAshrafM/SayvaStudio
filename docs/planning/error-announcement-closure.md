# Error Announcement Contract — Closure Record

**Status:** **CLOSED** 2026-12-26. Every gate below passed on the final code and the final export.
**Scope:** how `SyStateBlock` errors are announced, and the Workspace Entry's landmark name. Nothing else. This record neither closes nor reopens Phase 2.
**Authority:** the Owner's approvals of 2026-12-25 (`Retry` is described by its error; an error that takes focus is not an alert as well; the Workspace Entry's landmark has no name) and of 2026-12-26 (reconciling the design export).

## The contract

> An error is announced once: by its action, described by the heading, line and trace ID, when that action takes focus; otherwise as an assertive live region.

Canonical source: `Sayva Studio Design System.dc.html`, `SyStateBlock`. Exported to [the inventory](../design-system/sayva-studio-design-inventory.json) and [the handoff](../design-system/SAYVA_STUDIO_DESIGN_HANDOFF.md). The general rule A16 carries the same exception.

## Problem and cause

A late Delete failure in the Project Picker was heard with NVDA as "Retry, button" only, not what failed or where. NVDA skips an alert that focus is already inside, and `SyStateBlock` moved focus to `Retry` inside its own alert. Every error that hands `Retry` focus was affected.

**Why an error that takes focus is no longer an alert.** Describing `Retry` fixed the silence but left two ways of announcing the same error, and NVDA sometimes used both, reading it up to three times.

**Why an error that takes no focus still is.** Nothing else would announce it. Its `Retry` stays undescribed, or an author who tabs there would hear all of it again.

## What changed

| Part | Change |
|---|---|
| `SyStateBlock` | An error whose action takes focus as it appears has no `alert` role and no name; its heading, line and trace ID are the action's accessible description. Any other error is the alert, with its action undescribed. This is settled when the block appears, so pressing `Retry` on an error already shown does not read it again. No prop was added or changed |
| `SyButton` | Keeps an `aria-describedby` its caller passes, which it used to drop. A disabled button's reason is read in addition to it, never instead of it |
| Workspace Entry | Its one `main` landmark has no accessible name. Headings, tab title, focus and appearance are unchanged |

**Callers affected, without changes to their code:** the Picker's list error, Open's row error, a late Delete failure, the Create and Duplicate drawers, and the Workspace Entry's error.

## The repeated heading on arrival (WE-A2)

NVDA says a named landmark's name when focus moves into it. The Workspace Entry's landmark was named after the heading that focus landed on, or that `Retry` was described by, so the heading was heard again. §04.1 required that name, so removing it was an amendment and not a fix within the contract.

| Arriving at the Workspace Entry | Heading heard before, 2026-12-25 | Final build, 2026-12-26 |
|---|---|---|
| Error, from Open | 2 times, 6 of 6 | **Once, 6 of 6** |
| Error, after a Retry that failed | Once, 4 of 4 | Once, 5 of 5 |
| Project opened, from Open | 3 times, 6 of 6 | 2 times, 6 of 6 |
| Project opened, after a Retry | 3 times, 5 of 5 | 2 times, 5 of 5 |

**Regression evidence.** The tests check that there is exactly one `main`, that it has no name, and that nothing around what takes focus carries one. Five deliberate breakages (a name on the error state, a name on the opened state, a name by reference, a named wrapper, no landmark) each fail them. Chrome's accessibility tree shows `main` without a name in both states.

## NVDA results on the final build

2026-12-26, NVDA 2026.3.3 (portable, official release, checksum verified), Chrome 159.0.8154.108, production build, from NVDA's own speech log. "Full" is the heading, the location and the trace ID.

| Case | Heard |
|---|---|
| Row: Open failed | Full, once, 4 of 4 |
| Row: late Delete failure, focus on the row | Full, once, 4 of 4 |
| List, after a Retry that failed | Full, once, 5 of 5 |
| Create drawer | Full, once, 4 of 4 |
| Duplicate drawer | Full, once, 4 of 4 |
| Workspace Entry, after a Retry that failed | Full, once, 5 of 5 |
| Workspace Entry, arriving from Open | Full, once, 6 of 6 |
| Row: late Delete failure, focus elsewhere | Full, once, as the alert, 2 of 2 |
| List: `Retry` pressed, answer still pending | Nothing repeated, 2 of 2 |

The runs before and after each earlier change are in [the Phase 2 closure record](./phase-2-closure.md#accepted-limitations-and-open-items).

## Gates

All run on 2026-12-26, on the final code, after the export.

| Gate | Result |
|---|---|
| Canonical wording in Claude Design | Updated in the Design System, the Handoff Audit, and Screens §04 and §04.1 |
| Export into `docs/design-system` | Byte-identical to the project's files; all 93 tokens unchanged; the generator changed nothing |
| Automated tests | 1,447 passed: Domain 48, Application 118, Infrastructure 116, Design System 669, Studio 496 |
| Lint, types, formatting, dependency rules, production build | Passed |
| Deliberate breakages | 19 of 19 caught: 14 in the components, 5 in the landmark |
| Chrome, production build | 11 of 11 scenarios. In an earlier run, started together with another browser check, "Open failed" timed out once; it has passed every attempt since, more than 60, and the cause was not found |
| NVDA, production build | As above |

**The export had drifted.** On 2026-12-19 the approved Delete specification was written into this repository's handoff and inventory without reaching the project's own copies, and the project's inventory held a Duplicate amendment that this repository lacked. A verbatim export would have deleted the Delete specification here. With the Owner's approval, both were put into the project's files first, then exported. The Delete specification is unchanged by it.

## Known limitations

- **An opened Project's name is heard twice.** Besides the focused heading, the new page title is announced, most likely by Next.js, which offers no setting for it. Accepted by the Owner on 2026-12-25.
- **Not tested:** JAWS, Narrator and VoiceOver.
- **`Sayva Studio Screens.html`**, a bundled copy inside the Claude Design project, was already out of date (it has no Delete design) and still has the old wording. The `.dc.html` document is the source.

## Changed files

| Area | Files |
|---|---|
| `packages/design-system/src/primitives` | `state-block/state-block.tsx`, `.test.tsx`, `.stories.tsx` · `button/button.tsx`, `.test.tsx` |
| `packages/design-system` | `design-manifest.json` |
| `apps/studio/src/workspace-entry` | `workspace-entry.tsx`, `.test.tsx` |
| `apps/studio/src/project-picker` | `project-picker.tsx` (one comment) · `project-picker`, `create-project`, `delete-project` and `duplicate-project` `.test.tsx` |
| `docs/design-system` | `README.md`, `SAYVA_STUDIO_DESIGN_HANDOFF.md`, `sayva-studio-design-inventory.json` |
| `docs/planning` | this record · `phase-2-closure.md` · `phase-2-project-picker-design.md` · `phase-2-workspace-entry-design.md` |

**Commit:** `2176659` holds the code, its tests and the manifest. The documentation follows in the commit that adds this record.

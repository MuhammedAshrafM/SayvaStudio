# Project Picker — Design

**Status:** Canonical as `Sayva Studio Screens.dc.html` **§04**, status `specified-not-drawn` · answers [the commission](./phase-2-project-picker-design-commission.md) · amended 2026-09-24 for readiness rulings RB-2 to RB-6, 2026-09-28 for the future-`updatedAt` rule, and 2026-09-29 for the Create Project decision closure (B1–B15), and 2026-10-03 for the Open decisions (OD-1 to OD-8, [ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md)), and 2026-11-12 for the Duplicate Project closure (§7, states D1–D10)
**Governed by:** [ADR-004](../adr/ADR-004-project-management-is-pre-shell.md) — the surface sits before `SyAppShell`
**Authored:** 2026-09-14, on the design owner's instruction to execute the commission
**Reconciled:** 2026-12-19 against the Owner-approved Screens3 baseline and authoritative lifecycle decision-resolution report.

> **Authority note.** This document was approved at `8d0deb6` and authored into the Claude Design project as `Sayva Studio Screens.dc.html` §04 at `556fc99`. The screen remains specified-not-drawn. The Owner-approved Screens3 export is the current working design baseline; the Phase 2 Lifecycle Final Decision-Resolution Report is authoritative for Owner decisions. If wording in Screens3 differs from an approved report decision, the report governs this planning record and the discrepancy is identified below; the source export is not changed.

> **Current baseline approval (2026-12-19).** The Owner explicitly approved the export `Sayva Web – Sayva Studio Screens3.html` as the current working baseline. That approval supersedes its embedded `FOR OWNER REVIEW — NOT YET APPROVED` label, which is stale. The approved baseline is reconciled here against the Phase 2 Lifecycle Final Decision-Resolution Report; the source export is unchanged.

---

## Contents

- [Three contract findings that shaped this design](#three-contract-findings-that-shaped-this-design)
- [The workspace recipe](#the-workspace-recipe)
- [Decisions, sections 2–12](#decisions-sections-212)
- [New component contracts required](#new-component-contracts-required)
- [Blocked dependencies](#blocked-dependencies)
- [Phase 3 amendment — refusals, unfinished copies and an unavailable Delete](#phase-3-amendment--refusals-unfinished-copies-and-an-unavailable-delete)

---

## Three contract findings that shaped this design

Read before the decisions — each one closed off an option that looked obvious.

**① `SyStatusBadge` cannot show a Project's lifecycle state.** Its contracted states are the *editorial* lifecycle — `Draft`, `In Review`, `Changes Requested`, `Approved`, `Published`, `Deprecated`, plus stale and blocked modifiers. A Project's states are `Created`, `Active`, `Archived`, `Deleted`. Not one overlaps. Showing a Project state would require extending a frozen contract.

**② `SyEntityRef` cannot be the row.** Its anatomy is `type glyph · ID · name · state` and its accessibility rule is *"Accessible name = type + name + ID; never a bare ID link."* All three of those parts are unavailable here: the type glyph needs an icon set (**D6**, open), the ID is a UUID that is not author-facing, and the state is finding ①.

**③ `SyDialog` cannot be the create surface.** Its purpose is *"Blocking decisions only"* and the overlay selection rule assigns it *"A decision that must not be missed."* Creating a Project is neither.

---

## The workspace recipe

All 21 contracted fields, in the design's own shape.

| Field | Value |
|---|---|
| `id` | `project-picker` |
| `name` | Project Picker |
| **`entity`** | `PROJECT` (many) |
| **`template`** | **None of L1–L7.** The seven templates are shell templates; this surface precedes the shell (ADR-004 WS-01). Recorded as `pre-shell`, a new template class of one. |
| **`status`** | `proposed` — not `canonical-drawn`. No screen has been drawn. |
| **`source`** | This document, answering `phase-2-project-picker-design-commission.md` under ADR-004. |
| **`url`** | The application root. **Adds no entry to the canonical URL contract**, and is not the missing twelfth route of recorded discrepancy #4. See §11. Opening navigates to `/workspace/{projectId}`, the temporary pre-shell workspace URL and the one exception to §11's no Project id in a URL. It also adds no entry to the URL contract and is **not** the missing twelfth route (OD-1). |
| **`goal`** | Get the author into the workspace they mean to work in, or into a new one, without asking them anything the filesystem already knows. |
| **`layout`** | One column at every breakpoint. No rail, no scope bar, no sidebar, no inspector. Header, then list, then nothing. The column does not grow without bound — see §8 for the one value this design cannot set. |
| **`scope`** | **None.** No scope bar (WS-02). Nothing here is language-scoped: the surface exists precisely because no workspace is open yet. |
| **`appBar`** | A screen-local header: the product name, the workspace-root line (§12), and the single primary action `New Project`. The header, `New Project` included, is present in every state: with the list, and in first-run, loading and error (B15). *Since 2026-12-29 the button is disabled, with the cause beside it, where the workspace can't safely take a new Project ([ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md) WL-09).* The workspace-root line reads **"Studio is looking in {root}"** — the sentence the first-run line already begins with, so the states repeat the header rather than paraphrase it (RB-4). **Not `SyEntityHeader`** — that is one of the twelve patterns D1 deferred, and this header needs none of what it provides. |
| **`columns`** | `name` · `updatedAt`. Two, deliberately. Not `id` (a UUID is not author-facing), not `schemaVersion` (an implementation detail, surfaced only when it blocks an open), not `state` (finding ①, and every Project in this phase is `Created` because `Created → Active` has no trigger). `updatedAt` is shown as compact relative time — see §5 (RB-3). |
| **`filters`** | **None.** |
| **`savedViews`** | **None.** Saved views are named URLs, and this surface has no route state to name. |
| **`selection`** | **None.** Selection exists to enable bulk action; there is none. |
| **`bulkActions`** | **None.** |
| **`inspector`** | **None.** `SyInspector` is a deferred pattern, and a Project has six fields, two of which are shown. |
| **`queues`** | **None.** Nothing here hands a cursor to anything. |
| **`jobs`** | **None.** Create, open, duplicate and Delete are each a single small file operation. Delete's server operation and result handling continue if its dialog closes or the author navigates away; a vanished Picker is not updated (U5 item 6). |
| **`states`** | `first-run` · `loading` · `error`, plus `error` in the `inline row` variant per bad file, and in the `panel` size inside the Create drawer when a write fails (§3, B2) and inside the Duplicate drawer when the source cannot be read or the copy cannot be written (§7, D7, D8). Three of `SyStateBlock`'s six — see §6 for why the other three are excluded rather than forgotten. Loading is named **"Studio is looking in {root}"** (RB-5). First-run's `New Project` action is deferred to the Create slice (RB-6). The error state's trace ID is **per occurrence** (RB-2) — see §6. |
| **`responsive`** | One column at all four breakpoints. At `bp.sm`, `New Project`, `Duplicate` and `Delete` are disabled with their stated reasons. Delete's reason is **"Deleting a project needs a window at least 900px wide."**; one shared, assistive-technology-hidden line appears above the list after Duplicate's (§8, U13, K-6). |
| **`components`** | `SyButton` · `SyField` · `SyDrawer` · `SyStateBlock` · `SyDialog`. Five contracted primitives, no patterns. |
| **`screenSpecific`** | Picker copy, including the Delete dialog and result messages; row-action order and focus rules (§5, §7, §10) · the two-column row content · workspace-root line · `updatedAt` presentation (§5) · the `N` shortcut, deferred to a later slice (§10, B8). |

---

## Decisions, sections 2–12

### §2 — Entry and exit

**Entry.** The picker is the application's entry state whenever no Project is open.

**Exit.** Opening a Project ends the picker: it hands the opened `ProjectId` to the application shell and relinquishes the surface. **The picker's responsibility ends there.**

> **Temporary pre-shell boundary (OD-3, OD-2; [ADR-004](../adr/ADR-004-project-management-is-pre-shell.md) WS-05).** Until the shell exists, opening navigates to `/workspace/{projectId}` (§11), which shows a temporary pre-shell **Workspace Entry** — not `SyAppShell`, and replaced by the shell when the shell is designed and built. It shows the opened Project's name. A Project with zero Languages is valid ([ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-06), and the Workspace Entry supports that state. It uses no `SyScopeBar`, rail icons, pane persistence, `SyCollection`, shell routes or lifecycle display, and it neither creates nor lists Languages. Its design is commissioned in [the Workspace Entry design commission](./phase-2-workspace-entry-design-commission.md) and is not defined here.

**Where opening lands — outside this design.** A Project may have zero Languages, and in this phase always does. The shell must therefore provide an appropriate zero-Language entry state.

That is a **separate shell design concern**, belonging to whoever designs `SyAppShell` in the phase that builds it. This design does not define it, does not assume any particular form for it, and creates no shell contract. `SyAppShell` is untouched.

**Returning to the picker.** By navigating to the application root. No control is added inside the shell — `SyAppShell` has no "close workspace" affordance and this design does not give it one. Nor is one added inside the temporary Workspace Entry (OD-3): no Back to Projects button, link, menu item or keyboard shortcut.

**Automatic reopen — no.** Reopening the last Project requires persisted per-user state, and no canonical source defines a store for it. (`SyAppShell`'s *"persisted per user"* covers pane sizes, inside the shell.) Instead the picker orders by `updatedAt` descending, so the most recently edited Project is first — the same benefit from data that already exists.

**Following a URL is not reopening (OD-4).** Entering the application root always shows the picker, and no last-opened Project is remembered. A workspace URL always opens the Project it identifies, however it is reached — a refresh, history, a bookmark, a copied URL, or the browser restoring its tabs — and each browser tab identifies its own Project through its own URL (ADR-005 OP-03, OP-04).

**Exit confirmation — none.** Every Command performs an atomic write; there is no separate Save operation or user-triggered Save UI on the Picker (LC-2). `saveProjectUseCase` remains unexposed (LC-3). There is no unsaved state to lose. If the shell later holds unsaved edits, that is the shell's concern and `SyDrawer`'s contracted `dirty (blocks close)` is the existing pattern for it.

### §3 — Create Project

**Surface: `SyDrawer`, right variant.** Finding ③ rules out `SyDialog`. The overlay selection rule assigns `SyDrawer` *"Do work beside context"*, and the context is real rather than a stretch: **Project names carry no uniqueness invariant** (Domain Model §3 requires only non-empty), so seeing the existing names while choosing a new one is what stops an author making a second "ArSL Curriculum" by accident. The drawer's contract also already supplies the semantics a name form needs — `⌘Enter` submits, `Esc` closes.

> **Amended 2026-09-29 (Create decision closure, B5).** This paragraph first read "`dirty (blocks close)` protects a half-typed name". **The Create drawer is never dirty.** A dirty drawer must prompt before discard, the prompt would be a `SyDialog`, and this surface does not use `SyDialog` (the next paragraph, and §9). So `Esc` and `Cancel` close the drawer directly. The protection given up is small: `SyField`'s own `Esc` reverts an in-progress edit before the drawer sees the key, so a prompt would only have guarded a name while focus sat outside the field.

The hard rule — *"Never a modal for work that takes more than one decision"* — is satisfied either way: this is one decision. `SyDialog` stays reserved for the blocking decisions its contract names, which on this surface means Delete alone; Delete is specified in §7.

`SyDrawer`'s `resizing` state remains **declared but inert**, exactly as D16's interim ruling already has it. This design adds no resize affordance and no new D16 exposure.

**What the author supplies: `name`, and nothing else.**

- `tags` exists on the Domain contract and is **not** author-facing here. No canonical source gives a Project tag a meaning, and exposing the field would be inventing a taxonomy.
- `schemaVersion` is supplied by the build, never by the author.
- **No location choice.** The Project is created in the workspace root (ADR-003 SR-04/SR-05). Choosing a location implies a multi-root or file-dialog model that SR-04/SR-05 do not describe — see §12.

**Field.** `SyField`, `text` variant, visible label always. Invalid renders border + icon + text, never colour alone, tied by `aria-describedby`.

**Copy.** Field label `Project name`. Invalid message: **"Give the project a name."** Confirm button: **`Create Project`** — a verb, per `SyButton`'s *"the label is the verb, never a generic confirmation"*.

**Title (B3).** The drawer's title is **`New Project`** — the label of the action that opens it, so no copy is added.

**Footer actions (B4, B13).** `Create Project` and **`Cancel`**. `Create Project` is the drawer's one primary action — P2 counts per surface, and the drawer is its own. `Cancel` is the visible control for `Esc`, which §10's *"every shortcut still has a visible control"* requires: a secondary `SyButton`, the label and tone `SyDialog`'s own dismiss uses.

**When the invalid message shows (B13).** When a submission — `Create Project` or `⌘Enter` — is refused for its name. It stays until the next submission's result replaces it. Nothing is validated while typing.

**A failed write (B2).** The drawer stays open and the typed name stays in its field. `SyStateBlock`'s `error` state renders in the drawer body, `panel` size, below the name field:

- Heading **"Can't create the project"**.
- The line names the location (ADR-003 SR-10).
- `Retry` re-runs Create with the name currently in the field.

Each failed write is its own occurrence with its own trace ID, recorded the same way as the list's (§6, ADR-003 SR-11). `Retry` takes focus, because the author's action caused the state. A write failure is never shown on the field: `SyField`'s invalid state belongs to the name alone.

**Creation opens the new Project immediately.** The recipe's own test asks whether there is exactly one primary action; the author's intent in creating is to start working. Requiring a second click to open would make one intent into two actions. Opening follows the same hand-off as §2, and what the author then sees is the shell's concern.

> **Temporary slice boundary (B1).** Until the Open slice, a successful create closes the drawer and the picker re-scans, so the new Project appears in the list by the `updatedAt` descending rule (§5). Opening it arrives with the Open slice, and nothing hands it off before then. Focus then returns to the control that opened the drawer while that control still exists (A07). When it does not — a create begun from first-run, which the list replaces — no other focus target is introduced until the Open slice (B14).

> **Amended 2026-10-31 (Create-then-Open closure, CO-1 to CO-7). B1 is lifted.** A successful create now opens the new Project immediately, from the header and from first-run alike:
>
> - **The drawer stays open** and `Create Project` stays busy until the Workspace Entry takes over. It does not close first, and the list is not shown on the way (CO-3).
> - **The list re-scans first** and the navigation waits for it, so going Back from the new Project shows a list that includes it (CO-6).
> - **It navigates to `/workspace/{projectId}`** with the id Create returned. There is no second read here: the Workspace Entry resolves the Project through the Open Query, like any arrival (CO-1, [ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-11).
> - **Focus is B14's successor:** the Workspace Entry's `h1` when the Project resolves, or its `Retry` when it cannot be read — exactly as after Open, because the arrival is marked as Open's (CO-2).
> - **Closing the drawer while the write is in flight** — `Cancel` or `Esc` — opens nothing. The list still re-scans, so the new Project appears in it, and focus returns to the opener as on any close (CO-4).
> - **A Project gone before its route resolves** returns to `/`, as any workspace URL does. No new announcement or surface is added (CO-5).
>
> A refused name and a failed write are unchanged (B13, B2).

> **Not decided here — `Created → Active` has no trigger in any canonical source.** Domain Model §8 defers to §3 and §3 names none. This design shows no lifecycle state (recipe `columns`, finding ①), so it neither depends on that gap nor closes it.

### §4 — Open Project

Opening is by `ProjectId`, from the row. Three failure modes exist and each gets a distinct treatment, because they are distinct problems for the author.

| Failure | Treatment |
|---|---|
| **Newer schema version** (ADR-003 SR-07) | The row renders normally, with `Open` **disabled and a stated reason** — `SyButton`'s contract requires exactly that pairing. The Project is valid; this build simply cannot read it. Copy: **"Made by a newer version of Studio — this build reads schema 1, the file is schema 2."** Both versions named, as SR-07's error already does. |
| **Unreadable file** (`ProjectFileError`) | The row is replaced in place by `SyStateBlock`, `error` state, `inline row` variant, naming the file. Next action: `Retry`, which re-scans. The file path **is** shown: the author has to fix it outside Studio, and `ProjectFileError` already carries it. |
| **Not found** (`ProjectNotFoundError`) | Only reachable if the file vanished between the scan and the open. The list re-scans; the row is simply gone. The failure is announced in an **assertive** live region (A16 — assertive for errors). |

**Recovery is in place.** The picker is the top-level surface; there is nowhere to dismiss to.

> **Amended 2026-10-03 (Open decisions OD-6 and OD-8; [ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-07, OP-08).** The table above stays as written. What follows is how Open behaves until finer distinctions are decided.

**Open validates before it navigates (OD-8).** The Project is read first, and only a Project that reads cleanly is navigated to, at `/workspace/{projectId}`. A failed Open never navigates. While the read is in flight, `Open` shows `SyButton`'s contracted `loading` state: the label persists, `aria-busy` is set and focus is kept.

**Temporary failure classification (OD-6).** Every failure is either *not here* or *can't read*.

| | Cases | From the picker's `Open` | At a workspace URL |
|---|---|---|---|
| **Not here** | A malformed ProjectId; a valid ProjectId with no matching file; a missing workspace folder; a changed folder setting under which the Project no longer resolves | Absence, not failure: **no trace ID**. The list re-scans, and a screen-local assertive live region announces **"Can't find that project"** once per occurrence (A16). | Returns to the application root, where the picker announces **"Can't find that project"** once, untraced. How the announcement reaches the picker across that navigation is **not decided** (below). |
| **Can't read** | Corrupt JSON; invalid Project content; a Project id that does not match its file name; a permission failure; a newer schema version, **temporarily** | The row is replaced in place by `SyStateBlock`'s `error` state, `inline row` variant. Heading **"Can't open the project"**; the line names the location; its own trace ID per occurrence, recorded the same way as the list's (§6, ADR-003 SR-11). `Retry` re-scans, and takes focus because the author's action caused the state. | The Workspace Entry shows `SyStateBlock`'s `error` state: heading **"Can't open the project"**, the line naming the location, its own trace ID. `Retry` re-runs the resolution. Its size, placement and focus on arrival belong to the commissioned Workspace Entry design. |

> **Superseded on 2026-12-29 (T29).** The list read is tolerant now. An unreadable file has a notice under "Needs your attention", and the list shows every other Project. The inline row error is still shown when a file becomes unreadable after the list was loaded. `Retry` then moves focus to that file's notice. The next paragraphs describe the time before.

**While the list read is not tolerant (§5).** `findAll()` fails the whole list on any one unreadable file, so the picker never lists one. The inline-row error is reachable only when a file becomes unreadable after the scan that listed it. `Retry`'s re-scan then:

- shows the list's own error, **"Can't read the projects folder"**, with a new trace ID, if the file is still unreadable;
- returns the row, if the file was repaired;
- drops the row, if the file was removed.

Per-row isolation of unreadable files is not claimed; it needs the tolerant read that is still blocked (§5, Blocked dependencies 1).

**Temporary rule — newer schema version.** A newer schema version is *can't read* until it can be told apart from an unreadable file. The newer-schema row of the table above remains the target, and its copy is still deliberately not transcribed into §04.

**The not-found announcement surface.** A screen-local assertive live region with exactly the text **"Can't find that project"**. It adds no Design System primitive: `SyToast` and `SyInlineBanner` stay registered-not-contracted (O3), and `SyStateBlock`'s `error` state, which requires a trace ID, is not changed to fit an absence that has none.

**Its transport after navigation — not decided.** When a workspace URL is not here, the request returns to `/`, and the picker's live region has to learn there that it has something to announce. No canonical source and no existing code provides a way to do that, and no query parameter, cookie, session store, browser storage, global event or other transport is chosen here. Implementing that path waits for a ruling (Blocked dependencies 8).

### §5 — Listing and discovery

**Discovery model: root scan.** The only model the canonical persistence supports — ADR-003 SR-05 already scans an injected workspace root, and SR-04 makes a Project `<ProjectId>.sayva` inside it. A recents list would need a preferences store no source defines; a file-open model would contradict SR-04/SR-05.

**Row content:** `name`, then `updatedAt`. **Sort:** `updatedAt` descending, most recently edited first, client-side — no port change.

**`updatedAt` presentation (RB-3).** Compact relative time — the way the drawn Vocabulary grid shows its own `Updated` column, whose sample rows read `2h ago`, `1d ago` through `6d ago`, `1w ago` and `2w ago`. Minutes below an hour, hours below a day, days below a week, weeks from a week onward, each floored: `12m ago`, `5h ago`, `3d ago`, `2w ago`. The machine value stays in a `<time>` element's `datetime` attribute. The label is computed when the page renders and does not tick.

Two parts extend the drawn precedent, which shows only `h`, `d` and `w`, and are stated so they are not mistaken for it. The **minute** unit, so an edit made moments ago does not read `0h ago`. And **weeks with no larger unit above them**, so no month, year or absolute-date format is introduced — a Project last edited a year ago reads `52w ago`.

**A future `updatedAt`** (decision closure, 2026-09-28). An `updatedAt` later than the moment the page renders counts as zero elapsed time, so it reads `0m ago`.

**Row actions:** `Open` (secondary `SyButton`) and `Duplicate` (ghost `SyButton`). **No contextual menu, and no icons anywhere in this surface.** `SyMenu`'s trigger would be an icon-only button, which needs an icon set — **D6, open**. Two text-labelled verbs avoid that entirely, and R14's eight-group menu does not bind here (ADR-004 WS-04). `SyMenu`'s contract also draws its contents *"from the entity action registry, not per-screen code"*, and no such registry exists in Phase 2.

> If a third row action is ever needed, `SyMenu` becomes the right answer and **D6 must be ruled first**. Recorded so the next person does not rediscover it.

**No `filters`, `savedViews`, `selection` or `bulkActions`.** All four arrive with `SyCollection` in the seven workspaces; WS-03 does not force it here, selection exists only to enable bulk action, and bulk action would need R01's predicate model and a port that supports it. Revisit if real usage shows workspace roots large enough to need finding rather than scanning — deliberately without a threshold number, since the design flags its own guessed thresholds (O7, O8) as decisions owed to evidence.

**One unreadable file must not hide every other Project. This is a design requirement.** *It was blocked until 2026-12-29, and is implemented since (T29, ADR-003 SR-10). The difference from the target below: an unreadable file is shown as a notice under the list, not as a row in it, because its name and date can't be read.*

`findAll()` currently fails the whole call rather than skipping a bad file — correctly, since silently omitting a Project an author still has on disk is indistinguishable from deletion. But a picker where one corrupt file makes every Project unreachable is a worse failure than either. Showing the good rows *and* flagging the bad one needs per-file outcomes from the port, which ADR-003 records as undecided and notes would change a Domain port (ADR-002 DR-11).

- **Target behaviour:** good Projects list normally; each unreadable file appears as the `inline row` error of §4.
- **Interim behaviour, implementable today with no port change:** if `findAll()` throws, the whole list renders the `error` state naming the file from `ProjectFileError.path`, with `Retry`.

The interim degrades into the target when the port decision lands. **This design does not make that decision.**

### §6 — Empty, loading and error states

`SyStateBlock` is adopted as the vocabulary — heading (a real heading), explanatory line, one named next action. **R19 is followed, not claimed**: WS-04 places this surface outside R19's *"All seven"* scope, so the three states below are chosen rather than inherited.

| State | Applies | |
|---|---|---|
| `first-run` | **Yes** | The root is empty, or does not exist yet (the repository already treats a missing root as an empty workspace). Heading **"No projects yet"**; line **"Studio is looking in {root}. A project is one `.sayva` file."**; action `New Project`. The location is in the line because *"an empty list with no context reads as a broken screen."* |
| `loading` | **Yes** | While the scan is in flight. Skeleton, not spinner, per the contract. `SyCollection`'s remembered-row-count rule does not apply — there is no `SyCollection`. |
| `error` | **Yes** | The root cannot be read. Heading **"Can't read the projects folder"**; line names the path; action `Retry`. Also the `inline row` variant of §4. An error is announced once, per `SyStateBlock`: by its action when that takes focus, otherwise as an assertive live region. |
| `filtered-empty` | **No** | There are no filters. |
| `no-permission` | **No** | v1 has no authentication — Domain Model §4 makes `createdBy` *"a reserved no-op in v1"*. |
| `offline` | **No** | Storage is the local filesystem (ADR-003 SR-01). There is no network to be offline from. |

The three exclusions are recorded rather than omitted, so a later reviewer can see they were considered.

**Loading's accessible name (RB-5)** is **"Studio is looking in {root}"** — the same sentence, because that is what the state is. It stays a skeleton, not a spinner; nothing visual is added.

**Temporary slice boundary (RB-6).** First-run renders its heading and line now; its `New Project` action arrives with the Create slice. The same holds for `New Project` in the header, since it is the same action. Until then neither location renders it, and nothing stands in its place — no substitute action and no disabled button — and first-run is never replaced by a bare empty list.

**Trace ID (RB-2).** `SyStateBlock`'s `error` state requires a trace ID (AC14), rendered after the component's visible **Trace ID** label. Each failure to read the list gets its own trace ID when it happens — an identifier for that one occurrence, never reused and never a category. The same value is written with the failure's details to the server's own diagnostic output, so the Trace ID on screen leads to the record of what went wrong. It is not the file path, not the framework's error digest, and not stored anywhere: it exists only in the page state and that one diagnostic line.

A stable diagnostic code was considered and rejected: under the component's visible **Trace ID** label it would name a kind of failure as if it were one occurrence of it.

### §7 — Duplicate and delete

**Duplicate — designed.** The action sits on the row (§5). It opens the same `SyDrawer` as create, with an **empty, required** name field.

Not prefilled with the source's name: names are not unique, so prefilling would quietly produce two identically-named Projects. Not auto-named either — a convention like `X (copy)` is copy plus a naming rule, and both would be inventions. Confirm label: **`Duplicate Project`**.

**The copy does not open.** Duplicating is an action performed *about* a Project, not an intent to start working in it — the opposite of create, and the distinction is deliberate. The list refreshes with the copy present and ordered first, since it has the newest `updatedAt`.

> **Amended 2026-11-12 (Duplicate Project closure). Duplicate is specified in full and implemented.** §04 §7 now names ten Duplicate states, **D1–D10**. In this section those names mean those states — not the design decisions D1–D16 (**D4**, **D6** and the others) cited elsewhere in this document. The paragraphs above stand; this is what the closure adds.
>
> | State | When | What happens |
> |---|---|---|
> | **D1 — Row actions** | Every listed row, except one showing Open's can't-read error | `Open` (secondary `SyButton`) → `Duplicate` (ghost) → `Delete` (ghost; last), so Tab reaches them in that order. A row showing Open's can't-read error keeps that error in place of all three. Each action keeps its visible label; no `aria-label` is added. |
> | **D2 — Drawer opens** | `Duplicate` activated | A right `SyDrawer`, the same form as Create's. Title **`Duplicate`**. One required `SyField`, **`Project name`**, empty: no name is prefilled or suggested, and the source's name is not shown. Footer: **`Cancel`** (secondary), **`Duplicate Project`** (primary). Focus enters the drawer panel, not the field, per `SyDrawer`. |
> | **D3 — Invalid name** | Submitted with an empty name | **"Give the project a name."** on the field, shown and replaced by B13's rule. Checked before anything else: no source read, no write, no trace ID. |
> | **D4 — Busy** | A valid name was submitted | The drawer stays open and keeps the name. `Duplicate Project` shows `SyButton`'s loading state — label kept, `aria-busy`, focus kept, activation ignored, never disabled — so neither a click nor `⌘Enter` submits again. `Cancel` stays available. |
> | **D5 — Duplicated** | The copy was written | The drawer closes, then the list re-scans and the copy takes its place by `updatedAt` descending — normally first, unless another Project has a later `updatedAt`. Focus returns to the source row's `Duplicate` by A07, as on any close. Nothing opens or navigates, and nothing is announced. |
> | **D6 — Source missing** | No file holds the source any more | The drawer stays open and `Duplicate Project` stays busy while the list re-scans. Once the re-scan has rendered a settled state — listed, first-run, or the list's own error ("Can't read the projects folder") — the drawer closes, and then **"Can't find that project"** is announced once in the Picker's existing assertive region (§4). Focus is never sent to a removed control; if the re-scan still lists the source, A07 returns focus to its `Duplicate`. No delay is added. |
> | **D7 — Source can't be read** | The source's file exists and cannot be read | The drawer stays open and keeps the name. `SyStateBlock`'s `error`, `panel` size, below the field: **"Can't duplicate the project"**, the source's location, this occurrence's trace ID, and **`Retry`**, which takes focus because the author's submission caused it. Never shown on the field. The list is not re-scanned. |
> | **D8 — Write failed** | The copy could not be written | As D7, with the location of the failed write. |
> | **D9 — Retry** | `Retry` pressed in D7 or D8 | The whole operation again, with the name now in the field, from D3 onward. |
> | **D10 — Below 900px** | Narrower than `bp.md` | The drawer cannot open. Every `Duplicate` is disabled, and `SyButton` gives each the reason **"Duplicating a project needs a window at least 900px wide."** While Projects are listed, the same sentence appears once, directly above the list, hidden from assistive technology (§8). Not in first-run, loading or error. The breakpoint is New Project's; none is added. |
>
> **The name comes first (D3).** Domain's name rule is reached the only way Domain offers it, so the command runs in this order:
>
> 1. `createProject` with the typed name and the current schema version, and no tags. Its result is discarded — never saved, and never the copy. A refused name ends here.
> 2. The source is read, and classified as Open classifies it ([ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-07): a malformed id or no file is *not here* (D6); a file that cannot be read is *can't read* (D7).
> 3. A second `createProject` makes the copy, with the same name and the source's tags.
> 4. The copy is written (D8 if that fails, D5 if it succeeds).
>
> The first call's extra id and clock reading are accepted, and no Domain API changes. Tracing follows [ADR-003](../adr/ADR-003-storage-mechanism-and-project-persistence.md) SR-11's Duplicate extension: D7 and D8 are traced once per occurrence; D3 and D6 never are.
>
> **What the copy is.**
>
> | | |
> |---|---|
> | Project ID | New |
> | Name | The author's input, trimmed by Domain |
> | Schema version | The current schema version, whatever version the source was read at |
> | State | `Created` |
> | Timestamps | New |
> | Tags | Copied from the source |
> | Notes | Not copied |
> | Languages, Assets | Not copied — neither exists in this phase |
> | Source file | Read once, never written: left byte-identical |
>
> **One drawer at a time.**
>
> - The Picker holds one drawer, Create or Duplicate.
> - Activating the control for the drawer already open does nothing and keeps what was typed: `New Project`, from the header or first-run, while Create is open, or the same row's `Duplicate` while its drawer is.
> - Any other drawer control replaces the open drawer with a fresh `SyDrawer`. Focus enters the new panel, and the replaced drawer does not return focus to its trigger.
> - `Cancel`, `Esc`, replacement or navigating away ends a session. A result that arrives from an ended session changes nothing in any drawer, announces nothing and takes no focus. A copy that was written, or a source that has gone, still re-scans the list, so the list shows what is on disk.
> - Create, its copy and Create-then-Open are unchanged, CO-4 included: a Create drawer that is replaced before its hand-off opens nothing.
>
> **Accessibility.**
>
> - Visible labels only: `Duplicate`, `Duplicate Project`, `Cancel`, `Retry`.
> - Tab reaches `Open`, then `Duplicate`; `Enter` or `Space` activates; `Esc` closes the drawer and ends its session; `⌘Enter` submits `Duplicate Project`, as `SyDrawer` gives it.
> - Errors are announced once, per `SyStateBlock`: by their action when it takes focus, otherwise as an assertive live region. "Can't find that project" uses the Picker's existing region and is announced once. There is no success announcement.
> - 44px targets; disabled and error states are carried by text, never colour alone.
>
> **Not verified with a screen reader.** In D6, when the re-scan settles on the list's own error, two assertive announcements arrive close together: the list error's alert, then "Can't find that project". In a real browser on 2026-11-11 they were 8ms apart. Whether a screen reader conveys both, in order and intelligibly, has not been tested and remains open. The D6 order is not changed for it and no delay is added.

**Delete — approved, specified and implemented 2026-12-22 to 2026-12-25.** LC-4 to LC-9, §3, U1–U17 and K-1–K-13 are settled by the final decision-resolution report. Delete is a hard, permanent removal; there is no soft delete, restore, retention, undo, cascade or computed impact preview. Archive is outside Phase 2 and is reconsidered in Phase 3 (LC-10).

| State | Approved behaviour |
|---|---|
| Row action | Every listed row ends with `Open` → `Duplicate` → `Delete`; `Delete` is a text-labelled ghost action, with no `SyMenu` and no added `aria-label`. Open's can't-read error replaces all row actions (U4, K-1, K-12). |
| Open dialog | First replace any open Create or Duplicate drawer. Open a destructive `SyDialog`, title **"Delete Project?"**, with the captured name in this exact body: **"This permanently deletes the .sayva file for {name}. It can't be undone."** The name is plain text and wraps. Confirm **"Delete Project"**; dismiss **"Cancel"**. Focus enters the dialog surface. |
| Cancel before start | `Cancel` or `Esc` closes the dialog, deletes nothing, and returns focus to the row's `Delete` trigger (A07). |
| Busy / close while busy | Read before removal. While busy, `Cancel` and `Esc` remain available and do not cancel or roll back the operation. Only one Delete runs per Picker; its row action stays busy after close and other Delete activations do nothing. |
| Deleted, dialog open | Keep the dialog busy through the re-scan, then close. Move focus once to the next row's `Delete`, or to header `New Project` when there is no next row; then politely announce **`Deleted {name}`** once. If the next row's `Delete` is unavailable, use that row's `Open`. If `New Project` is disabled or hidden, use the Picker `h1`, focusable from script with `tabIndex={-1}` and not a Tab stop (U11a, U11c, U12, U16). |
| Not here, dialog open | Close and re-scan. After it settles, evaluate focus: if focus is inside the affected row or has been lost, move it to the next row's `Delete`, or to `New Project` if there is no next row; if the author moved focus elsewhere, leave it there (U5 item 4, U11b). Apply U16: use that next row's `Open` if its `Delete` is unavailable, or the Picker `h1` if `New Project` is disabled or hidden. Move focus before announcing when it moves; otherwise announce after the re-scan settles. Then assertively announce **"Can't find that project"** once; this is untraced. |
| Can't read / delete failed, dialog open | Keep the dialog open. Error line: **`Can't delete the project. {location} — Trace ID {traceId}`**. The error remains until the next result; focus stays on the confirm, which retries the whole read-then-delete command. Each failed occurrence has a new Trace ID. |
| Late deleted / not-here | When the late result arrives, capture/evaluate the current focus state before the re-scan; base the decision on this arrival-time state and do not re-evaluate after the re-scan. Re-scan. After it settles, if focus was inside the affected row or had been lost at arrival, move it to the next row's `Delete` or `New Project` target, with U16's `Open` and Picker-`h1` fallbacks; if the author had deliberately moved focus elsewhere at arrival, leave it there. Never take focus from another active overlay; if Delete removes that overlay's trigger row, retain focus in the overlay and, after it closes, focus `New Project`, or the Picker `h1` if `New Project` is unavailable (U5 item 5, U12, U16). If the author has navigated away from the Picker before its UI update, do not update Picker focus or announcement (U5 item 6). After the re-scan and applicable focus handling, politely announce `Deleted {name}` once for deleted, or assertively announce "Can't find that project" once and untraced for not-here; if no focus move applies, announce after the re-scan settles (U11c). Unlike this late-result rule, the in-dialog Not here row above evaluates focus after its re-scan settles (U11b). |
| Late cant-read / delete-failed | Render an inline-row error: heading **"Can't delete the project"**, the location, this occurrence's Trace ID, and `Retry`. `Retry` re-scans and never repeats Delete automatically. Move focus to `Retry` only if focus remains inside the affected row (U5-C); after retry, if still unreadable focus the list's `Retry`, if the row returns focus its `Delete`, and if it is gone apply U5 item 4 (U17). |
| Overlay open on arrival | Any late result | Do not steal focus from the overlay. If Delete removes the row holding its trigger, keep focus in the overlay; after it closes, focus header `New Project`, or the Picker `h1` if `New Project` is unavailable (U5 item 5, U12, U16). |
| Window narrowed below 900px while the dialog is open | The dialog stays open and usable. `Cancel` or `Esc` then finds the row's `Delete` disabled, so focus goes to the same row's `Open`, or to the Picker `h1` if that row is gone. A successful Delete still follows U16 (V-3, approved 2026-12-25). |
| Workspace root is a file | The configured Workspace root exists but resolves to a file | Delete fails at root validation, consistently with filesystem reads (LC-9). |
| Navigation away | Do not update a Picker that no longer exists. Do not discard the server-side Delete operation or its result handling (U5 item 6). |
| Below 900px | Disable `Delete` with its own reason, **"Deleting a project needs a window at least 900px wide."** Show that sentence once above the list, after Duplicate's, hidden from assistive technology (U13, K-6). |

**Late-failure focus wording discrepancy.** Screens3 L10 also sends focus to the row's `Retry` when focus has been lost. The authoritative report's U5-C limits that move to focus still inside the affected row; U5 item 4's lost-focus next-target rule governs late `deleted` and `not-here` outcomes. This planning document follows the report and records the Screens3 wording discrepancy in the reconciliation note; Screens3 remains unchanged.

**Wrapping and verification.** The Delete dialog uses an app-level `className` to override `min-w-max` and wrap long names anywhere, without inventing a width. The rendered dialog was checked in a real browser at 480×800 with a 218-character unbroken name, and the Owner approved the result on 2026-12-25, its edge-to-edge width included (V-2). The status of V-1 to V-5 is kept in [the closure record](./phase-2-closure.md).

**Who owns focus when a late result arrives (approved 2026-12-25).** The decision uses the arrival-time state. A newer overlay opened during the re-scan keeps focus, and a stale result never takes it back. Plain tabbing during the re-scan does not change the arrival-time decision.

**Save — LC-2 and LC-3 rulings.** Every Command performs an atomic write; there is no separate Save operation or user-triggered Save UI on this surface. `saveProjectUseCase` remains unexposed.

**Phase 3 gate (U2).** Before a Project can own Languages, explicitly re-evaluate and approve the Delete impact-preview requirement. Phase 2 authorizes no cascading deletion of Languages or Assets.

### §8 — Responsive

One column at all four breakpoints. The canonical breakpoint *meanings* are written in shell-pane terms (`bp.md` = *"Rail + one pane; sidebar and inspector become overlays"*), and this surface has no panes, so only the ranges carry over.

| | |
|---|---|
| `bp.sm` `< 900px` | **Read and open only.** `New Project` and `Duplicate` are disabled with a stated reason, per `SyButton`'s contract. This follows the canonical `bp.sm` rule — *"Read and review only; editors disabled with an explanation"* — rather than carving out an exception because this happens to be the surface where creating lives. `New Project`'s reason reads **"Creating a project needs a window at least 900px wide."** (B6). The header's `New Project` stays visible and disabled. Every row's `Duplicate` is disabled with the reason **"Duplicating a project needs a window at least 900px wide."**, which `SyButton` gives each one; while Projects are listed the sentence is also stated once, directly above the list, hidden from assistive technology as `New Project`'s visible reason is (§7, D10). First-run renders **no** action, and nothing stands in for it: `SyStateBlock`'s action has no disabled form, and its frozen contract is not widened to add one. |
| `bp.md` `900–1279px` | Full behaviour. Right drawer. |
| `bp.lg` `1280–1727px` | Full behaviour. The design target. |
| `bp.xl` `≥ 1728px` | Full behaviour. One column still — the surface does not become multi-column at any width. |

At `bp.sm`, `Delete` is disabled with **"Deleting a project needs a window at least 900px wide."** One shared copy line appears above the list after Duplicate's and is hidden from assistive technology (U13, K-6).

`SyDrawer`'s `bottom sheet (narrow widths)` variant is **unused**: the widths narrow enough to want it are the widths where creating is disabled.

> **Content-column maximum width — NOT APPLICABLE.** Both candidate rules are scoped to the shell and neither reaches this surface. §15.10's *"1200px comfortable maximum"* governs **the shell's content column, and prose within it**; `bp.xl`'s *"extra width goes to the data view"* governs **shell panes**, and a picker is not a data view. No canonical maximum-width rule applies to a pre-shell surface, so none is needed and none is missing.
>
> This is therefore **not a blocker and not UNSPECIFIED BY DESIGN**. No max-width token or value is invented here, and none is requested: the column sizes from the existing spacing and sizing tokens like every other element on the surface.

### §9 — Components

**`SyButton` · `SyField` · `SyDrawer` · `SyStateBlock` · `SyDialog`.** Five contracted primitives, no patterns, no icons.

Evaluated and **not** used, each for a stated reason:

| | Why not |
|---|---|
| `SyCollection` | WS-03. A two-column list of a handful of rows needs none of a grid, filter bar, saved views, bulk bar or pagination — and taking it would import **D4**/**C1** and **R16**/**R17**. |
| `SyEntityRef` | Finding ②. |
| `SyStatusBadge` | Finding ①. |
| `SyDialog` | Finding ③. Used for the single blocking Delete decision, as approved. |
| `SyMenu` | §5 — its trigger needs **D6**, and its contents need an entity action registry that does not exist. |
| `SyEntityHeader`, `SyInspector`, `SyAppShell`, `SyScopeBar` | Deferred patterns; WS-02. |
| `SyMetric`, `SyConfidence` | Nothing here measures or scores anything. |

> **Definition of Done §4 note, stated rather than assumed.** `SyCollection` is the design system's list pattern, so building a list from primitives instead is a decision, not a default. It is recorded here as one, with the reason above.

For Delete, an app-level `className` lets the dialog text wrap, overriding `min-w-max`; long names break anywhere and no width value is added (U15). The rendered width and wrapping were verified in a browser and approved 2026-12-25 (V-2).

**Since 2026-12-30 the Duplicate drawer does the same.** Its text wraps, and it is never wider than the window. Before, a long sentence or a long name was cut off. *Since 2026-12-31 it is also never wider than the `New language` drawer, as the Owner decided.*

### §10 — Accessibility and keyboard

**Binds regardless of where the surface sits**, and is claimed here in full: the 2px accent focus ring at 2px offset, never removed, focus order following visual order; no mouse-only action; 44px touch targets; usable to 200% zoom and at OS large-text settings; status never carried by colour alone; `prefers-reduced-motion` collapsing transforms; A16's live-region policy — **assertive for errors** (§4, §6), except an error whose action takes focus, which that action announces (`SyStateBlock`), polite otherwise.

**Landmarks.** *"Landmark regions per pane"* has nothing to bind to. The picker is a single `main` landmark with an accessible name. The list is a `list` / `listitem` structure — **not `role=grid`**, which belongs to `SyCollection`.

**Delete focus and announcements.** The header's `New Project` is the fallback target when there is no next row. If that target is disabled or hidden, the Picker's `h1` receives programmatic focus via `tabIndex={-1}` and is not added to the Tab order (U12, U16). A visually hidden polite region announces `Deleted {name}` once; focus moves before the announcement. The existing assertive region announces the untraced not-here result once (U1, U11c, K-10). The status of the real screen-reader pass (V-1) is in [the closure record](./phase-2-closure.md).

**Keyboard map.**

| | |
|---|---|
| `↑` `↓` | Move between rows. **Temporary slice boundary (OD-7):** arrives in a later slice |
| `J` `K` | Move between rows — R05's product-wide vocabulary, adopted so the picker teaches the same grammar the shell uses. **Temporary slice boundary (OD-7):** arrives in a later slice |
| `Enter` | Open the focused Project |
| `N` | New Project — following the drawn Vocabulary screen's `New sign N`. **Temporary slice boundary (B8):** arrives in a later slice, with its behaviour in editable fields and its hint treatment |
| `Esc` | Dismiss the topmost overlay, via the Phase 1 overlay substrate |
| `⌘Enter` | Submit the create/duplicate drawer, per `SyDrawer`'s contract |

> **Temporary slice boundary (OD-7).** `↑` `↓` and `J` `K` row movement arrive in a later slice. Until then Tab reaches each row's `Open` in visual order, and `Enter` or `Space` activates it, as `SyButton`'s contract gives it. No roving focus is introduced. Every other key in the map is unchanged, including `Esc`, `⌘Enter` and `N`'s own boundary (B8). `Open` keeps its visible label; no `aria-label` or new copy is added.

**Not adopted, with reasons:** `⌥1…7` rail, `⌘L` scope, `⌘\` sidebar, `⌘/` inspector, `F6` pane cycle — all shell furniture with nothing here to act on. `X` select and `/` filter — no selection, no filter. `⌘Enter` as "side peek" — no side peek exists; the drawer's submit meaning is the contracted one on this surface.

**`⌘K` reaches nothing**, because `SyPalette` is a deferred pattern. The rule *"No shortcut is the only path to an action"* still holds: every shortcut above has a visible control. The rule *"any action reachable by mouse in two clicks must be reachable by keyboard in three keys or fewer"* is **claimed** — open is `↓`+`Enter`, create is `N` once `N` arrives (B8). Until then, create is reached through its visible controls. **During OD-7's boundary the claim does not hold for open:** open is Tab to the row's `Open`, then `Enter`, and a row further down the list takes more Tab presses than three keys allow. It is claimed again when `↑` `↓` and `J` `K` arrive.

**Why `N` is deferred (B8).** No canonical source settles two things. One is its hint: the drawn `New sign N` sets the hint in a monospace face with no token, and **D13** (no monospace family token) stays open and is not resolved here; `SyButton` also has no hint slot. The other is what the key does while an editable field has focus. Rather than invent either, `N` waits for a later slice.

### §11 — Route

**The picker has no route, and none is added to the URL contract.**

It occupies the application root, which is where an application with no workspace open necessarily starts. Every one of the canonical contract's eleven routes presupposes an open workspace; adding a twelfth is forbidden, and **this surface is explicitly not the missing twelfth route of recorded discrepancy #4**.

**No Project id appears in any URL but the Workspace Entry's, the one exception below.** A Project id only resolves on a machine whose workspace root holds that file, and ADR-003 SR-05 makes the root machine-local — so a Project URL would be a link that works for exactly one person. The URL-encoding rule for list state has nothing to encode: there are no filters, no saved views, and one fixed sort.

**One narrow exception (OD-1, OD-5; [ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-01, OP-05).** The temporary pre-shell workspace URL, `/workspace/{projectId}`, carries the opened Project's id, so each browser tab identifies its own Project and a refresh resolves the same one again. The reason above still holds, and the exception inherits it: the URL identifies a Project within the configured projects folder, grants no access, is not an authentication credential, and is not portable — elsewhere it opens a Project only where the matching file exists. It adds no entry to the URL contract, which keeps its eleven routes, and it is **not** the missing twelfth route of recorded discrepancy #4.

### §12 — Workspace root

**The author sees the root and cannot change it.**

**Sees it:** the header names the location being listed, and the `first-run` and `error` states repeat it in their explanatory lines. An author looking at an empty picker must be able to tell *where* Studio looked — otherwise the empty state is exactly the "broken screen" the design's own rule warns about. Rendered as plain text, **not** `SyField`'s `mono` variant: mono is the design's treatment for *"IDs, glosses, versions, timecodes and diffs"*, a filesystem path is none of those, and **D13** means no monospace family token exists to apply anyway.

> **Amended 2026-12-29 (Final Copy and Safety Follow-up, section 1).** Files are named from the workspace on, and an error names the workspace by its own folder's name. The full path is shown in one sentence only, "Studio is looking in {root}": in the header, in first-run and while loading.

> **Amended 2026-12-29 (the same, section 5).** Where Studio's Windows component can't start, `New Project` and every `Duplicate` are disabled before they are used, at every width, with the reason once, below `New Project` and above the list. First-run then has no action, because the header says it already. While Studio is still finding out, `New Project` is busy.

> **Amended 2026-12-31.** The same holds on every system where Studio can't store a new file safely, which today is every system except Windows. Each button has its own approved reason ([ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md) WL-26).

**Cannot change it:** a root switcher implies multiple roots and a preferences store, and **where the root points is not decided** (ADR-003, still open).

**Cannot open a `.sayva` outside it:** that is a file-open model, and SR-04/SR-05 describe a scan model.

**Root conditions**, all three already matching the repository's behaviour:

| Root | |
|---|---|
| Missing | Treated as an empty workspace → `first-run`. Not an error. |
| Empty | `first-run`. |
| Unreadable | `error`, naming the path, with `Retry`. |

---

## New component contracts required

**None.**

The surface composes from four already-contracted primitives. The Project row — name, `updatedAt`, two buttons — is **screen-local composition**, which the design already has a category for: handoff §12 lists, per screen, what must stay local rather than being promoted into the system. A row used by one surface, with no second consumer, is exactly that.

If the Project row ever gains a second consumer, promoting it becomes a real question. It has one consumer today.

**`SyScopeBar` remains uncontracted**, per **O3** — *"Contracting a component before its workspace is designed produces a guess"* — and this design requires it nowhere.

---

## Blocked dependencies

Open dependencies remain below. The approved Delete, Save and Archive rulings are recorded in rows 2, 7 and 3 respectively; they no longer block this design.

| | Blocker | Blocks here | Owner |
|---|---|---|---|
| 1 | ~~**Tolerant list read.**~~ Decided and implemented on 2026-12-29 (T29). | Nothing. | Architecture |
| 2 | **Delete** — specified in §7 under LC-4 to LC-9, U1–U17 and K-1–K-13, and implemented. | Nothing. | Design owner |
| 3 | **`ArchiveProject`** — outside Phase 2; reconsider in Phase 3 (LC-10). | No Phase 2 archive affordance. | Architecture |
| 4 | **`Created → Active`** — no trigger in any source. | Any lifecycle display. Avoided by showing no state column. | Domain Model owner |
| 5 | **Workspace root path** — the mechanism is ruled (ADR-003 SR-09: `SAYVA_WORKSPACE_ROOT`, read only in the Composition Root); the directory it points at stays a deployment decision. | Nothing now — §12's displayed location comes from SR-09. | Deployment |
| 6 | **D6, the icon set.** | Nothing here — Delete is a text-labelled row action and uses no `SyMenu`. Any future `SyMenu` still depends on D6. | Design owner |
| 7 | **Save — LC-2 and LC-3 resolved.** Every Command performs an atomic write; this surface has no separate Save operation or user-triggered Save UI, and `saveProjectUseCase` remains unexposed. | Nothing here. | Final decision-resolution report |
| 8 | **Not-found announcement transport.** How "Can't find that project" reaches the picker after a workspace URL returns to `/`. No existing mechanism carries it, and none is chosen. | The workspace URL's *not here* path (§4). | Project owner |
| 9 | **The Workspace Entry's design.** Commissioned in [the Workspace Entry design commission](./phase-2-workspace-entry-design-commission.md). | Open's destination (§2). | Design owner |
| 10 | **A newer schema version versus an unreadable file.** Temporarily one category, *can't read*. | §4's newer-schema target treatment. | Architecture |
| 11 | **A missing folder versus a missing Project; a permission failure versus a corrupt file.** Each pair shares one category. | Nothing now. | Architecture |
| 12 | **The same Project open in two tabs.** Concurrent editing is not decided. | Nothing now — the picker edits nothing in a Project. | Project owner |
| 13 | **Repeated `Open` and `Duplicate` labels.** Each row's `Open` and `Duplicate` keep their visible labels; whether they need more is open. Extended to `Duplicate` by the Duplicate Project closure (§7, D1). | Nothing now — no `aria-label` or new copy is added. | Design owner |
| 14 | **Shell URLs.** Whether the shell's own routes carry the ProjectId. | The shell, not this surface. | Design owner + Architecture |
| 15 | **Delete's remaining details — ruled 2026-11-21** (U1–U17, K-1–K-13) and specified in §7. | Nothing. Implemented; V-1 to V-5 are tracked in [the closure record](./phase-2-closure.md). | Design owner |

**Withdrawn from this table since the first draft:** the `bp.xl` content-column maximum width, which is **not applicable** to a pre-shell surface rather than missing from it (§8). The earlier interpretation of "saved" as Rename is withdrawn; LC-2 states every Command makes an atomic write, with no separate Save UI, and LC-3 keeps `saveProjectUseCase` unexposed. The error state's trace ID, added as item 8 by readiness ruling RB-2 and resolved by it on 2026-09-24, remains in §6.

The zero-Language entry state was never a dependency of this design and is not one now — it is a **separate shell design concern** (§2). Until the shell exists, the temporary Workspace Entry supports it (§2, OD-2, OD-3).

**Untouched throughout:** the vendored design sources, every `design-system` contract, **D4**, **D6** and all other open decisions, `DeleteProject`, `ArchiveProject`, the `Created → Active` transition, the workspace root implementation, `SyScopeBar`, `SyCollection`, and all application, domain and infrastructure code.

## Phase 3 amendment — refusals, unfinished copies and an unavailable Delete

**Added 2026-12-27**, under the [Phase 3 commission](./phase-3-owner-decision-register.md). It applies ADR-004 WS-07 and [ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md). Everything above is kept as written.

> **The behaviour is approved.** The findings were drawn and approved on 2026-12-28 ([P9c](./phase-3-picker-recovery-design-proposal.md)). **The wording and placement of the other rows aren't in those drawings,** and still wait for the Owner's review. They use existing primitives only.

| State | What it shows | Primitive |
|---|---|---|
| **Studio can't use the folder** | "Studio can't use this folder", the reason, and Retry. Replaces the list. | `SyStateBlock`, error |
| **Delete unavailable** | Every row's `Delete` stays, disabled. The reason is stated once above the list, as §8 does for narrow windows. | `SyButton` |
| **Delete refused** | The dialog stays open with the reason, as a failed delete does (U7) | `SyDialog` error |
| **A copy may already exist** | In the drawer, below the name: "This project may already have been copied", what is known, and `Duplicate anyway` | Text and `SyButton` in an alert. It has no trace ID, so it can't be an error block. |
| **Duplicate blocked** | In the drawer: "Can't duplicate the project" and the reason | `SyStateBlock`, error |
| **Findings** | A section after the list, "Needs your attention", as a plain list. Shown only when there is something in it, and also when the list can't be read. | Text and `SyButton` |

- **Duplicate can now ask one question** before it copies. D1 to D10 are unchanged when there is nothing to ask.
- **Editing the name or closing the drawer** drops the question.
- **When the question changes** and focus would be lost, it goes to `Duplicate Project`. Closing the drawer returns focus to the row.
- **On page load** the findings take no focus and announce nothing.
- **Below 900px** the findings can be read. What changes something is disabled with a reason, and `Check again` and `Retry` work.

### Added 2026-12-28 — Languages in Delete and Duplicate

It applies ADR-004 WS-08 and ADR-006 WL-18 to WL-22. **As above:** the behaviour and the findings are approved, and the wording and placement of the other rows wait for the Owner's review. Only existing primitives are used.

| State | What it shows | Primitive |
|---|---|---|
| **Delete, reading the list** | The dialog opens at once and says that Studio is checking what will be deleted. `Delete Project` is busy. `Cancel` works. | `SyDialog` |
| **Delete, with Languages** | How many there are, then every name as a list. A long list scrolls inside the dialog. | `SyDialog`, text |
| **Delete, without Languages** | The text of §7, unchanged | `SyDialog` |
| **Delete, the list can't be read** | The error in the dialog. The confirm button reads the list again, and can't delete. | `SyDialog` error |
| **Delete, something changed** | Nothing was deleted. The new list is shown, and needs a new confirmation. | `SyDialog` |
| **Delete stopped halfway** | The dialog says so. The Picker then shows the finding below. | `SyDialog` error |
| **Duplicate, the source changed** | The question block, with "This project changed while it was being copied". *Since 2026-12-30:* then "No project copy was created.", or that files of it may be left ([P4, P5](./phase-3-copy-review.md)). | Text and `SyButton` |
| **Open, partly deleted** | An error in the row, which points to "Needs your attention" | As any failed Open |
| **Findings** | As the [approved recovery design](./phase-3-picker-recovery-design-proposal.md) says: a title, what it means, and the buttons that apply | Text, `SyButton`, `SyDialog` |

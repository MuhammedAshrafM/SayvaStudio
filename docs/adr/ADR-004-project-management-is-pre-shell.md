# ADR-004 — Project Management Sits Before the Application Shell

**Status:** Approved
**Scope:** Where the Project management surface lives relative to `SyAppShell`, and which design rules therefore bind it.
Not the design of that surface — that is commissioned separately in [the Project picker design commission](../planning/phase-2-project-picker-design-commission.md). Not the delete-semantics contradiction *(settled for Project by the WS-06 amendment below)*, not D4, not D6, not the workspace root path.

## Contents

- [Context](#context)
- [Decision](#decision)
  - [Project management sits before the shell (WS-01)](#project-management-sits-before-the-shell-ws-01)
  - [The Project surface requires neither SyAppShell nor SyScopeBar (WS-02)](#the-project-surface-requires-neither-syappshell-nor-syscopebar-ws-02)
  - [SyCollection is not forced into the Project picker (WS-03)](#sycollection-is-not-forced-into-the-project-picker-ws-03)
  - [Which design rules bind, and which do not (WS-04)](#which-design-rules-bind-and-which-do-not-ws-04)
- [Alternatives Considered](#alternatives-considered)
- [Consequences](#consequences)
- [Explicitly not decided here](#explicitly-not-decided-here)
- [Status](#status)

---

## Context

Roadmap Phase 2's third scope bullet is "Project list / create / open screens". It could not be started, and the reason turned out to be more fundamental than a missing drawing.

**The design does not model Project at all.** A full-text search returns **zero** occurrences of "Project" in `sayva-studio-design-inventory.json`, and exactly one in `SAYVA_STUDIO_DESIGN_HANDOFF.md` — a sentence about the Claude Design *project* file, not the aggregate. There is no Projects screen among the design's sixteen, no Projects workspace among its eight recipes, and no Projects route in its URL contract.

The URL contract is what makes the shape of the gap legible. All eleven canonical routes presuppose that a workspace is already open:

```
/l/:lang/vocabulary   /l/:lang/signs/:id/:tab   /l/:lang/lessons/:id/edit   /l/:lang/validate
/data/assets   /models/:model/versions/:v   /publish/releases/:v   /health?scope=:lang
/jobs?state=running&actor=@me   /jobs/:id   /admin/audit
```

Every content route is scoped to a Language. The shell's own scope control is a **language** switcher (`⌘L`), and Foundations §04 records that the navigation frame explicitly **rejected** *"Language is the workspace."*

So the design assumes a workspace above Language and never names it. The Domain Model does name it: §32 defines a Project as *"One authoring workspace — a `.sayva` file."* ADR-003 SR-03 and SR-05 already persist exactly that — one file per Project, discovered by scanning a workspace root.

The question this ADR answers: is Project management a screen **inside** the shell, or a surface that comes **before** it?

It is not a stylistic question. It decides which body of canonical design rules binds the Project surface, and therefore which open decisions block it.

## Decision

### Project management sits before the shell (WS-01)

**Project selection, creation and opening are a pre-shell workspace picker, not a normal `SyAppShell` screen.**

Ruled by the project owner, 2026-09-14, on this reasoning:

> - Project is the authoring workspace / `.sayva` file.
> - Existing application routes assume a workspace is already open.
> - The design does not model Project as one of the shell's domains.
> - The design explicitly rejected "Language is the workspace."

The shell is what an author works *inside* once a Project is open. Choosing which Project to open is the step before that, the way opening a document precedes editing it.

### The Project surface requires neither `SyAppShell` nor `SyScopeBar` (WS-02)

Neither is a dependency of the Project surface.

`SyAppShell`'s anatomy is `rail 60 · scope bar · sidebar 208–360 · content · inspector 280–420`, and its rail's seven domains — Content, Data, Models, Validate, Publish, Health, Admin — are all places *within* an open workspace. A picker that chooses the workspace has nothing to put in them.

`SyScopeBar` stays **uncontracted**, which is the design's own instruction rather than a convenience. Open decision **O3** reads: *"Contracting a component before its workspace is designed produces a guess,"* with timing *"Each one before the screen that needs it."* `SyScopeBar`'s register entry repeats it: *"Contract alongside the screen that needs it, never before."* Under WS-01 the Project picker is not that screen.

### `SyCollection` is not forced into the Project picker (WS-03)

`SyCollection` is the design's list pattern for the seven workspaces. It is **not** required here, and is not to be pulled in by analogy because a picker happens to show a list.

This is what removes three blockers at once, and the removals are consequences rather than the motive:

- **D4** (`row.compact`, 28px vs 26px — the design's conflict C1) blocks `SyCollection`'s density modes by name. Not consumed here.
- `SyCollection`'s contract requires *"server-side sort, filter and count"* (**R16**, **R17**) and `aria-rowcount` over the full match count. `ProjectRepository` has none of those, and adding them would change a Domain port (ADR-002 DR-11). Not required here.
- **D6** (the icon set) blocks the rail's glyphs. No rail here.

If the commissioned design *does* call for `SyCollection`, that is a design decision to be recorded then, and it re-imports those constraints with it. Nothing here pre-empts that.

### Which design rules bind, and which do not (WS-04)

Several canonical rules declare their own scope as *"All seven"* — the seven workspaces — or name the shell in their definition. WS-01 places the Project picker outside that set, so their application has to be stated rather than assumed.

**Bind regardless**, because they are product-wide accessibility and quality rules, not screen rules: the 2px accent focus ring at 2px offset, never removed; 44px touch targets; usable to 200% zoom; colour is never the only signal (P5); **A16**'s live-region policy; and the design's **AC13** — any component, colour, shadow, radius or interaction pattern with no design source fails.

**Do not bind automatically**, and must be settled by the commissioned design: **R01** (selection as a predicate), **R14** (the eight-group contextual menu), **R16** (virtualisation), **R17** (server-side aggregation), **R19** (the six absence states, scoped *"All seven"*), **R20** (destructive actions). The parts of **R05**'s keyboard grammar that address shell furniture — `⌥1…7` rail, `⌘L` scope, `⌘\` sidebar, `⌘/` inspector, `F6` pane cycle — have nothing to act on here.

Not binding is not the same as not applying. Each is a question for the commission, not an omission.

## Alternatives Considered

### Project management as an `SyAppShell` screen — Rejected

The reading that Roadmap Phase 2's word "screens" implies the shell, supported by `SyAppShell`'s own reuse note, *"Every screen."*

Rejected because it requires the design to be extended in four places before anything can be built — an eighth rail domain or a non-`/l/` route, a `SyScopeBar` contract written against O3's explicit advice, a ruling on **D4**, and a Domain port amendment for server-side counts — and because it contradicts the frame the design already chose. The shell's scope control switches languages within a workspace; asking it to also switch workspaces re-opens the "Language is the workspace" question Foundations §04 settled by rejection.

### A Projects rail domain inside the existing shell — Rejected

Adding Projects as an eighth rail domain alongside Content · Data · Models · Validate · Publish · Health · Admin.

Rejected: the rail is explicitly seven domains bound to `⌥1…7`, and every one of them operates on content *inside* a workspace. A domain that replaces the workspace the other seven are reading would be a different kind of thing wearing the same affordance.

## Consequences

**Gained:**

- The Project surface can be designed and built without `SyAppShell`, `SyScopeBar` or `SyCollection`, and therefore without ruling D4 or D6 or amending a Domain port.
- `SyScopeBar` stays uncontracted, which is what O3 asks for.
- The frozen design sources need no edit to accommodate Project — a concept they never modelled stays outside the frame they did model.
- The ten Phase 1 primitives are available to the picker; whether they suffice is the commission's question.

**Cost:**

- The Project surface has no canonical design at all, so one must be commissioned before implementation. That is the point of the ruling rather than a side effect: it replaces four rulings and a port amendment with one design.
- Responsive behaviour has no owner here. `SyAppShell` *"owns responsive behaviour — no screen defines its own breakpoint handling"*, and the four breakpoint tokens define their meaning in terms of shell panes (`bp.md` = *"Rail + one pane; sidebar and inspector become overlays"*). The ranges are canonical; what happens in them outside the shell is not.
- Where opening a Project lands is now an explicit question. Every content route needs a `:lang`, and Phase 2's freeze point says a Project here is *"correctly still an empty shell — no Language yet"* — so a newly created Project has no language to route to. **WS-05 (below) answers it until the shell exists.**

## Explicitly not decided here

- **The picker's design.** Commissioned separately; this ADR fixes only where it sits.
- **Delete semantics.** Domain Model §8 says *"Delete is explicit and destructive"*; design **R20** says *"Soft delete by default."* Both canonical, recorded as contradicted, unresolved. `DeleteProject`, `ArchiveProject` and R20 are all unchanged, and **archive is not assumed to be the soft delete**. *(Decided since for Project: hard delete, and R20's soft delete does not apply to it — WS-06, below.)*
- **`ArchiveProject`**, which appears in neither Architecture Blueprint §4 nor Phase 2's scope while Phase 2's manual checklist names archive. *(Ruled 2026-11-14, recorded 2026-12-25: not part of Phase 2, and reconsidered in Phase 3 — the Roadmap's Lifecycle decision closure, LC-10.)*
- **D4**, **D6**, and every other open design decision.
- **The workspace root path** — ADR-003 SR-05 fixes only that it is injected.
- **Whether the picker has a route at all**, and what it is. The URL contract has no Projects route and one must not be invented.

## Amendment — WS-05: opening a Project lands on a temporary pre-shell Workspace Entry

**Approved 2026-10-03 as Open decision OD-3** (ruled as DR-O1, option B; see [ADR-005](./ADR-005-opening-a-project-the-workspace-url.md)). It answers this ADR's Consequence *"Where opening a Project lands is now an explicit question"* for as long as the shell does not exist. It places a surface; it does not design one.

- **Decision:** opening a Project leads to a **temporary pre-shell Workspace Entry**, reached at **`/workspace/{projectId}`** (ADR-005 OP-01). It is **not `SyAppShell`**, and like the Picker it sits before the shell. It shows the opened Project's identity, its name. It supports the valid zero-Language state (ADR-005 OP-06), which every Project in Phase 2 is in. It is **replaced by the shell** when the shell is designed and built.
- **Excluded:**
  - `SyAppShell`, and `SyScopeBar`, which stays uncontracted per **O3**.
  - The rail and its icons, so **D6** is not needed.
  - Pane persistence.
  - Creating or listing Languages.
  - `SyCollection`.
  - Shell routes.
  - Any display of the Project's lifecycle state, since `Created → Active` still has no trigger.
- **No return control.** The Workspace Entry has no Back to Projects button, link, menu item or keyboard shortcut. Returning to the Picker is by navigating to `/`, which always shows the Picker (ADR-005 OP-04). This matches Screens §04 §2, where no control is added inside the shell either.
- **Which design rules bind**, following WS-04's precedent for the Picker:
  - **Bind regardless**, as product-wide accessibility and quality rules: the 2px accent focus ring at 2px offset, never removed; 44px touch targets; usable to 200% zoom; colour is never the only signal (P5); **A16**'s live-region policy; and **AC13**. The frozen contracts of any Phase 1 primitive it uses bind with that primitive — `SyStateBlock`'s, for its loading and error states.
  - **Do not bind automatically**, because they belong to the shell or to the seven workspaces: `SyAppShell`'s *"owns responsive behaviour"*, its pane landmarks and its *"Panes resizable, persisted per user"*; `SyEntityHeader`'s *"Every workspace, without exception"*, a pattern D1 deferred; **R19**'s *"All seven"* scope; and the shell-furniture keys of **R05** — `⌥1…7`, `⌘L`, `⌘\`, `⌘/` and `F6` — which have nothing to act on here. Each is a question for the commission, as under WS-04.
- **What it leaves to design:** everything the Workspace Entry looks like and says. Its structure, how the Project's name is presented, the zero-Language state, the loading state and its accessible label, how the can't-read error is placed, its copy, focus on arrival, and its responsive behaviour are all commissioned in [the Workspace Entry design commission](../planning/phase-2-workspace-entry-design-commission.md). Implementation waits for that design.
- **What it does not change:** WS-01 to WS-04, the Picker's responsibilities, the URL contract's eleven routes, and every Design System contract.

## Amendment — WS-06: Project delete is a hard delete, and R20's soft delete does not apply to it

**Ruled 2026-11-14 as LC-4, LC-5 and LC-6, with LC-8's ruling on closing the dialog, and completed 2026-11-21 by U2 and U6** (the Lifecycle decision closure; see the [Roadmap's Phase 2 entry](../planning/implementation-roadmap.md)). Recorded here 2026-12-25. It settles, for Project deletion, the R20 question WS-04 left open and this ADR recorded as a contradiction under *Explicitly not decided here*.

- **Decision:** deleting a Project is a **hard delete**. Domain Model §8 governs: *"Delete is explicit and destructive."* The Project's `.sayva` file is removed and nothing is recoverable. A Project may be deleted from any lifecycle state it is in (LC-1, an interpretation of §8, not an amendment).
- **R20's Project exception.** R20's *"Soft delete by default"* does **not** apply to Project deletion. R20 is not amended: its scope stays *"All seven"*, and the Project Picker sits outside them (WS-01, WS-04).
- **What still binds.** Delete is confirmed with `SyDialog`'s destructive variant, and `SyDialog`'s frozen contract binds with it, as WS-05 records for any Phase 1 primitive: an `alertdialog`, a confirm button that names the action and its count, and an impact preview that is text. The singular `Delete Project` states a count of one (K-2).
- **No server-computed impact preview in Phase 2, and a gate in Phase 3 (U2).** The impact text is static. Before a Project can own Languages, Project delete's impact-preview requirement must be re-evaluated and explicitly approved. Phase 2 authorizes no cascading deletion of Languages or Assets.
- **Closing is not cancelling.** `SyDialog`'s frozen contract lets `Cancel` and `Esc` close the dialog at any time. Before `Delete Project` is pressed, closing deletes nothing. Once it is pressed, closing the dialog does not withdraw the deletion: the Server Action runs to its end, its result is handled when it arrives, and nothing presents the close as cancellation or rollback — a hard delete has none. The dismiss button keeps the label `Cancel` throughout (U6). Where focus goes for a late result is the Picker design's §7.
- **Where it sits.** A third text-labelled `SyButton`, `Delete`, on each Project row, not a `SyMenu` (LC-6). It needs no icon, so **D6** is not needed on this surface.
- **Archive is still not the soft delete.** `ArchiveProject` is not part of Phase 2 (LC-10), and this amendment gives archive no meaning.
- **What it does not change:** WS-01 to WS-05; R20's text and its application inside the seven workspaces; Domain Model §8; the `ProjectRepository` port; every Design System contract, `SyDialog` and `SyButton` included; **D6**.

## Status

**Approved**, on explicit ruling from the project owner, 2026-09-14.

No frozen document is changed or amended. This ADR records where a surface sits that the design never modelled; it adds nothing to the design's own frame and removes nothing from it.

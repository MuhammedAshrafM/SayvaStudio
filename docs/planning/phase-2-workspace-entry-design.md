# Workspace Entry — Design

**Status:** Canonical as `Sayva Studio Screens.dc.html` **§04.1**, status `specified-not-drawn`, temporary — replaced by the shell · answers [the commission](./phase-2-workspace-entry-design-commission.md) · approved 2026-10-05 · amended 2026-12-25: the main landmark has no accessible name, and an error is announced once
**Governed by:** [ADR-004](../adr/ADR-004-project-management-is-pre-shell.md) WS-05 and [ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-01 to OP-08
**Recipe:** `workspace-entry` in [the vendored inventory](../design-system/sayva-studio-design-inventory.json)

> **Authority note.** This file is the planning-side text of `Sayva Studio Screens.dc.html` §04.1, transcribed verbatim from the approved section as read back from the Claude Design project on 2026-10-05, and its 2026-12-25 amendment as read back on 2026-12-26. **§04.1 is the canonical source**, and this file is kept in step with it. Where the two ever disagree, §04.1 wins and this file is wrong. Nothing here is implemented.

---

## Contents

- [Fixed — confirmed, not decided](#fixed--confirmed-not-decided)
- [Structure — one landmark, exactly one state at a time](#structure--one-landmark-exactly-one-state-at-a-time)
- [Decisions — the nine commissioned areas](#decisions--the-nine-commissioned-areas)
- [Copy — every string the surface uses](#copy--every-string-the-surface-uses)
- [Focus on arrival](#focus-on-arrival)
- [Responsive — four canonical breakpoints](#responsive--four-canonical-breakpoints)
- [Accessibility annotations](#accessibility-annotations)
- [Components](#components)
- [Compliance report — commission, section by section](#compliance-report--commission-section-by-section)
- [Approved — readings of frozen contracts](#approved--readings-of-frozen-contracts)
- [What this section does not decide](#what-this-section-does-not-decide)
- [Phase 3 amendment — a folder this Studio can't use](#phase-3-amendment--a-folder-this-studio-cant-use)

---

The surface at `/workspace/{projectId}` that shows an author a Project is open, until `SyAppShell` exists. It answers the **Workspace Entry design commission** under **ADR-004 WS-05** and **ADR-005 OP-01 to OP-08**. Like the Picker, this is a **specification, not a drawing**: no mockup, spacing, colour or copy beyond what is stated has been invented, and none should be inferred from this section's own typography.

Every row is marked **FIXED** (confirmed from a ruling, not decided here) or **DECIDED** (an item the commission marked UNSPECIFIED BY DESIGN, answered here). Nothing outside those two states appears.

## Fixed — confirmed, not decided

| # | Requirement | Source |
|---|---|---|
| F1 | Reached at /workspace/{projectId} and nothing else; reached by Open after a clean read, and equally by refresh, history, bookmark, copied URL or restored tab. | ADR-005 OP-01, OP-04, OP-08 |
| F2 | The Project is resolved on every request by openProjectUseCase. Nothing else holds the open Project. | ADR-005 OP-02 |
| F3 | Each browser tab identifies its own Project through its own URL; a refresh resolves the same one again. | ADR-005 OP-03 |
| F4 | / always shows the Picker. No last-opened Project is remembered. Following a URL is not reopening. | ADR-005 OP-04 |
| F5 | The URL identifies a Project within the configured folder, grants no access, is not a credential, is not portable. | ADR-005 OP-05 |
| F6 | A Project with zero Languages is valid, and the surface supports that state. It neither creates nor lists Languages. | ADR-005 OP-06 · WS-05 |
| F7 | Not here never renders this surface: the request returns to /, where the Picker announces Can't find that project. | ADR-005 OP-07, OP-08 |
| F8 | Can't read is SyStateBlock's frozen error state: heading Can't open the project, a line naming the location, a per-occurrence Trace ID after the component's label, Retry re-running the resolution, announced once: by Retry when it takes focus, otherwise as an assertive live region. | ADR-005 OP-07, OP-08 · ADR-003 SR-10, SR-11 |
| F9 | Can't read covers corrupt JSON, invalid content, id/file-name mismatch, permission failure and, temporarily, a newer schema version. | ADR-005 OP-07 |
| F10 | Not SyAppShell: no rail, scope bar, sidebar, inspector or pane model. | ADR-004 WS-05 |
| F11 | Excluded: SyScopeBar (O3), rail icons (D6 not needed), pane persistence, SyCollection, Language creation or listing, shell routes, any lifecycle display. | ADR-004 WS-05 |
| F12 | No return control — no Back to Projects button, link, menu item or keyboard shortcut. | ADR-004 WS-05 · OD-3 |
| F13 | Shows the opened Project's identity, its name. | ADR-004 WS-05 |
| F14 | If loading is shown, it is SyStateBlock's loading state: a skeleton, not a spinner. | Commission §6 |
| F15 | Binds regardless: 2px accent ring at 2px offset never removed, focus order = visual order, 44px touch targets, 200% zoom, P5, A16, AC13, and the frozen contract of every primitive used. | ADR-004 WS-05 · WS-04 |
| F16 | Does not bind automatically: SyAppShell's responsive ownership and pane landmarks, SyEntityHeader's "every workspace", R19's "All seven", R05's shell keys ⌥1…7 ⌘L ⌘\ ⌘/ F6. | ADR-004 WS-05 |
| F17 | Breakpoint ranges bp.sm <900 · bp.md 900–1279 · bp.lg 1280–1727 · bp.xl ≥1728, and the canonical bp.sm rule. | Foundations §13 · Commission §11 |
| F18 | Two approved strings: Can't open the project (here), and Can't find that project (the Picker's, never here). The URL is not route twelve. | Commission §8, §13 · OD-1, OD-5 |

## Structure — one landmark, exactly one state at a time

### Resolved — openProjectUseCase returned a ProjectView

```
main  ·  no accessible name
  h1      {Project name}
  h2      No languages yet
  line    This project is open and has no sign languages.
```

The only state in Phase 2 that a readable Project can be in, because every Project has zero Languages (OP-06).

### Loading — resolution pending at first paint

```
main  ·  aria-busy
  SyStateBlock loading · pane
    accessible name  Opening the project
    skeleton: one title line, then one heading line and one text line
```

The skeleton takes the resolved state's shape, so nothing shifts when the name arrives. Never shown during Retry.

### Can't read — ProjectFileFailure

```
main  ·  no accessible name
  SyStateBlock error · pane
    h2    Can't open the project
    line  Studio couldn't read {location}.
    Trace ID  {occurrence id}
    SyButton  Retry
```

No name heading: the read failed, so there is no name to show. The error heading is the page's only heading.

The tree is landmark and heading order, not layout. No banner, navigation or complementary landmark exists, because there is nothing to navigate to and no return control (WS-05). The resolved state has no Tab stop; the can't-read state has one, **Retry**.

## Decisions — the nine commissioned areas

### 1 · DECIDED — Structure, landmarks, headings

**Decision.** One main landmark, without an accessible name: focus arrives inside it on the heading or on Retry, which already says the heading, and a landmark's name would say it again. Inside it, exactly one of three states: Resolved, Loading or Can't read. No other landmark. In Resolved the Project name is h1 and the zero-Language heading is h2; in Can't read the error heading is SyStateBlock's default h2, and that state has no h1.

**Why — and source.** Commission §3 offers the Picker's single named main as precedent (§04 §10). Its name is not followed here: naming this landmark made a screen reader say the heading twice on arrival (amended 2026-12-25). With no navigation, no return control (WS-05) and no panes, a second landmark would have nothing to hold.

**Contract reused · approval.** SyStateBlock: "Heading is real" — the can't-read block keeps its default h2; no level is set and nothing in the contract changes. See approval WE-A2.

### 2 · DECIDED — Project identity

**Decision.** The name only, as the h1, on the heading.lg type token, plain text rather than mono, wrapping and never truncated. The browser tab's title is {name} — Sayva Studio. Nothing else from ProjectView is shown.

**Why — and source.** WS-05 fixes the name. The tab title lets each tab name its own Project (OP-03). Not shown: id (a UUID is not author-facing, §04), state (excluded, WS-05), schemaVersion (shown only when it blocks, §04), tags (not author-facing, §04 §3), notes (Phase 2 cannot write them), createdAt and updatedAt (the Picker shows updatedAt to choose by; here the choice is made).

**Contract reused · approval.** Type token heading.lg (Foundations §13). Plain text follows §04 §12's rule that only IDs, glosses, versions, timecodes and diffs are mono.

### 3 · DECIDED — Zero-Language state

**Decision.** Screen-local text directly under the name, not SyStateBlock: an h2 on the heading.md type token, then one line on the body type token. Heading No languages yet; line This project is open and has no sign languages. No action, and none is required.

**Why — and source.** SyStateBlock's anatomy names one next action, and none is possible here: the surface cannot create a Language or return to the Picker (commission §5, WS-05). No contracted component states a fact without an action: SyEntityHeader also requires a primary action, and SyMetric needs a figure, denominator, trend and target. SyStateBlock stands in for the content of a collection, inspector section, overlay, matrix or canvas; this surface has no Language region to be empty, because listing Languages is excluded. So the line is a fact about the open Project, stated beside its name with the name's own treatment: canonical type tokens and no component. heading.md is the token for section headings, body the default reading size.

**Contract reused · approval.** No component. Type tokens heading.md and body (Foundations §13). SyStateBlock is not used for this state, so its anatomy is neither stretched nor changed.

### 4 · DECIDED — Loading and its label

**Decision.** Shown only while resolution is pending when the surface first paints. SyStateBlock loading, pane size, skeleton shaped as one title line, then one heading line and one text line. Accessible name Opening the project. Not shown during Retry, which uses SyButton's own loading state instead.

**Why — and source.** OP-02 resolves on every request, so a pending moment can exist. The Picker's label names its scan; this one names the act, and carries no UUID. Keeping the error block on screen during Retry keeps focus where it is; replacing it with a skeleton would destroy the focused control.

**Contract reused · approval.** SyStateBlock loading (skeleton, not spinner). SyButton loading: label persists, aria-busy, focus kept.

### 5 · DECIDED — Can't-read size and placement

**Decision.** Pane size, the main landmark's sole content, its heading at SyStateBlock's default h2, with no h1 in this state. Line Studio couldn't read {location}. The location is plain text. Retry re-runs resolution: on failure the block stays with a new Trace ID; on success the Resolved state replaces it.

**Why — and source.** Pane, because nothing else is on the surface: the read that failed is the one that would have supplied the name. Inline row belongs to a list and panel to a part of a surface (OP-08 uses inline row only in the Picker list).

**Contract reused · approval.** SyStateBlock error, as amended 2026-12-25: heading, location, Trace ID after its label, Retry; announced once, by Retry when it takes focus, otherwise as an assertive live region.

### 6 · DECIDED — Remaining copy

**Decision.** Seven new strings, listed in the copy table: three tab titles, the loading label, the zero-Language heading and line, and the error line. Retry and Trace ID are the contract's own labels. Can't open the project is fixed.

**Why — and source.** Commission §8 leaves every other string open. Each new string states a fact; none names a feature that does not exist or promises a later one.

**Contract reused · approval.** None. Copy only.

### 7 · DECIDED — Components

**Decision.** SyStateBlock and SyButton. No pattern, no icon, no new contract.

**Why — and source.** Commission §9 expected none. Each component not used is listed with its reason below.

**Contract reused · approval.** Two frozen Phase 1 primitives.

### 8 · DECIDED — Focus on arrival

**Decision.** Client-side navigation into the surface (from Open): focus moves to the h1 once the resolved state renders. A document load (refresh, bookmark, copied URL, restored tab): focus is not moved. If can't read appears after Open, Retry takes focus. See the focus table.

**Why — and source.** After Open, the focused control no longer exists, and §04 §3 deferred its successor to the Open slice. The h1 is first in visual order and names what opened. On a document load the browser already places focus at the start of the page, and moving it would override the user agent.

**Contract reused · approval.** SyStateBlock's rule: its action takes focus only when the user's action caused the state. Focusable h1: approval WE-A3.

### 9 · DECIDED — Responsive

**Decision.** One column at all four breakpoints, identical content. At bp.sm nothing is disabled, because there is no editor to disable, and no explanation is shown for a restriction that does not exist. Retry stays available everywhere. No content maximum width.

**Why — and source.** WS-05 removes the shell's pane rules from this surface. The bp.sm rule is honoured as written, and it has nothing to act on here. The maximum-width rules are shell-scoped, as §04 §8 found.

**Contract reused · approval.** Foundations §13 ranges and the bp.sm rule. No pane rule applied.

## Copy — every string the surface uses

| Where | Text | Status |
|---|---|---|
| Tab title — resolved | {name} — Sayva Studio | DECIDED |
| Tab title — loading | Opening the project — Sayva Studio | DECIDED |
| Tab title — can't read | Can't open the project — Sayva Studio | DECIDED |
| h1 — resolved | {name} | DATA |
| Loading accessible name | Opening the project | DECIDED |
| Zero-Language heading | No languages yet | DECIDED |
| Zero-Language line | This project is open and has no sign languages. | DECIDED |
| Error heading | Can't open the project | FIXED |
| Error line | Studio couldn't read {location}. | DECIDED |
| Trace ID label | Trace ID | CONTRACT |
| Error action | Retry | FIXED |
| main accessible name | none — the h1, or Retry's description in can't read, already says the heading | DECIDED |
| Not here (never on this surface) | Can't find that project | FIXED |

## Focus on arrival

| When | Focus | Why |
|---|---|---|
| Client-side navigation from Open — resolved | Focus moves to the h1 (programmatically focusable, not a Tab stop) once the resolved state renders. The ring follows the global focus-visible rule (A05): it shows when Open was activated from the keyboard. | The Open that held focus is gone. The h1 is first in visual order and names the Project. |
| Client-side navigation from Open — can't read | Retry takes focus. | The file became unreadable between Open's check and this render. Open caused the state, so SyStateBlock's own rule applies. |
| Document load — refresh, history, bookmark, copied URL, restored tab | Focus is not moved, in any state. It stays where the browser places it, at the start of the page. | Moving focus on page load overrides the user agent. The first content is the h1 or the error heading either way. |
| Document load — can't read | Retry does not take focus. | No action on this surface caused the state. The error is read as page content, so it is not announced twice. |
| While loading | No focus is placed until a resolved or error state renders. | The skeleton holds nothing focusable. |
| After Retry | Fails: focus stays on Retry. Succeeds: focus moves to the h1. | SyButton's loading keeps focus during the attempt. On success the focused control is gone, so focus moves to the h1, as it does after Open. |

## Responsive — four canonical breakpoints

| Breakpoint | Range | Behaviour |
|---|---|---|
| `bp.xl` | ≥ 1728px | One column. Same content as every other range. No content maximum width (shell-scoped, §04 §8). |
| `bp.lg` | 1280–1727px | One column. Unchanged. |
| `bp.md` | 900–1279px | One column. Unchanged. |
| `bp.sm` | < 900px | One column. The canonical rule disables editors with an explanation; there is no editor, so nothing is disabled and no explanation is shown. Retry stays available, because re-reading a file is not editing. |
| `all` | zoom · touch | The name wraps and is never truncated. At 200% zoom a bp.lg window falls into the bp.sm range, and nothing changes. Retry keeps a 44px touch target. No shell pane rule is applied (WS-05). |

## Accessibility annotations

| Area | Rule |
|---|---|
| Landmarks | One main, without an accessible name. No banner, navigation or complementary landmark. |
| Headings | Resolved: h1 Project name, h2 No languages yet. Can't read: h2 Can't open the project, SyStateBlock's default; no h1. Loading: no heading. |
| Live regions (A16) | Error announced once, per SyStateBlock's contract: by Retry when it takes focus, otherwise as an assertive live region. The zero-Language heading and line are page content, not a live region: after Open, focus on the h1 brings them in reading order. Loading carries its accessible name and aria-busy and makes no announcement of its own. Nothing announces twice: on a document load the state is page content, not a change. |
| Focus | 2px accent ring at 2px offset, never removed, including on the programmatically focused h1. Focus order follows visual order. |
| Tab stops | Resolved: none. Can't read: Retry, the only one. |
| Keyboard | No keyboard map of its own. Retry takes Enter or Space through SyButton. Shell keys ⌥1…7 ⌘L ⌘\ ⌘/ F6 have nothing to act on, and ⌘K reaches nothing because SyPalette is deferred. No shortcut returns to the Picker (WS-05). |
| Colour (P5) | Every state is carried by its heading text. The error is never conveyed by colour alone. |
| Reduced motion | The skeleton is static under prefers-reduced-motion: nothing loops (§16). |
| AC13 | Two frozen primitives, three type tokens (heading.lg, heading.md, body), no new colour, shadow, radius, icon or pattern. |

## Components

**Used — two primitives, no patterns, no icons.** **SyStateBlock** — `loading` (pane), `error` (pane). **SyButton** — Retry, secondary, inside the error block, using its contracted `loading` state while resolution re-runs. The Project name heading is screen-local markup on the `heading.lg` type token, which the handoff already classes as screen-specific composition. So are the zero-Language heading and line, on `heading.md` and `body`. **New component contracts required: none.**

**Evaluated and not used.** **Excluded by WS-05:** SyAppShell, SyScopeBar, SyCollection, rail icons. **Not binding here and not needed:** SyEntityHeader (deferred; its version, actor and primary action have nothing to show). **Not applicable:** SyStatusBadge (lifecycle display is excluded), SyEntityRef (needs a type glyph, an ID and a state), SyField (nothing is editable — rename is not designed), SyDrawer and SyDialog (no work and no decision), SyMenu (icon-only trigger, no action registry), SyMetric and SyConfidence (nothing measured), SyPalette (deferred). **Not used for the zero-Language state:** SyStateBlock `first-run` — its anatomy names one next action, and no action is permitted here (Decision 3). **Uncontracted, unusable:** SyToast, SyInlineBanner (O3).

## Compliance report — commission, section by section

| Commission | Requirement | Status | Where |
|---|---|---|---|
| §1 | Shows that a Project is open; temporary; replaced by the shell | SATISFIED | Resolved state · badge |
| §1 | Nothing offered beyond showing the Project is open | SATISFIED | Decision 7 — no action anywhere but Retry |
| §2 | Entry only at /workspace/{projectId}; all arrival paths | DOCUMENTED | F1 · focus table |
| §2 | Not here never renders this surface | DOCUMENTED | F7 — server-side; no visual |
| §2 | No return control | SATISFIED | Structure — no link, control or shortcut |
| §3 | Not SyAppShell; no rail, scope bar, sidebar, inspector, panes | SATISFIED | Structure |
| §3 | Landmarks, headings, order | SATISFIED | Decision 1 · structure trees |
| §4 | Shows the name; how it is presented; what else is shown | SATISFIED | Decision 2 |
| §4 | No lifecycle state | SATISFIED | Decision 2 |
| §5 | Zero-Language state supported; form and copy | SATISFIED | Decision 3 · copy table |
| §5 | Action cannot create a Language or return | SATISFIED | No action, and none required — Decision 3 |
| §5 | Uses SyStateBlock or not — stated | SATISFIED | Decision 3 — not SyStateBlock; screen-local text |
| §6 | Whether loading is shown; skeleton, not spinner | SATISFIED | Decision 4 |
| §6 | Accessible loading label | SATISFIED | Opening the project |
| §7 | Frozen error state, exact heading, location, Trace ID, Retry | SATISFIED | Decision 5 · Can't read tree |
| §7 | Size and placement | SATISFIED | Pane, sole content |
| §7 | Retry re-runs the resolution | DOCUMENTED | Decision 5 — behaviour, not drawn |
| §8 | All remaining copy | SATISFIED | Copy table |
| §9 | Components list; exclusions honoured | SATISFIED | Components |
| §10 | Focus on arrival, from Open and from a URL | SATISFIED | Focus table |
| §10 | Error present on arrival | SATISFIED | Focus table rows 2 and 4 |
| §11 | Behaviour in each of four ranges; no shell pane rules | SATISFIED | Responsive table |
| §12 | 44px, 200% zoom, P5, A16, AC13 | SATISFIED | Accessibility annotations |
| §12 | Shell-furniture keys have nothing to act on | SATISFIED | Accessibility — Keyboard |
| §13 | URL unchanged; not route twelve; no shell route | SATISFIED | F1, F18 — no route proposed |
| Blocked | Not-found announcement transport | NOT FOR DESIGN | Untouched — Project owner |
| Blocked | Concurrent editing · newer schema · tolerant reads · shell URLs · SyScopeBar, D6 | NOT FOR DESIGN | Untouched |

## Approved — readings of frozen contracts

- **WE-A2 — Heading level set by placement.** SyStateBlock's contract says its heading is real but does not fix its level, and the frozen component renders h2 to h6 only. The can't-read block therefore keeps its default h2, even as the surface's only content, and that state has no h1; the main landmark has no accessible name (Decision 1). The zero-Language heading is screen-local text, an h2 under the Project name's h1. No level is overridden and no contract is changed.
- **WE-A3 — The h1 as a programmatic focus target.** Focus moves to a non-interactive heading after client-side navigation from Open. No design source names a heading as a focus target. It adds no Tab stop and no component, and it fills the arrival target §04 §3 deferred to the Open slice. Listed under AC13 so it is reviewed rather than assumed.

## What this section does not decide

- Not-found announcement transport — how Can't find that project reaches the Picker after a workspace URL returns to /. Untouched (OP-08).
- Concurrent editing — the same Project open in two tabs.
- Newer schema version — can't read until it can be told apart from an unreadable file.
- Tolerant repository reads.
- The shell's URLs, and whether its routes carry the ProjectId.
- SyScopeBar and D6 — untouched.
- Skeleton motion outside prefers-reduced-motion — SyStateBlock does not specify it, and this section does not add it.
- Any delay before the loading state appears — not designed. Loading is shown while resolution is pending, and no threshold is invented.
- The shell's own zero-Language entry state — a separate shell concern (§04 §2); this surface does not set its precedent.

## Phase 3 amendment — a folder this Studio can't use

**Added 2026-12-27**, applying [ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-12. Everything above is kept as written.

- **State:** another Studio owns the folder, or ownership can't be established there.
- **Shown as** the existing error state: "Studio can't use this folder", the reason, and Retry. The tab title uses the same heading.
- **Nothing else is added.** WS-05 stands: no way back to Projects, and no Languages.
- **The wording was approved by the Owner** on 2026-12-29, as on the Picker ([wording review](./phase-3-copy-review.md), W70 to W73). *(Corrected 2027-01-01: this still said that it waits for the review.)*

### Added 2026-12-28 — the Languages summary and its link

It applies [ADR-004](../adr/ADR-004-project-management-is-pre-shell.md) WS-09. The Owner approved the link and the indicator (N2), built from existing patterns.

| State | What it shows |
|---|---|
| **No Languages** | The approved text, unchanged, and below it the link `Manage languages` |
| **Languages** | "1 language" or "12 languages", one sentence, and the link. No names. |
| **Languages can't be read** | An error block with the file, the trace ID and its own Retry, and the link. The Project's name stays above it. |
| **Partly deleted** | The error state: "Can't open the project", the reason, and Retry. No link. |

- **The link is the only new Tab stop.** It is underlined, so colour isn't its only sign.
- **Focus on arrival** still goes to the Project's name. After a Retry of the Languages, focus returns to that Retry if it failed again, and goes to the Project's name if it worked.
- **There is still no way back to Projects** (WS-05).
- **The link leads to the [Language Management area](./phase-3-language-management-design-proposal.md).** Its heading has focus on arrival.
- **The words of this summary** were approved by the Owner on 2026-12-29 ([wording review](./phase-3-copy-review.md)). *(Corrected 2027-01-01: this still said that they wait for the review.)*

# Phase 3 — Recovery on the Project Picker: Approved Design (P9c)

> **OWNER APPROVED on 2026-12-28,** with every recommendation C1 to C5 and five requirements that the Owner added. Requirements 3, 4 and 5 are about this page, and this version contains them.
> What is built and tested is in the [implementation plan](./phase-3-implementation-plan.md#results), not here.

**Drawings:** [phase-3-design-proposals.html](./phase-3-design-proposals.html), frames **R1 to R8**. Open the file in a browser.
**Related:** [Owner Decision Register](./phase-3-owner-decision-register.md) · [ADR-004](../adr/ADR-004-project-management-is-pre-shell.md) WS-07, WS-08 · [ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md) WL-12, WL-16, WL-21, WL-22 · [Picker design](./phase-2-project-picker-design.md)

## Contents

- [What stays as it is](#what-stays-as-it-is)
- [What is new](#what-is-new)
- [The notices](#the-notices)
- [Finishing a deletion](#finishing-a-deletion)
- [Who confirms](#who-confirms)
- [Dismissing a notice](#dismissing-a-notice)
- [Checking again, and looking by hand](#checking-again-and-looking-by-hand)
- [When recovery is unavailable](#when-recovery-is-unavailable)
- [Window width, keyboard and screen readers](#window-width-keyboard-and-screen-readers)
- [What is left out on purpose](#what-is-left-out-on-purpose)
- [Added while building](#added-while-building)
- [What was decided](#what-was-decided)

---

## What stays as it is

- **Everything approved for the Picker:** the list, its order, Open, Create, Duplicate, Delete, their words and their focus rules.
- **"Needs your attention"** stays below the list, and is there only when there is something in it. It stays when the list can't be read.
- **On page load** it takes no focus and announces nothing.
- The primitives: `SyButton`, `SyDialog`, `SyStateBlock` and text. No icons, no menu, no new colours.

Screens3 is the visual baseline. It doesn't draw this section. The approval of 2026-12-28 covers the frames R1 to R8 and this text.

## What is new

1. Each notice gets a short title, one or two sentences, and the buttons that apply to it.
2. A stopped deletion can be reviewed and finished.
3. `Check again`, where looking again can change something.
4. The notice of a copy that can't be confirmed can be dismissed. It moves to "Dismissed notices", and nothing else changes.

## The notices

| Notice | Frame | It says | Button |
|---|---|---|---|
| **A deletion stopped** | R1 | How many languages were deleted, and that the Project can't be used | `Review and finish…` |
| **Its record is damaged** | R4 | That Studio can't tell what was agreed, and where the files are | `Check again` |
| **A copy that can't be confirmed** | R1 | That it may exist, and how to look | `Check again`, `Dismiss` |
| **A copy that was changed** | R1 | As today | `Keep this copy`, as today |
| **Files that Studio doesn't recognise** | R1 | Up to 20 names, how many more, and that Studio never deletes them | `Check again` |
| **Recovery records can't be read** | R5 | What doesn't work until they can | `Retry` |

Order: stopped deletions first, then copies, then files. What stops the author most comes first.

## Finishing a deletion

`Review and finish…` reads the record and the folder, then opens a dialog (R2):

- **Deleted already** and **Will be deleted now**, each by name
- That it can't be undone
- A confirm button that names what it deletes: `Delete 3 languages and the project`
- `Cancel`, which changes nothing

| What happens next | What it shows |
|---|---|
| It worked | The dialog closes, the notice goes, and the page says "Deleted Winter Pilot" |
| Something changed since the review | Nothing is deleted. The new list is shown, and must be confirmed again. |
| **A file was changed, or one appeared, after the deletion began** (R3) | Nothing is deleted. The file is named, and the button becomes `Check again`. |
| Another program has a file open | Nothing is deleted. The reason, and `Check again`. |
| It stopped again | The dialog closes. The notice stays, with the new count. |
| It was finished in another tab | The dialog closes, and the list is read again |
| Studio can't delete safely here (R6) | The button is disabled from the start, with the reason (T21) |

**T21 binds here without exception (requirement 5).** The button is enabled only where Studio can remove exactly the files that it checked. Today that is Windows. Everywhere else, and wherever the removal helper can't run, it stays disabled. The server refuses as well, so an enabled button alone deletes nothing.

**Studio never finishes a deletion by itself:** not at startup, not when the page loads, and not when another Project is deleted.

## Who confirms

T6 asks for a confirmation by the local operation owner. Studio has no accounts, so it can't check a person.

- What it can check, it does: only the one Studio that owns the folder shows this, and only on this computer.
- The rest is said by the person. The dialog names the folder: *"By continuing, you confirm that you look after the projects in projects on this computer."* It says the folder's own name. The full path was removed on 2026-12-29, and the header still shows it.
- **The Owner decided that this sentence is enough (C2).** A checkbox would add a step and check nothing more.

## Dismissing a notice

**Only the notice of a copy that can't be confirmed has `Dismiss`** (C3, requirement 3). The author has looked, and doesn't want to see it each time.

**Dismissing hides a notice. It says nothing about the copy.**

| It does | It never does |
|---|---|
| Moves the notice to "Dismissed notices" (R8) | Mark the operation as completed, confirmed, failed or absent |
| Writes down that the author dismissed the notice | Change or remove the operation's record. It is kept for good. |
| | Stop the question. Studio still asks each time that Project is duplicated. |
| | Count as a copy that was made |

- **"Dismissed notices" can always be found.** It is below "Needs your attention", with the number of notices in it. It is there even when nothing else needs attention, and after a restart.
- Each notice in it says that the copy still isn't confirmed. `Check again` works there too.
- **If the evidence changes, Studio believes the evidence.** A copy that turns out to be exactly as recorded is confirmed, as always. A copy that turns up changed appears in "Needs your attention" again, because that is a different notice.
- No dialog asks first, because nothing is lost.
- There is no `Dismiss` for a stopped deletion, a changed copy, unknown files or unreadable records. Each of them stops something, or needs to be looked at.

## Checking again, and looking by hand

`Check again` reads the folder and the records again. It never deletes, moves or repairs anything.

| Notice | What the author can do by hand | What `Check again` then finds |
|---|---|---|
| A copy that can't be confirmed | Look for it in the list and open it | If the file is exactly as recorded, the notice goes |
| Unknown files | Look at them, then move or remove them in the folder | They are gone from the notice |
| A changed file in a deletion | Put the old one back, or move it away | `Review and finish…` works again |
| A damaged record | Restore it from a backup, if there is one | The normal review |

- If nothing changed, it says "Nothing has changed", politely. Otherwise a button that seems to do nothing looks broken.
- Unknown files inside a Project's folder also say which Project can't be deleted or copied because of them.

## When recovery is unavailable

Frame R5. The records can't be read, or `recovery/` is a link.

- **Doesn't work:** Duplicate, Delete, and showing or changing languages. Without the records, a half-deleted Project would look complete.
- **Still works:** the list, Open and Create.
- It is an error block with its own trace ID and `Retry`. The other notices that don't need the records stay below it.

## Window width, keyboard and screen readers

| Topic | Rule |
|---|---|
| **Below 900px** (R7) | Every notice can be read. `Review and finish…`, `Keep this copy` and `Dismiss` are disabled with the Picker's own kind of sentence. `Check again` and `Retry` work, because they only read. |
| **Tab order** | After the list, in the order shown |
| **The dialog** | Focus goes to the dialog, not to its red button. `Esc` cancels. Focus returns to `Review and finish…`. |
| **A notice went away** | Focus goes to the next notice's button, or the section's heading, or the page's heading |
| **A notice was dismissed** | The same. "Notice dismissed. The copy still isn’t confirmed", polite. |
| **"Dismissed notices"** | A native disclosure. It is closed at first, and one Tab stop. |
| **Loading in the dialog** | "Checking what is left", polite. The confirm button is busy. |
| **An error in the dialog** | Assertive, once |
| **Finished** | "Deleted Winter Pilot", polite, as for any deletion |
| **Structure** | A section with a heading, and a list. Each notice has a heading, so it can be found by headings. |
| **Buttons with the same words** | Each notice is a group, named by its title, so a screen reader says which one a button belongs to |
| **Long names** | They wrap. Nothing is cut. |

## What is left out on purpose

- **No "delete these files" for unknown files (T12).** The register forbids it.
- **No "keep what is left" for a stopped deletion.** The Owner deferred it, and it isn't part of Phase 3 (C4, requirement 4). A stopped deletion can be finished, or left as it is.
- **No way to call an uncertain copy done.** Dismissing its notice doesn't.
- **No automatic repair,** and no "fix all".

## Added while building

**OWNER APPROVED, 2026-12-29.** The [wording review](./phase-3-copy-review.md) has the complete list, in the approved form. Five newer texts there still wait for a review.

| When | What it says |
|---|---|
| **What is left of a stopped deletion can't be read** | "Studio can’t read what is left of it, so it can’t finish this yet.", and where the files are |
| **The deletion stopped once more** | "Deleting Winter Pilot stopped again", for a screen reader only |
| **A changed copy that isn't a project any more** | "Something changed it. It can’t be duplicated, and it doesn’t open as a project." It has `Check again`. |
| **An unknown file in the recovery folder** | "Studio can’t identify “notes.txt”", and that no project can be duplicated until it is moved |
| **A link in the projects folder** | "“Shared” is a link", and that Studio doesn't follow links |
| **A button on a notice failed** | "Can't keep this copy", "Can't dismiss this notice", with the reason and the trace ID |
| **Below 900px** | "Keeping a copy needs a window at least 900px wide.", and the same for dismissing a notice |
| **A project file can't be read (T29)** | "Studio can’t read this file: {file}.", what to do first, that other readable projects remain available, a trace ID, and `Check again`. *Wording approved 2026-12-29 (N1, N2).* |
| **Nothing can be written on this computer** | `Keep this copy` and `Dismiss` are visible and disabled, at every width, with the reason beside them. *Without the Windows component: P1, approved 2026-12-29. On other systems, since 2026-12-31: a reason of their own, [wording not reviewed yet](./phase-3-copy-review.md#added-on-2026-12-31).* |

## What was decided

**All of these are OWNER APPROVED, 2026-12-28.**

| # | Decision |
|---|---|
| **C1** | The drawings have visual approval. R8 draws requirement 3. |
| **C2** | The sentence in the dialog is enough as the owner's confirmation (T6) |
| **C3** | An author may dismiss the notice of a copy that can't be confirmed. It is recorded as dismissed by the author, claims nothing about the copy, and stays findable. |
| **C4** | Keeping what is left of a half-deleted Project is **DEFERRED, and excluded from Phase 3** |
| **C5** | The wording is approved |

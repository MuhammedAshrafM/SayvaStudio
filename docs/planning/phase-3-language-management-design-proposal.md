# Phase 3 — Language Management: Approved Design (P9b)

> **OWNER APPROVED on 2026-12-28,** with every recommendation B1 to B8 and five requirements that the Owner added. This version contains them.
> What is built and tested is in the [implementation plan](./phase-3-implementation-plan.md#results), not here.

**Drawings:** [phase-3-design-proposals.html](./phase-3-design-proposals.html), frames **L1 to L14**. Open the file in a browser.
**Related:** [Owner Decision Register](./phase-3-owner-decision-register.md) · [ADR-004](../adr/ADR-004-project-management-is-pre-shell.md) WS-09 · [ADR-005](../adr/ADR-005-opening-a-project-the-workspace-url.md) OP-13 · [ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md) WL-17, WL-23

## Contents

- [What the baseline does and doesn't say](#what-the-baseline-does-and-doesnt-say)
- [What the Owner added](#what-the-owner-added)
- [The two places](#the-two-places)
- [Screens and states](#screens-and-states)
- [Creating a language](#creating-a-language)
- [Editing, saving and leaving](#editing-saving-and-leaving)
- [Conflicts](#conflicts)
- [Lifecycle](#lifecycle)
- [Window width](#window-width)
- [Keyboard and focus](#keyboard-and-focus)
- [What a screen reader hears](#what-a-screen-reader-hears)
- [Gaps in the design system](#gaps-in-the-design-system)
- [Added while building](#added-while-building)
- [What was decided](#what-was-decided)

---

## What the baseline does and doesn't say

**Screens3 is the approved visual baseline.** From it come the type, the colours, the quiet borders, the table look, the badges, the drawer and the density.

**Screens3 doesn't draw any screen of this area.** It draws Vocabulary and the Sign Editor, and it specifies the Picker and the Workspace Entry in words. The approval of 2026-12-28 covers the frames L1 to L14 and this text, and nothing more.

The clickable prototype shows a Languages screen too. It was used for direction only. **It differs from the decisions in three ways,** and the decisions win:

| The prototype shows | Decided |
|---|---|
| The shell around it: rail, sidebar, sections | An area before the shell (P9a) |
| "Delete this language" | Not in Phase 3 (P19a) |
| A cover image | Waits for the Asset Library |

## What the Owner added

| Requirement | Where it is met |
|---|---|
| 1. Drafts survive the browser's Back and Forward | [Editing, saving and leaving](#editing-saving-and-leaving), frame **L13** |
| 2. Below 900px, what was already edited can be saved or discarded, and nothing new can be edited | [Window width](#window-width), frame **L14** |
| 3. Unresolved Duplicate records stay for good, and can always be found | [Recovery design](./phase-3-picker-recovery-design-proposal.md#dismissing-a-notice) |
| 4. Keeping a partly deleted Project is deferred | [Recovery design](./phase-3-picker-recovery-design-proposal.md#what-is-left-out-on-purpose) |
| 5. T21 is kept strictly | Nothing on these screens deletes anything. [Recovery design](./phase-3-picker-recovery-design-proposal.md#finishing-a-deletion) for the Picker. |

## The two places

| Path | What it is |
|---|---|
| `/workspace/{projectId}/languages` | The list |
| `/workspace/{projectId}/languages/{languageId}` | One language: its overview and its settings, on one page |

- **One page for overview and settings.** In this phase a language is a code, names, locales and a state. Two pages would show the same few facts twice.
- **Going up:** the list links to the Project's Workspace Entry, by its name. A language links to the list. **Neither is a way back to Projects** (WS-05).
- No rail, scope bar, sidebar or icons.

## Screens and states

| Frame | State | What it shows |
|---|---|---|
| **L1** | The list | Name, state, code, locales, updated. In order of code. The name is the link. Archived languages stay in the list, with their badge. |
| **L2** | Empty | "No languages yet", and `New language` |
| **L3** | Loading | The skeleton of `SyStateBlock`. The heading and the Project's name come with the list. |
| **L4** | One language can't be read | The whole list is replaced by one error (T4): the file, what to do, the trace ID, `Retry`. No `New language`, because Studio can't tell which codes are taken. |
| **L5** | Creating | A drawer beside the list |
| **L6** | A language | Overview on top, form below |
| **L7** | Unsaved changes | `Save changes` and `Discard changes` |
| **L8** | Leaving with unsaved changes | A dialog |
| **L9** | A conflict | Both values for every field |
| **L10** | Archived | Read-only text, and `Restore` |
| **L11** | The language isn't here | Said in place (P11), with a link to the list |
| **L12** | Below 900px | Read and open only |
| **L13** | Back again with a kept draft | "Your unsaved changes are still here." |
| **L14** | Below 900px with unsaved changes | The fields can be read. `Save changes` and `Discard changes` work. |

These use what exists already, in the same words as the Workspace Entry: another Studio owns the folder, the Project is partly deleted, and the Project can't be read. A copy that isn't settled shows its languages, and refuses changes with the reason.

## Creating a language

1. `New language` opens the drawer. `Name`, `Code`, `Base locale` and `Other locales`.
2. Nothing is checked while typing. `Create language` shows **every** problem at once, each at its field.
3. An unknown locale gets advice, not a refusal (P4b).
4. The new language is a **Draft**. Its page opens.

- The helper text says that the base locale can't be changed later (P12), **before** it is chosen.
- If the answer is lost, pressing again returns the same language (N4).
- A failed write keeps the drawer and everything typed.
- **Following a link, or Back and Forward, keeps what was typed.** `New language` then opens with it, and says "What you typed before is still here." The operation ID is kept with it, so an answer that was lost still can't create a second language.
- `Cancel` and `Esc` discard it, as on the Picker.
- The drawer stays beside the list. A long message wraps in it.

## Editing, saving and leaving

- **Nothing is saved until `Save changes` (P17a).** The two buttons and "You have unsaved changes" appear with the first change, and go when it is undone.
- **Locales:** each one is a row with its name. The base locale's row has no `Remove`, and says why.
- **An added locale is shown in its usual spelling,** as it will be stored: `en-gb` becomes `en-GB`.
- **Removing a locale** asks nothing, because nothing is lost (P3). Its text moves to "Kept from removed locales", with `Add again`.
- **After a save** the page says "Saved", and the new facts are on top.
- **A failed save** keeps every change on the page, with an error and `Retry`.

**Leaving with unsaved changes (P17b)**

| How | What asks |
|---|---|
| Closing the tab, reloading, another site | The browser, in its own words. Studio can't change them. |
| A link inside Studio | The dialog of L8: `Stay` or `Leave without saving` |
| **Back or Forward inside Studio** | **Nothing asks.** Next.js gives no way to stop it. The draft is kept instead. |

**The kept draft (requirement 1, B5)**

- **The tab keeps it** (`sessionStorage`), from the first change, one draft for each language. It isn't written to the projects folder, and no other tab sees it.
- When the author returns, the form has their values, and the page says "Your unsaved changes are still here." `Save changes` and `Discard changes` work as before.
- **It remembers what the author started from.** If the language was changed somewhere else meanwhile, saving finds the conflict (L9). Nothing is overwritten silently.
- It ends when the changes are saved, discarded, or left with `Leave without saving`. Closing the tab ends it too. A browser that reopens its closed tabs may bring it back.
- A draft that can't be read, or that changes nothing any more, is dropped.
- Text in `Add a locale` isn't part of the draft until `Add` is pressed.
- **If the browser refuses to store it,** Studio still keeps it in memory. Back and Forward inside Studio stay safe. Only a reload loses it, and the browser asks first.
- **If the language was archived meanwhile,** its page is read-only and says "Your unsaved changes are still here. Restore this language to save them." `Discard changes` is there too.

## Conflicts

The same language was changed in another tab, or by another Studio session, after this page read it (P18).

- **Nothing was saved.** The block says so first.
- Every field in conflict shows `Yours` and `Saved now`. **Nothing is chosen in advance.**
- `Save these choices` waits until every field has a choice.
- Changes that don't conflict are kept, and aren't asked about.
- If it changes again meanwhile, the author is asked again.

## Lifecycle

| State | Badge | Command | Afterwards |
|---|---|---|---|
| Draft | `○ Draft` | `Activate` (P14) | Active |
| Active | `● Active` | `Archive` | Archived, read-only |
| Archived | `▣ Archived` | `Restore` (P15) | Active |

- **No dialog for any of them.** Each can be undone or is harmless, and `SyDialog` is for blocking decisions only.
- **A Draft can't be archived,** and there is no way to delete a language. Neither is shown as a disabled button.
- With unsaved changes, the command is disabled, and says "Save or discard your changes first."
- The state is always told by the word, never by colour alone.

## Window width

| Width | Behaviour |
|---|---|
| Below 900px | Read and open only. Commands are visible and disabled, with the reason. The table becomes a list: name, code, state. The language page shows text, as L10. |
| 900px and more | Everything. The form is one column, and no wider than is easy to read. |

- **At 200% zoom** the first row usually applies, as on the Picker.
- **`New language` that is open already when the window is made narrow** follows the same rule as L14: the fields can be read, and `Create language` and `Cancel` work.

**Unsaved changes in a narrow window (requirement 2, L14)**

| Works | Doesn't work |
|---|---|
| `Save changes`, `Discard changes`, `Retry` | Typing in any field |
| Choosing between two values in a conflict, because that finishes the save | `Add`, `Remove` and `Add again` for locales |
| The question before leaving | `Activate`, `Archive`, `Restore` |

- The page says once: "Editing needs a window at least 900px wide. You can still save or discard what you changed."
- `Add`, `Remove` and `Add again` aren't shown, as L14 draws it. The state's command stays, disabled with its reason.
- The fields keep their place and their values, so widening the window continues where the author was.
- Once saved or discarded, the page is L12's kind of page: text only.

## Keyboard and focus

| Situation | Focus goes to |
|---|---|
| Opening the list or a language by a link | The page's heading |
| Loading a page directly | Nowhere |
| Opening the drawer | `Name`. `Esc` closes it, and focus returns to `New language`. `Ctrl+Enter` creates. |
| `Create language` refused | The first field with a problem |
| A language was created | The heading of its page |
| `Save changes` succeeded | The heading, because the buttons go away |
| A save was refused, or conflicts | The first field with a problem, or the conflict's heading |
| Removing a locale | `Remove` of the next row, or `Add a locale` |
| `Activate`, `Archive`, `Restore` | The command that takes its place. After `Restore` with unsaved changes, the page's heading, because `Archive` is disabled then. |
| The dialog of L8 | The dialog. `Esc` is `Stay`. |

- Tab order is the reading order. The only shortcut is the drawer's `Ctrl+Enter`.
- Every target is at least 44px on touch, and has the 2px focus ring.

## What a screen reader hears

| When | What | How |
|---|---|---|
| Loading | "Loading languages" | Polite |
| Unreadable, or a failed write | The error's heading and text | Assertive, once |
| Fields refused | "2 fields need your attention", then each message with its field | Assertive, once |
| Advice on a locale | With its field only | Not announced |
| The first unsaved change | "You have unsaved changes." | Polite, once |
| Returning to a kept draft | "Your unsaved changes are still here." | Polite, once |
| Saved | "Saved" | Polite |
| A conflict | "This language was changed somewhere else. Nothing was saved." | Assertive, once |
| A state changed | "Emirati Sign Language is active." | Polite |
| Not here | Nothing extra: it is the page's heading | — |

- Landmarks: one `main`, named by the heading. The table has a name and real column headers.
- The page title names the place: "Emirati Sign Language — Languages — Sayva Studio".

## Gaps in the design system

The Owner approved the first one (B7). The others use what exists, and add no component.

| Gap | Where | What is done |
|---|---|---|
| `SyField` takes no language or direction | A name in Arabic, inside an English page | `SyField` takes `lang` and `dir` (B7). A screen reader needs `lang` to pronounce it. |
| No table component. `SyCollection` isn't built, and isn't needed for a handful of rows. | L1 | A plain HTML table with today's tokens |
| No choice between two values | L9 | Native radio buttons in a named group |
| `SyDialog` has no approved width | L8 | None yet. A dialog is as wide as the window, as on the Picker (V-2). |
| No typeface token for code | Codes and locales | Open since the audit (D13). The system's own font is used until then. |

## Added while building

**OWNER APPROVED, 2026-12-29.** The [wording review](./phase-3-copy-review.md) has the complete list, in the approved form. Five newer texts there still wait for a review.

| When | What it says |
|---|---|
| **A command failed** | "Can't create the language", "Can't save the changes", "Can't activate the language", and the same for archive and restore. Then the file and the trace ID. |
| **A required field is empty** | "Give the language a name.", "Give the language a code.", "Give the base locale, such as en." |
| **A name is only spaces** | "Write a name. Spaces alone aren’t a name." |
| **A code or a locale is malformed** | "Use 2–32 ASCII letters (A–Z or a–z), digits, and single hyphens. Start with a letter.", "“b@d” isn’t a language tag. Write one like ar or en-GB." |
| **A locale is there twice** | "You wrote “ar” more than once.", and in `Add a locale` "This language already has “ar”." |
| **A locale was added** | "German (de) was added.", for a screen reader only |
| **A renamed locale was removed meanwhile** | "This locale was removed somewhere else. Remove it here too, or discard your changes." |
| **A conflict was settled with every saved value** | "Nothing was changed. The saved values stay." |
| **The Project is a copy that isn't settled** | "Studio can’t confirm that this project was copied correctly, so its languages can’t be changed. “Needs your attention” on the Projects page says what to do." |
| **A stored language can't be changed on this system** | "Changing a language is turned off. …", and the reason. The language is shown as text, and `Save changes`, `Activate`, `Archive` and `Restore` are visible and disabled, at every width. *Wording approved 2026-12-29 (N4, N5).* |
| **A language can't be created on this system** | `New language` is visible and disabled, at every width, with its reason beside it. *2026-12-29. The wording is approved: without the Windows component N6, on other systems P3 (2026-12-30).* |

- **The question before leaving is as wide as the window,** like the Picker's dialogs. No width was ever approved (V-2).
- **The choices of a conflict** use the browser's own radio buttons, in the browser's own colour.

## What was decided

**All of these are OWNER APPROVED, 2026-12-28.**

| # | Decision |
|---|---|
| **B1** | The drawings have visual approval. L13 and L14 draw requirements 1 and 2. |
| **B2** | One page for a language's overview and settings, until languages have content |
| **B3** | The list links to the Workspace Entry, by the Project's name. It isn't a way back to Projects (WS-05). |
| **B4** | Archived languages stay in the same list, with their badge |
| **B5** | The tab keeps a draft, so that Back and Forward lose nothing |
| **B6** | The names in other locales are editable in this phase |
| **B7** | `SyField` takes `lang` and `dir` |
| **B8** | The wording is approved |

**Not in Phase 3:** deleting a language (P19a), a cover image, and anything that needs the shell.

**The [recovery interface](./phase-3-picker-recovery-design-proposal.md) is built first.** Only a Project with languages can be left half deleted, so finishing a deletion must be possible before languages can be created.

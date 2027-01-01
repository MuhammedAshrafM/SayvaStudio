# Phase 3 — Wording Review

> **Status: the 109 texts of the inventory are OWNER APPROVED** (Final Owner Decision Review, 2026-12-29). W68 and W69 were replaced later that day, by the Final Copy and Safety Follow-up. **N1 to N5 and N6 are OWNER APPROVED** with the wording of that follow-up. All of them are **IMPLEMENTED**.
> **P1 is OWNER APPROVED** since the Final Wording Review of 2026-12-29. **P2, P3, P4 and P5 are OWNER APPROVED** since 2026-12-30, and IMPLEMENTED. P4 and P5 replace "Nothing was copied.", also in W62. They are listed at the end.
> **Q1 to Q4 are OWNER APPROVED** since 2026-12-31, and IMPLEMENTED. Q3 and Q4 replace P5. **Q5 and Q6 are OWNER APPROVED** since 2027-01-01, exactly as written, and IMPLEMENTED ([below](#added-on-2026-12-31)).

**Related:** [Language Management design (P9b)](./phase-3-language-management-design-proposal.md) · [Picker recovery design (P9c)](./phase-3-picker-recovery-design-proposal.md) · [Drawings](./phase-3-design-proposals.html) · [Owner Decision Register](./phase-3-owner-decision-register.md)

## What this is

Every sentence that a person can see or hear in the P9b and P9c work, and that is neither in the approved drawings nor in the approved text of the two designs. There are **109 texts in 73 rows**.

- **How it was found:** a script read every text in the changed files of `apps/studio/src` and removed what the approved drawings and texts contain.
- **How it was checked again after the decision:** each of the 109 texts is in the code in its approved form. Every other text that a person can see is in the approved designs, or is listed at the end of this document.
- **Three groups are older than the two designs.** Delete, Duplicate and "The projects folder can’t be used" were built before the drawings, so they are listed too.
- **Left out:** messages that appear only in the server's log, names of locales (the browser supplies them), and file paths.

## What was decided

- 53 rows keep their words. 20 rows changed: W3, W6, W7, W8, W10, W15, W19, W20, W43, W49, W50, W51, W55, W56, W58, W65, W66, W68, W69, W72.
- Of those, 17 are the revisions that were proposed. W3, W10, W68 and W69 have the Owner's own wording. W50 and W65 are the two consistency corrections. W19 begins with W20's sentence, as its row said.
- All of them use curly apostrophes (’) now, and so does the older visible text of Studio. The prototype under `/ui-preview` is unchanged.

### W68 and W69 were replaced

The first wording of both described some cases wrongly. The Owner replaced it, and asked that a text is true wherever it appears. So the cases were separated as well:

| What happened | What is shown now |
|---|---|
| The question was answered already, or Studio was restarted since | **W68** |
| Studio's records say that a copy was made, kept or deleted by the author, and none is there now | **W69** |
| The records say that nothing was published, but a copy *is* there | **W69** |
| The request belongs to another project | **W69** |
| The records say that nothing was published, and none of its files is there | "No project copy was created." (P4) |
| The same, and some of its files are there | "The copy wasn’t finished. Some of its files remain in the Projects folder." (Q3) |
| The same, and Studio can't look | "The copy wasn’t finished. Some of its files may remain in the Projects folder." (Q4) |
| The records contradict each other, or the attempt isn't settled | "Studio can’t confirm the copy", as before (W64) |

- With W68 and W69 the drawer offers `Refresh the list`, not `Retry`. Both texts say to look first, and trying again can't change the answer. The button isn't new, but **it is a change in behaviour**.
- **One thing to know about W69:** in its first case the records do say that a copy was made once. The text claims less than that, never more.

The drawings L12 and L14 still show W19 and W20 as they were before. The later decision holds.

One more point is about W3. The help text below the same field is approved text from the drawings: "2 to 32 letters, digits and single hyphens. Unique in this project." After a mistake, both are visible, and they write the range in two ways.

## How to read it

- **L** and **R** numbers are the frames in the drawings. `{braces}` stand for a value.
- **Presentation:** a change affects only what is shown.
- **Presentation\*:** the same, but the sentence says what Studio does or refuses. New wording must keep that meaning.

## The inventory

| # | Approved wording | Screen and component | Appears when | Purpose | Type | Decision | A change affects |
|---|---|---|---|---|---|---|---|
| | **Languages: checks on what was typed** (P9b) | | | | | | |
| W1 | Give the language a name. | L5 · `NewLanguageDrawer`, Name | `Create language` with no name, or only spaces | Says what is missing | Validation | Kept | Presentation |
| W2 | Give the language a code. | L5, L6 · Code | Create or save with no code | Says what is missing | Validation | Kept | Presentation |
| W3 | Use 2–32 ASCII letters (A–Z or a–z), digits, and single hyphens. Start with a letter. | L5, L6 · Code | Create or save with a code that breaks the rule | Says the rule | Validation | **Changed.** The Owner’s own wording. Before: "Use 2 to 32 letters, digits and single hyphens". | Presentation |
| W4 | Give the base locale, such as en. | L5 · Base locale | Create with no base locale | Says what is missing | Validation | Kept | Presentation |
| W5 | “{value}” isn’t a language tag. Write one like ar or en-GB. | L5 · Base locale, Other locales. L6 · the locale’s row | Create or save with a tag that can’t be one, such as `b@d` | Says what is wrong, with an example | Validation | Kept | Presentation |
| W6 | You wrote “{value}” more than once. | L5 · Other locales | Create with the same locale twice | Says which one | Validation | **Changed** as recommended. Before: "“{value}” is there more than once". | Presentation |
| W7 | This language already has “{locale}”. | L6 · `Add a locale` | `Add` with a locale that the language has | Says why nothing was added | Validation | **Changed** as recommended. Before: "“{locale}” is already here". | Presentation |
| W8 | Write a name. Spaces alone aren’t a name. | L6 · Name in a locale | Save with only spaces, or with the base locale’s name emptied | Says what is wrong | Validation | **Changed** as recommended. Before: "Write a name. It can’t be only spaces". | Presentation |
| W9 | This locale was removed somewhere else. Remove it here too, or discard your changes. | L6 · the locale’s row | Save a new name for a locale that was removed meanwhile | Explains, and gives both ways out | Validation, recovery | Kept | Presentation* |
| W10 | Studio couldn’t confirm whether the language was created. Check the language list before trying again. | L5 · Name | Only when the kept draft in the browser was damaged | Gives a way out | Validation, recovery | **Changed.** The Owner’s own wording. Before: "This can’t be sent. Reload the page, then try again". It also covers a small change in behaviour: trying again then starts a new attempt, because the damaged one could never work. | Presentation* |
| W11 | 1 field needs your attention | L5, L6 · announcement | One field was refused | The approved “2 fields need your attention”, for one | Accessibility | Kept | Presentation |
| | **Languages: errors** (P9b) | | | | | | |
| W12 | Can’t create the language<br>Can’t save the changes<br>Can’t activate the language<br>Can’t archive the language<br>Can’t restore the language | L5, L6, L10 · `CommandFailed`, heading | The command failed, and nothing is wrong with a field | Says what failed. The reason, a trace ID and `Retry` follow. | Error | Kept, with curly apostrophes | Presentation |
| W13 | Studio couldn’t write {file}. | L5, L6, L10 · `CommandFailed` | The file couldn’t be written, or another program changed it | Names the file | Error | Kept, with curly apostrophes | Presentation |
| W14 | Studio can’t confirm that this project was copied correctly, so its languages can’t be changed. “Needs your attention” on the Projects page says what to do. | L5, L6, L10 · `CommandFailed` | Any change in a project that is a copy Studio can’t confirm | Explains the refusal, and where to go | Safety, recovery | Kept | Presentation* |
| W15 | Part of this project is already deleted, so it can’t be opened. “Needs your attention” on the Projects page says what to do. | Workspace Entry, L1 to L14 · error line | A deletion of the project stopped halfway | Explains why it doesn’t open | Safety, recovery | **Changed** as recommended. Before: "Part of this project was deleted already, so it can’t be opened". | Presentation* |
| | **Languages: drafts and narrow windows** (P9b, requirements 1 and 2) | | | | | | |
| W16 | What you typed before is still here. | L5 · `NewLanguageDrawer`, and announced | The drawer opens again with text that was kept | Explains why the fields aren’t empty | Instruction, accessibility | Kept | Presentation |
| W17 | Your unsaved changes are still here. Restore this language to save them. | L10 · `SaveBar`, and announced | The language was archived while it had unsaved changes | Says that nothing is lost, and what to do | Recovery, accessibility | Kept | Presentation* |
| W18 | Nothing was changed. The saved values stay. | L9 · announcement | `Save these choices` when every choice was “Saved now” | Says how the conflict ended | Accessibility | Kept | Presentation |
| W19 | Changing a language needs a window at least 900px wide. You can still save or discard what you changed. | L14 · above the form | Below 900px with unsaved changes | Says what still works | Instruction | **Changed** as recommended. Before: "Editing needs a window at least 900px wide. You can still save or discard what you changed". The first sentence is W20’s, as the review proposed. | Presentation* |
| W20 | Changing a language needs a window at least 900px wide. | L14 · every field. L12 · `Activate`, `Archive`, `Restore` | Below 900px | The reason why it is disabled | Disabled reason | **Changed** as recommended. Before: "Editing needs a window at least 900px wide". | Presentation |
| | **Languages: names, titles and small words** (P9b) | | | | | | |
| W21 | {Arabic (ar)} was added. | L6 · announcement | `Add` worked | Tells a screen reader that a row appeared | Accessibility | Kept | Presentation |
| W22 | Remove {Arabic (ar)}<br>Add again {fr} | L6 · names of the buttons | Always. The part in braces is only heard. | Tells equal buttons apart | Accessibility | Kept | Presentation |
| W23 | Languages<br>Locales | L1 · name of the table. Delete dialog · name of its list. L9 · name of a choice | Always | Names a table and a group | Accessibility | Kept | Presentation |
| W24 | Languages — Sayva Studio<br>Can’t find that language — Languages — Sayva Studio<br>Can’t read the languages — Sayva Studio | Browser tab · L1, L11, L4 | Always | Names the tab, in the approved pattern | Accessibility, instruction | Kept, with curly apostrophes | Presentation |
| W25 | just now<br>1 sign language<br>{name} is archived. | L1, L6 · times, the count, an announcement | Under a minute ago. One language. After `Archive`. | Forms of approved sentences that weren’t shown | Instruction, accessibility | Kept | Presentation |
| | **Workspace Entry: the way to Languages** (P9b) | | | | | | |
| W26 | Manage languages | Workspace Entry · link | The project opened | Leads to the list | Instruction | Kept | Presentation |
| W27 | 1 language<br>{count} languages | Workspace Entry · heading | The project has languages | Says how many | Instruction | Kept | Presentation |
| W28 | This project is open and has 1 sign language.<br>This project is open and has {count} sign languages. | Workspace Entry · line | The project has languages | The approved “… has no sign languages.”, with a number | Instruction | Kept | Presentation |
| | **Recovery on the Picker: dismissing** (P9c, requirement 3) | | | | | | |
| W29 | Dismiss | R1 · button on a copy that can’t be confirmed | Always, for this kind of notice | Hides the notice | Recovery | Kept | Presentation* |
| W30 | Dismissed notices ({count}) | R8 · disclosure | At least one notice was dismissed | Where it can be found again | Recovery | Kept | Presentation |
| W31 | You dismissed this notice. Studio still can’t confirm the copy, and asks before copying that project again. | R8 · the notice | It was dismissed | Says that nothing was confirmed | Safety, recovery | Kept | Presentation* |
| W32 | Notice dismissed. The copy still isn’t confirmed. | R8 · announcement | After `Dismiss` | The same, for a screen reader | Accessibility, safety | Kept | Presentation* |
| W33 | Dismissing a notice needs a window at least 900px wide.<br>Keeping a copy needs a window at least 900px wide. | R7 · `Dismiss`, `Keep this copy` | Below 900px | The reason why it is disabled | Disabled reason | Kept | Presentation |
| W34 | Can’t dismiss this notice<br>Can’t keep this copy | R1 · in the button’s place | It couldn’t be written down | Says what failed. The place, a trace ID and `Retry` follow. | Error | Kept, with curly apostrophes | Presentation |
| | **Recovery on the Picker: notices** (P9c) | | | | | | |
| W35 | The project can’t be used. The names of its files in the projects folder begin with {project ID}. Other projects aren’t affected. | R4 · the notice | The record is damaged, or what is left can’t be read | Says which files these are | Recovery | Kept | Presentation* |
| W36 | Studio can’t read what is left of it, so it can’t finish this yet. | R4 · the notice | A stopped deletion whose folder can’t be read | Says why there is no `Review and finish…` | Recovery | Kept | Presentation* |
| W37 | Something changed it. It can’t be duplicated, and it doesn’t open as a project. | R1 · a changed copy | The changed copy can’t be read any more | Says why there is no `Keep this copy` | Recovery | Kept | Presentation* |
| W38 | Studio can’t identify “{file}”<br>It is in the recovery folder. No project can be duplicated until it is moved somewhere else. | R1 · title and text | An unknown file in the recovery folder | Says what it blocks, and what to do | Safety, recovery | Kept | Presentation* |
| W39 | “{name}” is a link<br>It is in the projects folder. Studio doesn’t follow links. | R1 · title and text | A link in the projects folder | Says why its contents aren’t shown | Safety, recovery | Kept | Presentation* |
| W40 | Because of {them}, “{project}” can’t be deleted or duplicated. | R1 · unknown files | They are in a project’s own folder | Says what they block | Safety, recovery | Kept | Presentation* |
| W41 | A copy may have been made<br>A copy isn’t what Studio wrote | R1 · title | The copy’s name isn’t known | The approved titles without a name | Recovery | Kept | Presentation |
| W42 | 1 file that Studio doesn’t recognise<br>It is in the projects folder. Studio never deletes it. Look at it yourself, then move or remove it there.<br>{gone} of {of} language was deleted.<br>and {more} more | R1 · unknown files, stopped deletions | One file. One language. More than 20 files. | Forms of approved sentences that weren’t shown | Recovery | Kept | Presentation |
| | **Recovery on the Picker: finishing a deletion** (P9c) | | | | | | |
| W43 | Something changed, so nothing more was deleted. This is what is left now. | R2 · dialog | Something changed after the review | Says why it asks again | Safety | **Changed** as recommended. Before: "Something changed, so nothing was deleted. This is what is left now". | Presentation* |
| W44 | Nothing more was deleted. Check again to see what is left. | R2 · dialog | The review or the deletion was refused or failed | Says where it stands | Safety, recovery | Kept | Presentation* |
| W45 | Delete the project | R2 · red button | No language is left, only the project | Names what is deleted | Confirmation | Kept | Presentation* |
| W46 | Files were changed after the deletion began: {names}.<br>A file appeared after the deletion began: {names}.<br>Files appeared after the deletion began: {names}. | R3 · dialog error | Several files changed, or files appeared | Names them | Safety, recovery | Kept | Presentation |
| W47 | Move that file somewhere else, then check again.<br>Move those files somewhere else, or put the old content back, then check again. | R3 · dialog error | As above | Says what helps | Recovery | Kept | Presentation* |
| W48 | Deleting {name} stopped again | Picker · announcement | The deletion stopped once more | The notice says the rest | Accessibility | Kept | Presentation |
| | **Picker: Delete** (built before P9c, never drawn) | | | | | | |
| W49 | Deleting is turned off. On this system, Studio can’t make sure that it removes only the project’s own files. | Above the list, and on every `Delete` | Every system except Windows | The reason why Delete is disabled | Disabled reason, safety | **Changed** as recommended. Before: "Deleting is turned off: on this system Studio can't make sure that it removes only the project's own file". | Presentation* |
| W50 | Deleting is turned off. The Windows component that Studio needs to delete safely didn’t run on this computer. | Above the list, and on every `Delete` | Windows PowerShell can’t run | The reason why Delete is disabled | Disabled reason, safety | **Changed** as recommended. Before: "Deleting is turned off: the Windows component that Studio needs to delete safely didn't run on this computer". | Presentation* |
| W51 | Checking what will be deleted. | Delete dialog | While it reads what would be deleted | Explains the wait | Instruction | **Changed** as recommended. Before: "Studio is checking what deleting {name} would delete". | Presentation |
| W52 | This permanently deletes the .sayva file for {name} and its {count} languages. It can’t be undone. | Delete dialog | The project has languages. One is “and its language”. | The approved warning, with the languages | Confirmation, safety | Kept, with curly apostrophes | Presentation* |
| W53 | The project changed, so nothing was deleted. This is what it has now. | Delete dialog | Something changed after the list was shown | Says why it asks again | Safety | Kept | Presentation* |
| W54 | Studio couldn’t check what this would delete, so nothing was deleted. | Delete dialog | What would be deleted can’t be read | Says where it stands | Safety | Kept, with curly apostrophes | Presentation* |
| W55 | Studio can’t delete safely on this computer | Delete dialog, error | The safe removal stopped working meanwhile | The reason for the refusal | Safety | **Changed** as recommended. Before: "Studio can't delete safely here". | Presentation* |
| W56 | It has files that Studio doesn’t recognise. See “Needs your attention” below the list of projects | Delete dialog, error | Unknown files in its folder | The reason for the refusal | Safety | **Changed** as recommended. Before: "It has content that this version of Studio can't delete". | Presentation* |
| W57 | Its file changed after Studio read it<br>It isn’t an ordinary file directly in the projects folder | Delete dialog, error | As it says | The reason for the refusal | Safety | Kept, with curly apostrophes | Presentation* |
| W58 | Another program is using one of its files | Delete dialog, error | A file is open somewhere else | The reason for the refusal | Safety | **Changed** as recommended. Before: "Another program is using its file". | Presentation* |
| W59 | It changed after you confirmed. Nothing was deleted | Delete dialog, error | It changed again, right after the confirmation | The reason for the refusal | Safety | Kept | Presentation* |
| W60 | An earlier deletion of it didn’t finish. See “Needs your attention” below the list of projects<br>Part of it was deleted, and then Studio couldn’t delete {file}. See “Needs your attention” below the list of projects<br>Part of it was deleted already. See “Needs your attention” below the list of projects | Delete dialog, error. The last one: a row, after `Open` | A deletion stopped halfway | Says what happened, and where to finish it | Safety, recovery | Kept, with curly apostrophes | Presentation* |
| | **Picker: Duplicate** (built before P9c, never drawn) | | | | | | |
| W61 | This project may already have been copied<br>Studio can’t confirm whether the copy “{name}” was made.<br>Studio can’t confirm whether an earlier copy was made.<br>The copy “{name}” was made after this list was loaded.<br>A copy was made after this list was loaded. | Duplicate drawer · question | A copy may exist, or was made in another tab | Asks before a second copy is made | Safety, recovery | Kept | Presentation* |
| W62 | This project changed while it was being copied<br>No project copy was created. “Duplicate anyway” copies the project as it is now.<br>The copy wasn’t finished. Some of its files remain in the Projects folder. “Duplicate anyway” copies the project as it is now.<br>The copy wasn’t finished. Some of its files may remain in the Projects folder. “Duplicate anyway” copies the project as it is now. | Duplicate drawer · question | The project changed during the copy. The second text: files of it are left. The third: Studio can’t look | Says where it stands, and what the button does | Safety | **Changed** on 2026-12-30 (P4, P5) and 2026-12-31 (Q3, Q4). At first: "Nothing was copied. “Duplicate anyway” copies the project as it is now." | Presentation* |
| W63 | Duplicate anyway | Duplicate drawer · button | With either question | Confirms | Confirmation | Kept | Presentation* |
| W64 | Studio can’t confirm the copy<br>A copy may have been made. Check the list before you try again.<br>Refresh the list | Duplicate drawer · error, button | The copy’s end isn’t known | Prevents a second copy by mistake | Safety, recovery | Kept, with curly apostrophes | Presentation* |
| W65 | Studio can’t read its recovery records.<br>This project is a copy that Studio can’t confirm. See “Needs your attention” below the list of projects.<br>Studio can’t identify a file in its recovery folder. See “Needs your attention” below the list of projects.<br>An earlier deletion of this project didn’t finish. See “Needs your attention” below the list of projects. | Duplicate drawer · error | As it says | The reason for the refusal, and where to look | Safety, recovery | **Changed** as recommended. Before: "This project is a copy that Studio can't confirm. See “Needs your attention” below the list" / "Studio can't identify a file in its recovery folder. See “Needs your attention” below the list" / "An earlier deletion of this project didn't finish. See “Needs your attention” below the list". “below the list of projects” everywhere. | Presentation* |
| W66 | This project has files that Studio doesn’t recognise. See “Needs your attention” below the list of projects. | Duplicate drawer · error | Unknown files in its folder | The reason for the refusal | Safety | **Changed** as recommended. Before: "This project has content that this version of Studio can't copy". | Presentation* |
| W67 | Studio was restarted after this list was loaded. | Duplicate drawer · error | The page is older than this run of Studio | The reason. `Refresh the list` is beside it. | Safety | Kept | Presentation* |
| W68 | This confirmation is no longer available. Check the project’s current status before starting a new operation. | Duplicate drawer · error | The question was answered already, or Studio was restarted since | The reason, and what to do first. `Refresh the list` is beside it. | Recovery | **Replaced by the Owner,** twice. Before: "Studio no longer has this question", then "This confirmation is no longer available. Review the saved operation details, then request a new confirmation". | Presentation* |
| W69 | Studio can’t confirm whether this Duplicate operation created a copy. Check the Projects list and “Needs your attention” before starting another Duplicate operation. | Duplicate drawer · error | No copy is there though the records say that one was made; or one is there though they say none was; or the request belongs to another project | Says that it isn’t known, and where to look. `Refresh the list` is beside it. | Safety, recovery | **Replaced by the Owner,** twice. Before: "This was already done once, and its copy isn’t here any more", then "This operation was already completed, but its copy is no longer available. Start a new Duplicate operation if you want another copy". | Presentation* |
| | **The projects folder can’t be used** (built before P9b and P9c, never drawn; also shown in both) | | | | | | |
| W70 | Studio can’t use this folder | Picker, Workspace Entry, Languages · heading and tab title | One of the next three rows | Says what is wrong | Error | Kept, with curly apostrophes | Presentation |
| W71 | Another Studio is already using {folder}. Close it, then retry. | The same · line | Two copies of Studio on one folder | The reason, and what to do | Safety, recovery | Kept | Presentation* |
| W72 | Studio can’t work safely in {folder}. Choose a folder on a local drive of this computer. | The same · line | A network folder, a drive that Studio can’t identify, or one with a filesystem that it doesn’t support | The reason, and what to do | Safety, recovery | **Changed** as recommended. Before: "Studio can't make sure that it is the only one using {folder}. Choose a folder on a local drive". | Presentation* |
| W73 | {folder} was moved or replaced while Studio was using it. Retry, and restart Studio if this stays. | The same · line | The folder was replaced | The reason, and what to do | Safety, recovery | Kept | Presentation* |

## Approved wording that is used in one more place

These sentences are approved. Only the place is new.

| Wording | New place |
|---|---|
| "Creating a language needs a window at least 900px wide." | The open drawer, when the window becomes narrower |
| "Can’t read the languages" | The Workspace Entry, in place of the number of languages |
| "Check again", "Trace ID" | The notice about a project file that can’t be read (N1) |

## Approved on 2026-12-29, in the Final Copy and Safety Follow-up

| # | Exact wording | Place | Appears when | Type |
|---|---|---|---|---|
| N1 | Studio can’t read this file: {file}. | Picker · "Needs your attention", title | A project file can’t be read | Error |
| N2 | Studio can’t read this project file. Make a backup before repairing or moving it outside the Projects folder. Then select Check again. Other readable projects remain available. | The same · text | As above | Error, recovery |
| N3 | Studio can’t safely use {folder} because it’s synced. Choose a local folder that isn’t synced. | Picker, Workspace Entry, Languages · line under W70 | The folder is in a synced folder that Studio knows | Safety, recovery |
| N4 | Changing a language is turned off because Studio can’t prevent other programs from changing its file while it’s being saved on this computer. | Language page · `Save changes`, `Activate`, `Archive`, `Restore` | Every system except Windows | Disabled reason, safety |
| N5 | Changing a language is turned off because the Windows component Studio needs for safe saving couldn’t start. | The same | Windows PowerShell can’t run | Disabled reason, safety |
| N6 | Creating projects and languages is turned off because Studio’s required Windows component couldn’t start. | Picker · `New Project`, and `Duplicate`. Languages · `New language` | As above | Disabled reason, safety |

**{file} and {folder} are short names now.** A file is named from the workspace on, such as `3f2504e0-….sayva`, and the workspace by its own folder's name. That holds for every text in this document, and for the sentence "…you look after the projects in {folder} on this computer". **One line still shows the full path:** "Studio is looking in {root}", approved in Phase 2. Without it, nobody could find what a short name means.

## Approved on 2026-12-29 and 2026-12-30: P1 to P5

None of the other texts says these things truthfully. **The Owner approved P1 on 2026-12-29, and P2 to P5 on 2026-12-30.** All are IMPLEMENTED and TESTED.

| # | Exact wording | Place | Appears when | Why it is needed |
|---|---|---|---|---|
| P1 | This is turned off because Studio’s required Windows component couldn’t start. | Picker · `Keep this copy`, `Dismiss` | Windows PowerShell can’t run | **OWNER APPROVED.** Both write a file, so both would only fail. N6 speaks of creating. |
| P2 | Duplicating a project with languages is turned off because Studio can’t safely save the copied language files on this computer. | Picker · once above the list, and `Duplicate` of those projects. Duplicate drawer · error, if a language was added after the list was loaded | Every system except Windows | **OWNER APPROVED.** A copy stores the languages again. The first version said "saved safely", which was ambiguous. |
| P3 | Creating a language is turned off because Studio can’t safely save a new language file on this computer. | Languages · `New language` | Every system except Windows | **OWNER APPROVED.** N4 speaks of *changing* a language, and its reason isn't the reason here. In the first version, "it" was ambiguous. |
| P4 | No project copy was created. | Duplicate drawer · question (W62) and error | The project changed during the copy, or the attempt ended without a copy. **Only after Studio saw that none of its files is left** (ADR-006 WL-25). | **OWNER APPROVED.** Replaces "Nothing was copied.", which was false where files remained. `Retry` is beside the error. |
| P5 | The copy wasn’t finished. Some of its files may still be in the Projects folder. | The same | The same, and files are left. In the question also if Studio can't look. | OWNER APPROVED on 2026-12-30. **Replaced on 2026-12-31 by Q3 and Q4,** and no longer in Studio. |

**What a Duplicate leaves behind when it ends without a copy,** with the real storage code in temporary folders. First measured on 2026-12-29, and repeated with the new texts on 2026-12-30:

| What happened | What was left | Studio said before | Studio says now |
|---|---|---|---|
| Windows: the project changed during the copy | Nothing. Studio had removed its files. | "Nothing was copied." | P4 |
| Windows: the same, while another program had the prepared file open | **The prepared project file and both Language files** | "Nothing was copied." | P5 |
| Linux: the project changed during the copy | **The prepared project file.** Nothing is ever removed there. | "Nothing was copied." | P5 |
| Windows: writing the second Language failed | **One temporary Language file** | That it couldn't be written. After a restart, the same request said "Nothing was copied." | The same. After a restart: P5 |

In every case with files left, the Picker listed them under "Needs your attention", as files that Studio doesn't recognise.

*Since 2026-12-31:* where the table says P5, Studio says Q3. In the last case it says so at once, beside the file that couldn't be written. The Linux case can't happen any more, because no copy is begun there.

**A gap, not changed:** W72 is also shown for a drive with a filesystem that Studio doesn't support. It says to choose a folder on a local drive, and such a drive can be local. **A possible text:** "Studio can’t work safely in {folder}. Choose a folder on a local drive of this computer that Studio supports."

## Added on 2026-12-31

| # | Exact wording | Place | Appears when | Status |
|---|---|---|---|---|
| Q1 | Creating a project is turned off because Studio can’t safely save a new project file on this computer. | Picker · `New Project` | Every system except Windows | **OWNER APPROVED,** IMPLEMENTED, TESTED |
| Q2 | Duplicating a project is turned off because Studio can’t safely save the copied project file on this computer. | Picker · once above the list, and `Duplicate` of a project without languages, or whose languages can’t be read. Duplicate drawer · error | Every system except Windows | **OWNER APPROVED,** IMPLEMENTED, TESTED |
| Q3 | The copy wasn’t finished. Some of its files remain in the Projects folder. | Duplicate drawer · question (W62) and error | An attempt ended without a copy, and Studio saw files of it | **OWNER APPROVED,** IMPLEMENTED, TESTED |
| Q4 | The copy wasn’t finished. Some of its files may remain in the Projects folder. | The same | The same, and Studio couldn't look | **OWNER APPROVED,** IMPLEMENTED, TESTED |
| Q5 | Keeping a copy is turned off because Studio can’t safely save your choice on this computer. | Picker · `Keep this copy` | Every system except Windows | **OWNER APPROVED,** IMPLEMENTED, TESTED |
| Q6 | Dismissing a notice is turned off because Studio can’t safely save your choice on this computer. | Picker · `Dismiss` | Every system except Windows | **OWNER APPROVED,** IMPLEMENTED, TESTED |

- **Why Q5 and Q6 are new:** the Owner asked for a clear reason beside each disabled action, and gave no words for these two. P1 speaks of the Windows component, so it would be wrong on Linux. *On 2027-01-01 the Owner approved both exactly as written, and asked for no further wording changes.*
- **P2 and P3 are unchanged.** P4 is unchanged as well, and is now also shown after a write error, when nothing is left.

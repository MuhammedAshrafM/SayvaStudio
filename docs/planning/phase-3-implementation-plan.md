# Phase 3 — Implementation Plan

**Authorized:** 2026-12-27, by the Phase 3 commission, and 2026-12-28, by its continuation and by the approval of both designs
**Related:** [Owner Decision Register](./phase-3-owner-decision-register.md) · [Language Management design](./phase-3-language-management-design-proposal.md) · [Recovery design](./phase-3-picker-recovery-design-proposal.md) · [ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md) · [Roadmap, Phase 3](./implementation-roadmap.md)

This plan covers Phase 3 only. Nothing from Phase 4 or later is in it.

## Contents

- [Order](#order)
- [Slices](#slices)
- [Rules for every slice](#rules-for-every-slice)
- [Freeze conditions](#freeze-conditions)
- [Results](#results)

---

## Order

```text
S0 documents
 └─ S1 identity and ownership
     └─ S2 queue and storage boundary
         ├─ S3 filesystem safety, removal, stored contents
         │   └─ S4 recovery records
         │       └─ S5 Duplicate freshness and Copy Events
         └─ S6 Language domain
             └─ S7 Language storage and use cases
                 ├─ S7a Delete and Duplicate with Languages
                 └─ S8 Language Management interface, and the recovery interface
```

S1 to S5 make today's operations safe, and need no Language decision. S6 to S8 do. Those decisions were made on 2026-12-28, and so was the visual approval that S8 needs (P9b, P9c).

## Slices

| Slice | Delivers | Accepted when |
|---|---|---|
| **S0** | The register, ADR-006, the dated amendments, this plan | Links and decision IDs agree, and nothing rejected reads as accepted |
| **S1** | A workspace's identity, one owning process, a visible refusal | Two real processes: one runs, one is refused. The owner is killed, and the next one starts at once. |
| **S2** | One registry, one queue, use cases handed out ready to run | Pages and Server Actions share one queue in a production build. A lint rule stops direct storage imports. |
| **S3** | Contained writes, refusal of links, removal by handle, the stored-contents contracts | A file or folder swapped at the last moment is never removed. Where removal isn't safe, Delete is disabled with its reason. |
| **S4** | Recovery records, their outcomes, and findings on the Picker | A crash at each step leaves evidence that settles correctly or stays unresolved. Unknown files block Duplicate and are never touched. |
| **S5** | The signed token, Copy Events, the one-time confirmation | A second copy is never made silently. A confirmation works once, for its own question. |
| **S6** | `LanguageId`, `LocaleCode`, `LocalizedText`; then the Language aggregate | Every approved rule of a Language is tested at its limits |
| **S7** | `LanguageRepository`, its storage, the use cases and their Server Actions | One damaged file fails only its own Project's list. The same creation twice gives one Language. A conflict writes nothing. |
| **S7a** | Deleting and duplicating a Project with its Languages, and finishing an interrupted deletion | Exactly what was shown is deleted. A crash at any step can be finished, or withdrawn. A changed source is never copied silently. |
| **S8** | The Language Management screens, and the recovery interface on the Picker. The recovery interface first. | Every approved frame can be reached and says what it should. V1, V2, V3 and V5 hold, and a test notices when one is broken. |

## Rules for every slice

- Tests use temporary folders. No test touches a real workspace.
- A platform test that can't run is reported as **NOT RUN**, with how to run it.
- If a removal can't be made safe, it is disabled. T21 is never weakened to finish a slice.
- A missing Owner decision stops only the slice that needs it.
- Types, lint, dependency rules, formatting and every existing test stay green.

## Freeze conditions

Phase 3 can be frozen when:

1. S0 to S8 are accepted, or the Owner has moved a slice out of the phase.
2. Gate U2 is ruled: what Project delete shows, and whether it may remove Languages. **Done on 2026-12-28 (P6a, P6b).**
3. The Roadmap's manual check passes: add a Language, set its locales, archive it.
4. No mandatory safety test is outstanding on a supported platform.

**1, 2 and 3 are met on Windows.** The manual check passed in a production build: a Language was added, its locales were set, and it was archived.

**4 isn't met.** The Linux tests have run since 2026-12-29, but a power failure and a screen reader haven't been tested. **Phase 3 isn't frozen, and isn't ready for production.**

## Results

**As of 2027-01-01, after the two fixes that followed the closure review** ([ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md) WL-08 and WL-11). Nothing is committed. Everything ran on one computer: Windows 11 with NTFS, and Ubuntu 24.04 in WSL 2 with ext4. Both used Node 24.12. Which filesystems count as verified is in [ADR-006 WL-03](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md#ownership-is-enforced-wl-03).

### Slices

| Slice | Documented | Implemented | Tested | Verified on Windows | Tests on Linux |
|---|---|---|---|---|---|
| **S0** | Yes | — | Links and IDs checked | — | — |
| **S1** | Yes | Yes | Yes | Yes | Pass |
| **S2** | Yes | Yes | Yes | Yes, in a production build | Pass |
| **S3** | Yes | Yes. Writing and removing on Windows only. | Yes | Yes | Pass. Nothing is written or deleted there. |
| **S4** | Yes | Yes. Records are written on Windows only. | Yes | Yes, apart from a power failure | Pass. Records are only read there. |
| **S5** | Yes | Yes | Yes | Yes, in a production build | Pass. Duplicate is disabled there. |
| **S6** | Yes | Yes | Yes | Rules only: nothing depends on the platform | Pass |
| **S7** | Yes | Yes | Yes | Yes, in a production build and on real files | Pass. Creating and changing a Language are disabled there. |
| **S7a** | Yes | Yes. On Windows only. | Yes | Yes, in a production build and on real files | Pass. Deleting and duplicating are disabled there. |
| **S8** | Yes, with the approved drawings | Yes | Yes | Yes, in a production build. A screen reader: **NOT RUN** | Pass. Pages were looked at in a production build. What writes is disabled there, with its reason. |

### Automated tests

**Every number below is from one complete run of every suite, on the code as it is now** (2027-01-01). Each system had a run of its own, on identical source files, which was checked by checksum. To save time, a run was split into parts that ran side by side, and each test ran once. No number puts different runs together.

| Package | Windows: passed | skipped | Linux: passed | skipped |
|---|---|---|---|---|
| domain | 179 | 0 | 179 | 0 |
| application | 357 | 0 | 357 | 0 |
| infrastructure | 379 | 12 | 227 | 164 |
| design-system | 658 | 0 | 658 | 0 |
| studio | 872 | 6 | 841 | 37 |
| **Total** | **2,445** | **18** | **2,262** | **201** |

No test failed in either run.

> **On 2026-12-31 each run had a first try that didn't count.** On Windows, four of Studio's tests failed, three of them at their time limit of five seconds, while the ext2, ext3 and ext4 runs used the computer at the same time. The run was repeated alone. On Linux, two tests failed that still expected the older behaviour, and one test started two attempts at once. The tests were corrected, and the run was repeated.

> **Corrected 2026-12-29.** An earlier version of this table gave 2,312 for Windows and 2,237 for Linux as if each came from one run. **Neither did.** What was really run on the code of that time:
>
> | Run | Passed | Skipped |
> |---|---|---|
> | Windows, every suite | 2,307 | 19 |
> | Windows, Studio's suite again, after five tests were added | 827 | 4 |
> | Linux, every suite, before those five | 2,232 | 94 |
> | Linux, only those five | 5 | 0 |
>
> The two numbers had been put together from these runs.

| Earlier complete runs | Windows: passed | Linux: passed |
|---|---|---|
| On 2026-12-31, before the two fixes of 2027-01-01 | 2,415 | 2,262 |
| On 2026-12-31, before Linux stored nothing and before the no-replace rename for Projects | 2,389 | 2,294 |
| On 2026-12-30, after P2 to P5 | 2,343 | 2,266 |
| On 2026-12-30, before the drawer's text could wrap | 2,342 | 2,265 |
| On 2026-12-29, before the check for leftover files | 2,322 | 2,245 |
| Before the Final Copy and Safety Follow-up | 2,267 | — |
| Before Phase 3 | 1,420 | — |

**On ext2, ext3 and ext4,** each in an image file of its own: the storage suite (227 passed, 164 skipped) and Studio's tests of copies, recovery, Languages and the wiring (43 passed, 33 skipped). The results are the same on all three. These six are runs of their own, on the same code.

`pack-schema` has no tests.

Types, lint, dependency rules and the production build pass. `format:check` reports two files in `.claude/worktrees/`, which it also did before Phase 3.

**Skipped tests, by category**

| Skipped on Linux | Tests |
|---|---|
| Attacks on how Windows creates, saves and removes files | 74 |
| The steps of a write on Windows, and its helper | 29 |
| Removing files and deleting a Project | 23 |
| Storing Projects, copies, Languages and records, and the commands that do it | 67 |
| Folders and filesystems that only Windows has | 6 |
| Needs a system that is neither Windows nor Linux | 1 |
| A folder that may not be opened, which means nothing to the administrator account that ran the tests | 1 |
| **Total** | **201** |

| Skipped on Windows | Tests |
|---|---|
| That nothing is stored where it isn't safe, and everything can be read | 12 |
| Folders, mounts and filesystems that only Linux has | 5 |
| Needs a system that is neither Windows nor Linux | 1 |
| **Total** | **18** |

The number for Linux grew from 116 to 171 on 2026-12-31, because Studio stores nothing there any more, and to 201 on 2027-01-01, because the 30 new tests are all about storing and removing on Windows. The test about a folder that may not be opened was run once more without the administrator's special rights on 2026-12-31, and passed. The one that needs another system ran nowhere.

### Checked in real conditions, on Windows

- **Ownership:** two real processes, five starting at once, and an owner killed without warning
- **Identity:** a junction, a relative path, other capitals, and another folder at the same path
- **Links:** a symlink, a junction, a mounted volume, and a Linux-made link that Windows can't follow
- **The last moment:** another program swapped the target about 490 times during 16 removals. The file outside was never touched. The same attack on "check, then delete by path" destroyed it within seconds.
- **The production build:** 12 Creates racing 6 page loads; one answer sent three times; a changed token; a second Studio on both pages and all six actions; the first Studio killed
- **The interface:** the question, the findings, focus when a question changes, and focus after closing, in a real browser

**Added on 2026-12-28,** on a temporary workspace with Languages:

- **The Workspace Entry:** three languages, none, one that can't be read, and a Project that is partly deleted
- **Duplicate:** a copy with three Languages, in all three states, under new IDs
- **Delete:** the dialog names each Language. One was changed while the dialog was open: nothing was deleted, and the new list was shown. After the second confirmation exactly those files were gone, and a stray file beside them was untouched.
- **Refusals:** deleting a Project with an unreadable Language, and one that is partly deleted
- **Finishing an interrupted deletion,** through the use case, before it had a screen. A made-up confirmation, a file changed after the review, and a file changed after the deletion began: each was refused. With the original content back, it finished. The interruption itself was staged: its record was written and one file removed. A crash at each step is covered by automated tests only.
- **Ownership:** a second process was refused while Studio had the folder, and got it once Studio was gone

**Added with S8,** in a real browser and on a temporary workspace:

- **Every approved frame,** L1 to L14 and R1 to R8, except L3. The loading state is gone too quickly to see here, and a test covers it.
- **V1:** a draft came back after Back, after Forward and after a reload. What was typed for a new Language even came back after Studio was restarted. A draft ended with Save, Discard and `Leave without saving`.
- **V2:** below 900px the fields could only be read, and Save and Discard worked
- **V3:** `Dismiss` wrote one file, and the operation's record didn't change. After a reload the notice was under "Dismissed notices", and Duplicate still asked.
- **V5:** finishing a deletion removed only that Project's files. When the removal helper was made unable to start, every `Delete` and `Review and finish…` was disabled with its reason, and everything else worked. That the server refuses as well is tested.
- **A conflict:** another program changed the file. Both values were shown, and the file then held exactly what was chosen.
- **Archived meanwhile:** the changes waited for `Restore`, and were then saved
- **Locales:** a name in Arabic, a locale added, one removed, and its name kept in the file
- **Focus and announcements** were read from the page itself. **No screen reader was used.**

**Added on 2026-12-29,** after the Owner asked about four limits. Each attack was run against the old code first, where it succeeded.

- **A save against a program that keeps writing** (ADR-006 WL-17). Old code: 16 of 67 answered changes were lost. New code: 0 of 218.
- **Studio stopped by force during saves:** 60 times, and the file was readable every time
- **A drive letter that changes its meaning** (ADR-006 WL-09), at ten different moments and for every kind of write. Old code: all ten could be sent into another folder. New code: none.
- **Removals under a letter that keeps changing:** 300 attempts, and none of the 600 files in the other folder was touched. "Check, then delete by path" deleted 148 of them.
- **Notices beside a list that can't be read** (T12, P7): they stay, and a stopped deletion was finished from there. A Language file held by another program no longer hides them.
- **In a real browser,** on a production build: save, Activate, Archive, Restore, a save while another program held the file, the conflict after it changed the file, Duplicate, and Delete
- **A folder that OneDrive keeps** was accepted then. Only the check was run there, and nothing was written. *It is refused since the Final Owner Decision Review.*

**Added after the Final Owner Decision Review, on 2026-12-29.** It replaces the numbers above for saves and drive letters.

- **A program that redefines the drive's names** (ADR-006 WL-09): its letter, its permanent name, and the system's way around both. Before each step of each kind of change, and then without a pause, more than 1,000 times in each case. Nothing outside the workspace was created, changed or removed.
- **A program that keeps changing the Language that Studio saves** (ADR-006 WL-17), in three ways. No change was lost:

| The other program works | Its changes that Studio's next save replaced | Lost | Lost on a deliberately broken version |
|---|---|---|---|
| Through its memory | 30 in each run | **0** | 17 and 18 of 30 |
| Through a second name (hard link) | 30 in each run | **0** | 15 and 16 of 30 |
| By opening it, and by replacing it | 40 in each run | **0** | 7 and 8 of 40 |

- **The test itself was corrected.** Its other program first changed the file right after each save, so it hardly ever met one, and two of the three attacks found nothing on the broken version. It also once counted a change as lost that Studio had read. Both are fixed. **The "0 lost" that was reported before this correction was weaker evidence than it looked.**
- **Swapped folders:** about 100 swaps against the workspace, the Project's folder and its Languages folder. Nothing outside was lost.
- **In a production build on Windows:** two unreadable Projects beside four readable ones; one repaired and found again; a deletion that left only its record; a refused code and a save; a workspace in a stand-in for OneDrive's folder, which was refused and stayed empty
- **In a production build on Linux:** every `Delete`, `Review and finish…`, `Save changes` and `Activate` is visible and disabled, with its reason. Everything can be read.
- **Linux without `/proc`:** creating a Project or a Language was refused, and nothing on the drive changed
- **The folder that is configured on this computer** isn't recognised as synced, so nothing changes for it
- **What it costs:** the helper starts once, in 0.8 seconds. After that a save takes about 20 ms and a deletion 50 ms.

**Added after the Final Copy and Safety Follow-up, on 2026-12-29,** in production builds on temporary workspaces, in a real browser:

- **Without the Windows component,** simulated by a system folder that doesn't exist: `New Project`, `New language`, every `Duplicate`, every `Delete` and `Review and finish…` were disabled, with their reasons, in a wide and in a narrow window. Every page could be read. After that the workspace was the same, byte for byte.
- **On Linux:** `New language` was disabled, and so was `Duplicate` of exactly those Projects whose Languages could be read. A Project whose Languages can't be read keeps its `Duplicate`, which then says so.
- **On Windows, nothing else was lost:** a Language was created, and a Project with four Languages was duplicated with all four
- **Full paths:** everything that nine addresses on Windows and six on Linux send to the browser was searched. The path of the workspace is only in what the Picker needs for "Studio is looking in {root}".
- **While the Windows component starts:** the header arrived after 0.2 seconds, with `New Project` busy, and the rest after 1.0 second. On the next visit everything took less than 0.1 seconds.
- **Looking at the pages found one flaw that no test had:** the same reason stood twice above the list. It is there once now, and a test checks it.
- **The build found another:** a new line made the bundler trace the whole project. It was moved, and the warning is gone.

**Added after the Final Wording Review, on 2026-12-29,** in a production build on Windows, on temporary workspaces:

- **`New Project` was disabled with its cause beside it** in four situations: another Studio had the workspace; the folder was missing inside a synced one (OneDrive's setting was pointed at a temporary folder); the drive didn't exist; and the Windows component couldn't start. The synced one was also looked at in a window 480px wide. Nothing was written in any of these places.
- **After the other Studio was closed,** the next load offered `New Project` again.
- **A folder that didn't exist yet, in an ordinary place:** a Project was created there
- **A folder that can't be read, and one that was replaced,** are covered by automated tests only
- **Linux without `/proc`,** at the level of the use cases: the workspace is refused as a whole. With `/proc`, a Project was created and creating a Language was refused.
- **Two kinds of evidence against texts that were in use:** what a Duplicate leaves behind ([wording review](./phase-3-copy-review.md#approved-on-2026-12-29-and-2026-12-30-p1-to-p5)), and how safe a new file is on Linux (ADR-006 WL-17)

**Added on 2026-12-30, for P2 to P5,** in production builds, on temporary workspaces, in a real browser:

- **On Windows, the check for leftover files** (ADR-006 WL-25). Another program kept changing the Project while it was copied. Where nothing was left, the question said that no copy was created. Where a file had been put there under the attempt's ID, it said that files may be left. The same was seen for an earlier attempt that is repeated. Its records and its leftover file were made beforehand.
- **Answering the question:** the Project had changed again, so Studio asked again, and still said that files may be left. The second answer made one copy, with all three Languages.
- **On Linux:** P2 and P3 stand beside their disabled buttons
- **With the real storage code, outside the browser:** the four cases of the [wording review](./phase-3-copy-review.md#approved-on-2026-12-29-and-2026-12-30-p1-to-p5) were repeated, three on Windows and one on Linux. Each answer was true.
- **Looking at the page found a flaw that no test had.** The Duplicate drawer never let a sentence wrap. The new text made it 920 pixels wide, and in a narrower window its beginning was cut off. An older question had the same flaw with a long project name. The text wraps now, and a test checks it. It was looked at in windows 900 and 480 pixels wide.

**Added on 2026-12-31, for new files and for Linux** (ADR-006 WL-26):

- **Race for the name of a new Project, before the change:** on Windows 310 of 370 files of the other program were lost, and on Linux 300 of 300. For a Duplicate without Languages on Linux it was 19 of 363.
- **The same race on Windows after the change:** `New Project` met the other program's file 677 times on drive C and 469 times on drive D, and a Duplicate 279 times. **None was lost.**
- **Another program at every single step,** as an automated test: ADR-006 WL-26 says what it does, and that it finds two weaker versions.
- **In a production build on Windows, in a real browser:** another program took the name while `New Project` was saving. Studio said "Can’t create the project", with the file's name and a trace ID. The other file stayed as it was, and the Picker then named it and Studio's temporary file. `Retry` made the Project under a new ID. After that, `Keep this copy`, `Dismiss`, a Duplicate with three Languages, and finishing a deletion worked. Only the two files that the deletion named were gone.
- **In a production build on Linux, in a real browser,** with one of every open record: `New Project`, every `Duplicate` and `Delete`, `Review and finish…`, `Keep this copy` and `Dismiss` were disabled, with their reasons, in windows 1100, 900 and 480 pixels wide. `Open`, `Check again` and the dismissed notices worked.
- **On Linux, past the page:** the same commands were sent to the server directly. Each was refused, and all 14 files of the workspace stayed the same.
- **After a failed Duplicate** (ADR-006 WL-25): what is left is looked for at once, also after a write error.

**Added on 2027-01-01, after the closure review.** It found two gaps in operations that were enabled on Windows. Both were reproduced by tests that failed on the old code, and then fixed.

| | Clearing an unpublished copy (ADR-006 WL-08) | The record of a deletion (ADR-006 WL-11) |
|---|---|---|
| **Before** | A Project that was put at the copy's name in the last moment lost its Languages | If something had the record's name, the Project was deleted without a record |
| **Now** | Studio holds the name until everything is removed | Nothing is deleted, and the dialog names the record |

- **Another program at every step** of clearing, and of writing both kinds of record, as automated tests. Redirecting the drive's names is tested for clearing as well.
- **Race for the name while a copy is cleared:** five runs. In each, both sides were first at least 60 times, and nothing was lost.
- **In a production build on Windows, in a real browser:** a Duplicate first cleared a copy that an earlier one had left unfinished, and no empty file stayed. Then a folder took the name of a deletion's record while the dialog was open. Studio said "Can’t delete the project", with the record's name and a trace ID, and all six files of the Projects stayed the same. Pressing `Delete Project` again deleted exactly that Project, with a complete record.

**Two mistakes were found with S8,** and fixed with tests that failed first:

- After `Restore` with unsaved changes, focus was lost.
- A typed locale was stored as typed, `en-gb`, not in its usual spelling, `en-GB`.

### Do the tests notice a broken rule?

28 safety rules were weakened on purpose, one at a time. At first 24 of 27 were noticed. Three tests were added for the rest. The 28th rule, the lock on editing an unsettled copy, was found missing during this check, and was then built and tested. All 28 are noticed now.

**On 2026-12-28, 39 more rules were weakened:** 8 in Domain, 15 in Application, 9 in Infrastructure and 7 in Studio. All 39 were noticed. One of them had no test until this check, and got one. The changes were made in memory, never in the repository.

**For S8, 46 more were weakened:** 38 in Studio, 5 in Application and 3 in Infrastructure. In the first round 39 of 45 were noticed. Five had no test, and one had only made its test run in circles. The tests and one more rule were added, and all 46 are noticed now.

**For the decisions of 2026-12-29, 9 more rules of the Windows helper were broken,** one at a time: the identity check; creating, renaming and removing inside an open folder; sharing the file with nobody; refusing a second name; the order of a save; making room first; and putting the old text back after a write that stopped halfway. Eight were noticed. The last one had no test. It got one, and all nine are noticed now.

**For the follow-up of 2026-12-29, 20 rules were broken,** one at a time in scratch copies: 6 in Infrastructure, 5 in Application and 9 in Studio. All 20 were noticed. An unbroken copy ran beside them each time. In the first round that copy failed as well, because too much ran at once, so that round didn't count and was repeated.

**For `New Project` in a workspace that can't be used, 9 more were broken:** 2 in Infrastructure, 2 in Application and 5 in Studio. Eight were noticed at once. The ninth, for Linux without `/proc`, had a test that passed for another reason. The test checks the cause now, and all nine are noticed.

**For the check for leftover files (ADR-006 WL-25), 14 more were broken:** 6 in Application, 5 in Infrastructure and 3 in Studio. All 14 were noticed, and so was a fifteenth, for the drawer's text.

**For new files and Linux (ADR-006 WL-26), 20 more were broken:** 9 in Application, 5 in Infrastructure and 5 in Studio on Windows, and on Linux the old code for writing was put back. All 20 were noticed. One of them had first failed for another reason, while the test was still being set up. It was repeated, and then failed for the right one.

**For the two fixes of 2027-01-01, 10 rules of Infrastructure were broken:** five for clearing and five for the records. In the first round three attacks on clearing had only failed while they were being set up, so those three were repeated. One of them then wasn't noticed: no attack moved Studio's empty file away to get the name. That attack was added, and all ten are noticed now.

### NOT RUN

| What | Why | How to run it |
|---|---|---|
| **A screen reader on the new screens** | None is installed on this computer | Install NVDA. Then go through L1 to L14 and R1 to R8 by keyboard, and compare with "What a screen reader hears" in both designs. |
| **The browser's own question before leaving** | The built-in browser doesn't show it. That Studio asks for it is tested. | In Chrome, change a Language and close the tab |
| **A power failure** | It needs hardware or a virtual machine that is cut off | Cut the power of a virtual machine during repeated Duplicates and Language saves. Then check `recovery/`, and that each Language is readable or that its new contents are beside the Projects. Also do it while an unpublished copy is cleared, and see whether an empty `.sayva` file stays (ADR-006 WL-08). |
| **A drive letter mapped to another computer** | None is available. Two real network paths were refused: a share on this computer, and WSL's. | Point `SAYVA_WORKSPACE_ROOT` at a mapped drive. Studio must refuse it. |
| **Company policy that blocks PowerShell code** | Not available. It was simulated by a helper that can't start. | Turn on AppLocker or WDAC, then open the Picker. `New Project`, `Duplicate` and `Delete` must be disabled with their reasons, and so must `New language`. |
| **A real folder of Dropbox, Syncthing or Nextcloud** | None is installed here. The marks and the settings file were imitated. A real OneDrive folder was only asked about. | Install one, and point `SAYVA_WORKSPACE_ROOT` into its folder. Studio must refuse it. |
| **Google Drive for desktop** | It isn't installed here, and on 2026-12-31 the Owner decided not to install it. No support is claimed. What is written about it comes from published sources. | On a computer that has it: try a streamed drive, which must be refused, and a mirrored folder. **The folder will probably be accepted:** that limit is open (ADR-006 WL-03). |
| **Windows 10** | Not available | Run `pnpm test` there |
| **A real drive with FAT32, exFAT or ReFS on Windows** | Not available. A drive that calls itself something else than NTFS was simulated. | Point `SAYVA_WORKSPACE_ROOT` at one. Studio must refuse it. |
| **Linux outside WSL** | Not available | Push the branch, so that CI runs on Ubuntu |

**Phase 3 isn't ready for production.** A power failure and a screen reader are still outstanding. Folders of Google Drive for desktop can't be recognised reliably. On Linux, Studio can only read.

### `main` is merged into the branch

**Done on 2027-01-01** (`71533c0`). `phase-1-design-system-foundation` now has the 7 commits of `main` that it was missing, among them the [error announcement fix](./error-announcement-closure.md) and the [Language Pack contract](../architecture/language-pack-contract.md). The branch itself isn't merged into `main`.

Five files conflicted, not two as the trial merge had suggested:

| File | The conflict | Resolution |
|---|---|---|
| `project-picker.tsx` | One comment | Both meanings are kept |
| `workspace-entry.tsx` | `main` removed the name of `<main>`; this work had changed it | `main`'s version: no name |
| The tests of Create, the Picker and the Workspace Entry | `main`'s new checks against this work's wording | `main`'s checks, with the approved wording |

**Nine of Studio's test files now check `main`'s rule** that an error is announced once: by the button that has the focus, or as an alert. The rule was broken in two ways on purpose, and tests in eight of the nine files noticed each of them. The ninth, for Delete, wasn't part of that check.

**Every test ran again on the merged code,** one complete run on each system, on identical source files. No test failed in these runs:

| Package | Windows: passed | skipped | Linux: passed | skipped |
|---|---|---|---|---|
| domain | 179 | 0 | 179 | 0 |
| application | 357 | 0 | 357 | 0 |
| infrastructure | 381 | 13 | 227 | 167 |
| design-system | 675 | 0 | 675 | 0 |
| studio | 882 | 6 | 851 | 37 |
| **Total** | **2,474** | **19** | **2,289** | **204** |

The table under [Automated tests](#automated-tests) is from before the merge. Lint, types, package boundaries and the production build pass as well.

> **Two earlier runs on Windows failed, each in one test of `save-attack.windows.test.ts`.** The merge wasn't the cause: that test could fail by chance. Most likely, one moment in which the computer stalled made every later pause of the test too long. And a file that the deliberately unsafe save had broken wasn't counted as a loss, so the test waited until its time was up. The test was corrected (`a6c8ddc`), and the numbers above include that.

**Not done after the merge:** the pages weren't looked at in a browser again, and no screen reader was used.

**Open, for the Owner:** the Languages pages still name their `<main>` after the heading that takes the focus, as their approved design says. On the Workspace Entry, `main` removed that name, because a screen reader said the heading twice. Whether it does so on the Languages pages wasn't tested.

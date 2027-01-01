# Phase 3 — Owner Decision Register

**Approved by the Owner:** 2026-12-27, in the Phase 3 Final Documentation & Implementation Commission, and 2026-12-28, in its continuation. The two designs were approved the same day, in the Owner's Phase 3 Design Approval.
**This file is the canonical record** of what was decided for Phase 3, what was rejected, and what nobody has decided yet.
**Related:** [ADR-006](../adr/ADR-006-workspace-ownership-and-duplicate-recovery.md) says how the decisions are built · [Implementation plan](./phase-3-implementation-plan.md) says in what order

> **Source note.** The design approval says "subject to the revisions, clarifications, and constraints specified in the review". The Owner confirmed on 2026-12-28 that the review took place in the conversation, covered B1 to B8 and C1 to C5, and needs no separate document. **The approval and its five requirements are authoritative.**
>
> The decision IDs come from the Phase 3 readiness review, Revisions 1 to 10, which was delivered in conversation and is not in this repository. The commission also refers to a consolidated "Owner Decision Review". That document is not in the repository either. Where the commission and Revision 10 differ, **the commission governs**, and the differences are listed under [Corrections](#corrections-to-revision-10).

---

## Contents

- [How to read the status](#how-to-read-the-status)
- [Rejected: T21](#rejected-t21)
- [Approved decisions](#approved-decisions)
- [Approved 2026-12-28](#approved-2026-12-28)
- [The design approval of 2026-12-28](#the-design-approval-of-2026-12-28)
- [Corrections to Revision 10](#corrections-to-revision-10)
- [Engineering choices made under these decisions](#engineering-choices-made-under-these-decisions)
- [Approved 2026-12-29: Final Owner Decision Review](#approved-2026-12-29-final-owner-decision-review)
- [Approved 2026-12-29: Final Copy and Safety Follow-up](#approved-2026-12-29-final-copy-and-safety-follow-up)
- [Decided 2026-12-29: the four remaining questions, and the final wording review](#decided-2026-12-29-the-four-remaining-questions-and-the-final-wording-review)
- [Decided 2026-12-30: P2 to P5, and the check for leftover files](#decided-2026-12-30-p2-to-p5-and-the-check-for-leftover-files)
- [Decided 2026-12-31: failed Duplicates, Linux, and new files on Windows](#decided-2026-12-31-failed-duplicates-linux-and-new-files-on-windows)
- [Decided 2027-01-01: Q5 and Q6, and what stays open](#decided-2027-01-01-q5-and-q6-and-what-stays-open)
- [Decided 2027-01-01: two gaps that the closure review found](#decided-2027-01-01-two-gaps-that-the-closure-review-found)
- [Not approved, and still open](#not-approved-and-still-open)
- [Tests each decision needs](#tests-each-decision-needs)

---

## How to read the status

| Status | Means |
|---|---|
| **OWNER APPROVED** | The Owner decided it. Nothing else follows from this alone. |
| **DOCUMENTED** | An ADR or an amendment records it |
| **IMPLEMENTED** | Code exists |
| **BLOCKED** | It can't go further until something named happens |
| **DEFERRED** | The Owner moved it out of Phase 3 |
| **TESTED** | Automated tests cover it and pass on at least one platform |
| **VERIFIED** | Shown to work in the real conditions it is about, such as two real processes or a real junction |

A later status never follows from an earlier one. A test that did not run is **NOT RUN**, never a pass.

**In the table below, VERIFIED means verified on Windows 11 with NTFS, and nowhere else.** On Linux, every automated test for that system passed on 2026-12-29 and again on 2026-12-31, on Ubuntu 24.04. A few pages of a production build were looked at there too. The evidence for each status is in the [plan's results](./phase-3-implementation-plan.md#results).

## Rejected: T21

**T21 was the proposal to accept a small remaining risk:** that a change made by another program, in the last moment before a destructive step, could redirect that step. **The Owner rejected it.**

> The Owner does NOT accept the risk that an external filesystem change during the final TOCTOU window could redirect a destructive operation. This is a binding constraint. The implementation must provide stronger protection or disable destructive operations wherever safety cannot be established. Never silently fall back to path-based deletion and claim that it is safe.

**In these documents, a rule that "T21 forbids" something means this rejection,** never the rejected proposal.

It binds:

- Project deletion, and Language deletion if it is ever approved
- Clearing an unpublished copy
- Any file removal
- Any rename or move that could land outside its target
- Recovery cleanup

Where safety can't be established, the operation is disabled, the reason is shown, and reading and unaffected Projects keep working.

**Status:** IMPLEMENTED. On Windows, VERIFIED against a program that keeps swapping the target. Since 2026-12-29 also against a program that keeps redefining the drive's letter **and its permanent name**: Studio uses a path once, and then only what is open (ADR-006 WL-09). Everywhere else removal is disabled, which is TESTED on Windows and on Linux. Since 2026-12-31 the same holds for the name of every new file: on Windows it can't take another file's place, and on Linux none is stored (ADR-006 WL-26). Since 2027-01-01 clearing an unpublished copy also holds the name of the Project that must not be there: before, one that appeared in the last moment lost its Languages (ADR-006 WL-08).

**What is disabled because of it, or for the same reason**

| Operation | Windows | Linux |
|---|---|---|
| Deleting a Project, and finishing a deletion | Enabled. Disabled where the Windows helper can't run | **Disabled**, with the reason |
| Clearing a copy that was never published | The same | **Disabled** |
| Changing a stored Language: Save, Activate, Archive, Restore | The same | **Disabled**, with the reason (ADR-006 WL-17) |
| **Creating a Language** | The same | **Disabled**, with the reason (ADR-006 WL-17) |
| **Duplicating a Project that has Languages** | The same | **Disabled**, with the reason: a copy stores them again |
| Creating a Project, and duplicating one without Languages | The same | **Disabled** since 2026-12-31, with the reason (ADR-006 WL-26) |
| Keeping a copy, dismissing a notice, and every other recovery record | The same | **Disabled** since 2026-12-31, with the reason (ADR-006 WL-26). Existing records can be read, and stay as they are. |
| Everything, in a network folder, in a folder known to be synced, or on a filesystem that wasn't tested | **Refused** (ADR-006 WL-03) | **Refused** |

*Updated 2026-12-29, by the Final Copy and Safety Follow-up, and on 2026-12-31. "Disabled" means before it is used, at every width, and refused by the server as well.*

## Approved decisions

The order **T16 → T3a → T3b → T17 → T2 → T24** is part of the approval.

| ID | Decision | Recorded in | Status |
|---|---|---|---|
| **T16** | A workspace is identified by its folder, not by the text of its path | ADR-006 WL-01 | VERIFIED |
| **T3a** | One process per workspace | ADR-006 WL-02 | VERIFIED |
| **T3b** | Ownership is enforced, not assumed | ADR-006 WL-03 | VERIFIED |
| **T17** | One shared queue registry in the process | ADR-006 WL-04 | VERIFIED |
| **T2** | One queue covers every use case that touches the workspace | ADR-006 WL-05 | VERIFIED |
| **T24** | Nothing reaches storage without the queue | ADR-006 WL-06 | TESTED, by a lint rule that CI runs |
| **T28** | Unsupported links and mounts are refused | ADR-006 WL-07 | VERIFIED. Linux bind mounts: TESTED on Ubuntu 24.04 |
| **T32** | A destructive operation checks everything before it changes anything | ADR-006 WL-08 | VERIFIED, for a Project with its Languages |
| **T34** | If a check can't be made, the operation is refused | ADR-006 WL-07, WL-08 | TESTED |
| **T35** | Windows reparse markers that can't be inspected are refused | ADR-006 WL-07 | VERIFIED, with one marker type that Windows can't follow |
| **T23** | Reading stored contents and removing them are separate, storage-neutral contracts | ADR-003 SR-14 | TESTED |
| **T36** | `EntryLabel` is presentation-safe Application response data, never a path or an identifier | ADR-003 SR-14 | TESTED |
| **T37** | Clearing an unpublished copy is separate from deleting a published Project | ADR-003 SR-13, SR-14 | TESTED |
| **T9h** | A confirmed copy counts as one Copy Event, once | ADR-006 WL-13 | VERIFIED |
| **T9j** | Unresolved operations are tracked separately from Copy Events | ADR-006 WL-12, WL-13 | TESTED |
| **T9k** | When a copy may already exist, the author is asked for an explicit, one-time confirmation | ADR-006 WL-15 | VERIFIED |
| **T9l** | A recovery record's name carries the source's ID | ADR-006 WL-11 | TESTED |
| **T9m** | An unsettled copy can't be edited. Deleting it has its own rules. | ADR-006 WL-16 | TESTED. No screen edits a Project yet |
| **T9n** | **Unsigned tokens the browser could change are rejected.** Freshness uses a value the server can verify. | ADR-006 WL-14 | VERIFIED |
| **T9p** | A damaged copy that still opens may be kept | ADR-006 WL-16 | VERIFIED |
| **T40** | Recovery evidence that can't be identified blocks Duplicate in the whole workspace | ADR-006 WL-11 | VERIFIED |
| **T11** | Recovery records are flushed with the strongest supported guarantee. No universal power-loss promise is made. | ADR-006 WL-11; ADR-003 SR-12 | TESTED: the order of the steps. A power failure: NOT RUN |
| **T9o** | A record that is completely lost can't always be detected, and this is accepted | ADR-006 WL-11 | DOCUMENTED. It accepts a limit, so there is nothing to build |

## Approved 2026-12-28

These answer every question that blocked the Language work.

**VERIFIED here means** a production build in a real browser on Windows, or the real removal helper on a real folder. The [plan](./phase-3-implementation-plan.md#results) says which.

### What a Language is

| ID | Decision | Recorded in | Status |
|---|---|---|---|
| **P1** | A Language has an explicit `BaseLocale` | Domain Model §3 | TESTED |
| **P2** | `BaseLocale` is always one of `SupportedLocales` | Domain Model §3 | TESTED |
| **P3** | Removing a locale keeps its translations. Adding it again brings them back. | Domain Model §3 | TESTED |
| **P4a** | A `LocaleCode` with an extension or a private-use part is refused | Domain Model §4 | TESTED |
| **P4b** | A well-formed locale that nobody registered is accepted, with advice | Domain Model §4 | TESTED |
| **P5a** | A Code is 2 to 32 characters: ASCII letters, digits and single hyphens, starting with a letter and not ending with a hyphen. Outer spaces are trimmed, inner spaces refused. It is lowercased before it is compared, and unique in its Project. | Domain Model §3 | TESTED |
| **P5b** | An archived Language keeps its Code reserved | Domain Model §3 | TESTED |
| **P12** | `BaseLocale` can't be changed or removed in Phase 3 | Domain Model §3 | TESTED |
| **P14** | Draft becomes Active only through an explicit Activate | Domain Model §3 | TESTED |
| **P15** | An archived Language is read-only until it is explicitly restored | Domain Model §3 | TESTED |
| **P16** | Additional locales can be removed | Domain Model §3 | TESTED |
| **T10** | `Intl` may help Domain spell a locale. It isn't the only check of its syntax. | Domain Model §4 | TESTED |

### Storing and editing it

| ID | Decision | Recorded in | Status |
|---|---|---|---|
| **T1** | One file per Language: `<workspace>/<ProjectId>/languages/<LanguageId>.json`. Never found by its Code. | ADR-006 WL-17 | VERIFIED |
| **T4** | One unreadable Language fails the whole list of **that Project**. Other Projects aren't affected. | ADR-006 WL-17 | VERIFIED on the Workspace Entry |
| **N4** | Repeating a creation with its operation ID returns the same Language | ADR-006 WL-17 | TESTED on Windows. Creating is disabled on Linux |
| **P11** | A missing Language is said in place, without a redirect | ADR-006 WL-17 | VERIFIED |
| **P17a** | Edits are saved with an explicit Save | ADR-006 WL-17, WL-23 | VERIFIED on Windows. Disabled on Linux |
| **P17b** | Leaving with unsaved changes warns first | ADR-006 WL-23 | VERIFIED for links inside Studio. The browser's own question is TESTED |
| **P18** | A conflict shows both values for every conflicting field, and the author chooses | ADR-006 WL-23 | VERIFIED |

### Deleting and duplicating a Project

| ID | Decision | Recorded in | Status |
|---|---|---|---|
| **P6a** | Deleting a Project deletes its Languages, after a confirmation and a complete check. T21 still binds. **This closes gate U2.** | ADR-004 WS-08 | VERIFIED on Windows. Disabled elsewhere |
| **P6b** | The confirmation names every Language, not only how many | ADR-004 WS-08 | VERIFIED |
| **P7** | Unfinished operations are shown on the Picker after a restart | ADR-004 WS-08 | VERIFIED |
| **P8a** | Duplicate copies the Languages | ADR-006 WL-18 | VERIFIED on Windows. Disabled elsewhere, if there are any |
| **P8b** | A copied Language keeps its lifecycle state | ADR-006 WL-18 | VERIFIED |
| **N1** | Repeating a Duplicate with its operation ID returns the copy that was made, even if the name in the form changed | ADR-006 WL-19 | TESTED |
| **N3** | If the source changes before the copy is finished, Studio stops and asks | ADR-006 WL-20 | TESTED |
| **T5** | An interrupted deletion can be finished, by the approved recovery protocol and within T21 | ADR-006 WL-21 | VERIFIED on Windows. Disabled elsewhere |
| **T6** | Finishing one needs a review of what was recorded, and a confirmation by the person who owns the operation on this computer | ADR-006 WL-21 | VERIFIED on Windows. Disabled elsewhere |
| **T7** | A read-only Server Action reads the exact list before the confirmation | ADR-005 OP-13; ADR-004 WS-08 | VERIFIED |
| **T9** | Finished Duplicate records are kept for good, so an operation ID can never copy twice | ADR-006 WL-11, WL-19 | TESTED |
| **T12** | Files that Studio can't classify, or that have no recovery record, are shown on the Picker and never deleted by Studio | ADR-006 WL-22 | VERIFIED. A case that hid them was corrected on 2026-12-29 |

### Platforms, routes and design

| ID | Decision | Recorded in | Status |
|---|---|---|---|
| **T3c** | Phase 3 targets Windows and Linux. macOS isn't claimed until it is tested. | ADR-006 WL-03 | VERIFIED on Windows. TESTED on Linux, *where Studio only reads since 2026-12-31* |
| **T3d** | Network and synced folders are unsupported | ADR-006 WL-03 | VERIFIED for network paths on Windows. Known synced folders are refused since 2026-12-29: TESTED. **OPEN:** Google Drive for desktop can't be recognised reliably, and other programs may not be either |
| **P9a** | Language Management is a separate area before the Workspace Shell | ADR-004 WS-09; ADR-005 OP-13 | VERIFIED |
| **N2** | The Workspace Entry links to it, and says whether Languages exist. WS-05 is otherwise unchanged. | ADR-004 WS-09 | VERIFIED |
| **P9b** | The Language Management screens. Commissioned first, then approved with its recommendations and requirements, below. | [Design](./phase-3-language-management-design-proposal.md) | VERIFIED |
| **P9c** | The Picker's recovery interface. Commissioned first, then approved with its recommendations and requirements, below. | [Design](./phase-3-picker-recovery-design-proposal.md) | VERIFIED |
| **P19a** | `DeleteLanguage` waits until its content has ownership and deletion rules | Roadmap, Phase 3 | DEFERRED |
| **P20** | Project archive is outside Phase 3 | Roadmap, Phase 3 | DEFERRED |

## The design approval of 2026-12-28

The Owner approved **every recommendation of both designs**, and added five requirements. The revised designs contain them.

**The five requirements**

| ID | Requirement | Recorded in | Status |
|---|---|---|---|
| **V1** | Unsaved drafts survive the browser's Back and Forward | ADR-006 WL-23 | VERIFIED |
| **V2** | In a window narrower than 900px, existing edits can be saved or discarded, and nothing new can be edited | ADR-006 WL-23 | VERIFIED |
| **V3** | Unresolved Duplicate records are kept for good and stay findable, even when their notice is dismissed. **Dismissing never marks an operation as completed or confirmed.** | ADR-006 WL-24 | VERIFIED |
| **V4** | Keeping a partly deleted Project is excluded from Phase 3 | [Recovery design](./phase-3-picker-recovery-design-proposal.md#what-is-left-out-on-purpose) | DEFERRED |
| **V5** | The rejection of T21 is applied strictly: no destructive operation is enabled unless enough filesystem safety is established. Otherwise it stays disabled. | ADR-004 WS-07; ADR-006 WL-08 | VERIFIED on Windows, also with a removal helper that can't start. Other platforms are TESTED, with a simulated one |

**The recommendations**

| ID | Decision | Status |
|---|---|---|
| **B1**, **C1** | Visual approval of the drawings | OWNER APPROVED |
| **B2** | One page for a Language's overview and settings | OWNER APPROVED |
| **B3** | The list links to the Workspace Entry by the Project's name. It isn't a way back to Projects. | OWNER APPROVED |
| **B4** | Archived Languages stay in the same list | OWNER APPROVED |
| **B5** | The tab keeps a draft | OWNER APPROVED. See V1 |
| **B6** | Names in other locales are editable | OWNER APPROVED |
| **B7** | `SyField` takes `lang` and `dir` | OWNER APPROVED |
| **B8**, **C5** | The wording | OWNER APPROVED |
| **C2** | The dialog's sentence is enough as the owner's confirmation (T6) | OWNER APPROVED |
| **C3** | The notice of a copy that can't be confirmed may be dismissed | OWNER APPROVED. See V3 |
| **C4** | Keeping what is left of a half-deleted Project | DEFERRED. See V4 |

**The approval doesn't allow** committing, merging or pushing anything.

## Corrections to Revision 10

These replace the readiness review's wording.

| Topic | Revision 10 said | The decision |
|---|---|---|
| No file at the copy's destination | "Confirmed absent" | **Missing files alone don't prove that a copy was never published.** The operation stays unresolved until there is sufficient evidence. |
| States | Copied, absent, unknown, damaged | Confirmed Published · Confirmed Not Published · Unresolved · Published Then Deleted · Integrity Finding |
| Deleting a published copy | Could end the event | Deletion changes what exists now. It never erases the Copy Event. |
| Freshness token | Unsigned is enough (T9n) | Rejected. The browser must not be able to raise the value it has "seen". |
| The last moment before a removal | Accept the risk (T21) | Rejected, as above |
| `EntryLabel` | Declared beside the contract in Domain | It belongs to the Application's response |

## Engineering choices made under these decisions

These are **not Owner decisions**. They are how the decisions above were built, and the Owner may change any of them.

| Choice | Where |
|---|---|
| The ownership signal is a named pipe on Windows and an abstract socket on Linux. macOS and network drives are refused. | ADR-006 WL-02, WL-03 |
| Removals on Windows run through a small helper in the Windows PowerShell that ships with the system | ADR-006 WL-08 |
| Removals are disabled on every other platform | ADR-006 WL-08 |
| The paths `/workspace/{projectId}/languages` and `.../languages/{languageId}` | ADR-005 OP-13 |
| A save's temporary file is beside the Projects, not in the Language's folder, where a leftover would block deleting the Project | ADR-006 WL-17 |
| A save holds the stored file so that no other program can open it, compares it, and writes into it. It gives up the rename's all or nothing in a power failure. | ADR-006 WL-17 |
| Writes and removals on Windows use a path once, to open the workspace, and after that only what is open. *(Corrected 2027-01-01: this row still named the drive's own name, which was replaced on 2026-12-29.)* | ADR-006 WL-09 |
| The operation ID of a creation is kept in the Language's own file | ADR-006 WL-17 |
| Every deletion has a record, also of a Project without Languages. Before 2026-12-29 that one had none. | ADR-006 WL-21 |
| The full record of a finished deletion isn't removed, because that would be an automatic deletion. Studio doesn't read it for a decision any more. | ADR-006 WL-21 |
| On Windows, one helper process makes every change and keeps running while Studio does | ADR-006 WL-09 |
| Languages are listed in the order of their Codes | [P9b design](./phase-3-language-management-design-proposal.md) |
| A new locale is stored in its usual spelling. One that is stored already keeps the spelling it has. | Domain Model §4 |
| The browser gets a Project's ID and name with its Languages, and nothing else about it | ADR-005 OP-13 |
| A dismissal is a separate file beside the record, and isn't one of its outcomes | ADR-006 WL-24 |
| Recovery records are only ever added, never changed or removed | ADR-006 WL-11 |
| The name of a Project that must not appear is held with an empty file, which Windows removes when it is closed | ADR-006 WL-08 |
| A record has to be new. For an outcome or a dismissal, a file that has its name already is enough, and a folder or a link isn't. | ADR-006 WL-11 |
| Starting a copy finishes it in the same request when there is nothing to ask | ADR-006 WL-15 |
| `ProjectRepository.delete` is removed, so no path-based removal exists to call | ADR-003 SR-13 |
| `ProjectRepository.save` also takes what was read. A stored Project is changed in the way of a Language, and only while it is still that. | ADR-003 SR-12 |
| Studio's code for writing on Linux is removed, not only switched off | ADR-006 WL-26 |
| On Linux the server refuses before it settles earlier copies and deletions, because settling adds an outcome | ADR-006 WL-26 |
| When a new file's name is taken, Studio's own finished file stays under its temporary name. The Picker names both, and deletes neither. | ADR-006 WL-26 |
| The wording and placement of every message that no approved drawing shows | Under **wording**, below |

## Approved 2026-12-29: Final Owner Decision Review

| Section | Decision | Recorded in | Status |
|---|---|---|---|
| **1. Wording** | 109 texts are approved: 56 rows as they were, 17 revised, and W50, W65 and the apostrophes made consistent. No other text is approved by this. | [Wording review](./phase-3-copy-review.md) | IMPLEMENTED, and checked in both directions |
| **2. T29** | One unreadable Project doesn't hide the others. Each unreadable file has its own notice. Recovery notices and unknown files stay visible on their own. Nothing is deleted or repaired. | ADR-003 SR-10; ADR-004 WS-07; ADR-006 WL-22 | VERIFIED on Windows, seen on Linux |
| **3. Synced folders** | Folders that are known to be synced are refused. Universal detection isn't claimed. | ADR-006 WL-03 | TESTED, and seen in a production build with a stand-in for OneDrive's folder |
| **4. Saving** | The protection on Windows is accepted as an improvement, not as absolute. Memory mapping, hard links and power failure stay documented as limits. On Linux, changing a Language stays disabled, visibly and with a reason. | ADR-006 WL-17 | TESTED. **A power failure: NOT RUN** |
| **5. Drive identity** | The risk that the permanent volume name is redefined is **not accepted**. It has to be proven that it can't redirect an operation, or the operation stays disabled. | ADR-006 WL-08, WL-09 | TESTED: no redirection worked. T21 stays binding. |
| **6. Linux** | Node may be installed for one user in Ubuntu, to run the tests. Deleting, clearing copies and changing Languages stay disabled there. | [Plan](./phase-3-implementation-plan.md#results) | TESTED |
| **7. Records** | A finished deletion keeps a permanent minimal record. An unfinished one keeps everything. A finished operation can't start a second deletion. | ADR-006 WL-21 | TESTED, and seen on real files |
| **8. Outstanding** | A power failure and a screen reader aren't tested. **Phase 3 isn't ready for production, and isn't frozen.** | [Plan](./phase-3-implementation-plan.md#not-run) | **NOT RUN** |

> **Corrected the same day.** This place said that "mutations" on Linux means changing a stored Language, and that creating one still works there. **The Owner rejected that reading:** the approval covered every change to a Language's data. Section 3 below applies.

## Approved 2026-12-29: Final Copy and Safety Follow-up

| Section | Decision | Recorded in | Status |
|---|---|---|---|
| **1. New wording** | N1 to N5, in the Owner's revised words. File names are shown from the workspace on, not as full paths. | [Wording review](./phase-3-copy-review.md); ADR-003 SR-10 | IMPLEMENTED, TESTED. The full path stays in one approved sentence, in the header |
| **2. W68, W69** | Replaced. A text has to be true in every case where it appears. | [Wording review](./phase-3-copy-review.md#w68-and-w69-were-replaced); ADR-006 WL-19 | IMPLEMENTED, TESTED. One case got another text, which was decided on 2026-12-30 (P4, P5) |
| **3. Linux** | Creating a Language stays disabled until its safety is established on its own. **An Owner decision isn't narrowed without an explicit approval.** | ADR-006 WL-17 | IMPLEMENTED, TESTED. Creating: **DISABLED** |
| **4. Google Drive for desktop** | To be recognised and refused if that is reliable. If not, the exact limit goes to the Owner, and synced folders aren't called resolved. | ADR-006 WL-03 | **Not reliable. OWNER REVIEW REQUIRED** |
| **5. Windows component can't start** | `New Project` and `New language` are disabled before they are used, with the given reason beside them | ADR-006 WL-09; ADR-004 WS-07 | IMPLEMENTED, TESTED with a component that can't start. A company policy: NOT RUN |
| **6. Filesystems** | What was verified is written down, and not generalised from NTFS. Anything else stays disabled. | ADR-006 WL-03 | IMPLEMENTED: only NTFS on Windows and ext2 to ext4 on Linux are accepted. TESTED |
| **7. Outstanding** | A power failure and a screen reader stay NOT RUN. **Phase 3 isn't ready for production, and isn't frozen.** | [Plan](./phase-3-implementation-plan.md#not-run) | **NOT RUN** |
| **8. Git** | No commit, push, merge, rebase, fetch, pull, staging or branch change | — | Followed |

## Decided 2026-12-29: the four remaining questions, and the final wording review

| Subject | Decision | Recorded in | Status |
|---|---|---|---|
| **Google Drive for desktop** | A test with a real installation is authorized, in every mode of synchronization. *(On 2026-12-31 the Owner decided not to install it.)* **A confirmation by the person who chooses the folder doesn't replace reliable recognition.** If recognition isn't reliable, the limit stays documented, and synced folders aren't called resolved. | ADR-006 WL-03 | **OPEN. NOT RUN:** it isn't installed |
| **P1** | Approved as written, if `Keep this copy` and `Dismiss` really need the Windows component. They do: with it, each writes one record; without it, both fail and nothing changes. | [Wording review](./phase-3-copy-review.md) | OWNER APPROVED, IMPLEMENTED, TESTED |
| **P2, P3** | **Not approved** as written | [Wording review](./phase-3-copy-review.md) | Replaced on 2026-12-30, see below |
| **"Nothing was copied."** | **Not approved,** in any place. It may be said only if Studio can establish it. That no `.sayva` file was published isn't enough, because Duplicate writes the Languages first. | [Wording review](./phase-3-copy-review.md) | Replaced on 2026-12-30, see below |
| **Full path** | Stays in "Studio is looking in {full path}", and doesn't spread to other messages | [Wording review](./phase-3-copy-review.md) | OWNER APPROVED, IMPLEMENTED |
| **`New Project`** | Disabled before it is used whenever the workspace can't safely take a new Project, with the cause beside it. The same for other actions with the same limit. | ADR-006 WL-09 | OWNER APPROVED, IMPLEMENTED, TESTED, and looked at in a production build on Windows |
| **Test numbers** | Each run is reported with its own number. A sum isn't a run. | [Plan](./phase-3-implementation-plan.md#automated-tests) | Followed, and corrected there |

N1 to N6, W68 and W69 stay approved. T21 and T3d stand unchanged. Nothing was committed.

## Decided 2026-12-30: P2 to P5, and the check for leftover files

| Subject | Decision | Recorded in | Status |
|---|---|---|---|
| **P2, P3** | Approved, in the words that the Owner proposed on 2026-12-29 | [Wording review](./phase-3-copy-review.md) | OWNER APPROVED, IMPLEMENTED, TESTED |
| **P4:** "No project copy was created." | Approved, and shown only after Studio has seen that no Project was published and that nothing of the attempt is left | ADR-006 WL-25 | OWNER APPROVED, IMPLEMENTED, TESTED |
| **P5:** "The copy wasn’t finished. Some of its files may still be in the Projects folder." | Approved for the cases where files are left. *Replaced on 2026-12-31 by two texts.* | ADR-006 WL-25 | Replaced |

**Two details weren't part of the question,** and were chosen while building. With P5 the error offers `Retry`, as it does with P4, because it is known that there is no copy yet. And a question about a source that changed again still says that files may be left, if an earlier attempt left some.

**Asked at the same time, and not answered:** `New Project` and `Duplicate` on Linux, and the installation of Google Drive for desktop. *Both were decided on 2026-12-31, below.*

## Decided 2026-12-31: failed Duplicates, Linux, and new files on Windows

The Owner decided twice on this day.

**First,** about what was open after 2026-12-30:

| Subject | Decision | Recorded in | Status |
|---|---|---|---|
| **What a failed Duplicate says** | Three texts for three states: nothing is left, files are left, or Studio can't look. "Never claim that no copy was created unless the implementation has sufficient evidence." | [Wording review](./phase-3-copy-review.md#added-on-2026-12-31), P4, Q3, Q4 | OWNER APPROVED, IMPLEMENTED, TESTED |
| **When Studio looks** | At once, after every failed Duplicate, write errors included. The open drawer shows the result. `Retry` stays safe beside files that are left. | ADR-006 WL-25 | OWNER APPROVED, IMPLEMENTED, TESTED |
| **The Duplicate drawer's width** | The same maximum as the `New language` drawer's | — | OWNER APPROVED, IMPLEMENTED, TESTED |
| **`New Project`, and `Duplicate` without Languages, on Linux** | Measure them on the `.sayva` file itself. Disable them if they write in the unsafe way. They did. | ADR-006 WL-26 | OWNER APPROVED, IMPLEMENTED, TESTED |
| **Google Drive for desktop** | It isn't installed or configured. It stays untested, and no support is claimed. | ADR-006 WL-03 | **OPEN. NOT RUN** |

**Then,** the Final Linux Restrictions and Windows No-Replace Safety:

| Section | Decision | Recorded in | Status |
|---|---|---|---|
| **1. Linux wording** | Two texts are approved exactly as written. P2 and P3 stay. | [Wording review](./phase-3-copy-review.md#added-on-2026-12-31), Q1, Q2 | OWNER APPROVED, IMPLEMENTED, TESTED |
| **2. New files on Windows** | A new Project never overwrites a file. That IDs are random is no argument. No check followed by a write or a rename. T21 isn't weakened. | ADR-006 WL-26; ADR-003 SR-12 | OWNER APPROVED, IMPLEMENTED, VERIFIED on Windows 11 with NTFS |
| **3. Recovery records on Linux** | Everything that creates or changes one is disabled, in the page and on the server. Existing records can be read, and none is changed or removed. | ADR-006 WL-26 | OWNER APPROVED, IMPLEMENTED, TESTED |
| **4. Documentation** | It may be updated after the checks | This document and the ones it names | DOCUMENTED |
| **5. Outstanding** | A power failure and a screen reader stay NOT RUN. **Phase 3 isn't ready for production, and isn't frozen.** | [Plan](./phase-3-implementation-plan.md#not-run) | **NOT RUN** |
| **6. Git** | No commit, push, merge, rebase, fetch, pull, staging or branch change | — | Followed |

**Not part of either decision:** the words beside `Keep this copy` and `Dismiss` on Linux. Section 3 asks for a clear reason and gives none. Two were written (Q5, Q6). *The Owner approved both on 2027-01-01, below.*

## Decided 2027-01-01: Q5 and Q6, and what stays open

| Subject | Decision | Recorded in | Status |
|---|---|---|---|
| **Q5,** beside `Keep this copy` | Approved exactly as written: "Keeping a copy is turned off because Studio can’t safely save your choice on this computer." | [Wording review](./phase-3-copy-review.md#added-on-2026-12-31) | OWNER APPROVED, IMPLEMENTED, TESTED |
| **Q6,** beside `Dismiss` | Approved exactly as written: "Dismissing a notice is turned off because Studio can’t safely save your choice on this computer." | [Wording review](./phase-3-copy-review.md#added-on-2026-12-31) | OWNER APPROVED, IMPLEMENTED, TESTED |
| **The change of 2026-12-31:** new files on Windows, and reading only on Linux | The implementation and the reported verification are accepted **for this change only,** subject to the open items below | ADR-006 WL-26; [Plan](./phase-3-implementation-plan.md#results) | OWNER APPROVED |
| **Other wording** | No further changes | — | Followed |
| **Git** | No commit, push, staging, merge, rebase, fetch or branch change, and no cleaning of the working tree | — | Followed |

**The Owner keeps these open. None has been verified** ([plan](./phase-3-implementation-plan.md#not-run)):

1. A power failure
2. A real screen reader
3. Windows 10
4. A real drive with FAT32, exFAT or ReFS
5. Google Drive and other sync programs
6. Linux outside WSL

**Phase 3 isn't ready for production, and isn't frozen.**

## Decided 2027-01-01: two gaps that the closure review found

The Owner had the whole phase reviewed without changing anything. The review found two gaps in operations that were enabled on Windows, and the Owner asked for both to be fixed and recorded here.

| Gap | What could happen | Now | Recorded in | Status |
|---|---|---|---|---|
| **Clearing an unpublished copy** | Studio looked for a published Project, and removed the copy's files a moment later. A Project that appeared in between lost its Languages. **T21 names this operation.** | Studio takes that name itself and holds it until everything is removed. If anything has it, nothing is removed. | ADR-006 WL-08; ADR-003 SR-13 | IMPLEMENTED, VERIFIED on Windows 11 with NTFS, also in a race with a second process |
| **The record of a deletion** | If something had the record's name, the Project was deleted without a record. If that had stopped halfway, nothing would have said so. | Nothing is deleted. The same holds for the record of a copy. | ADR-006 WL-11, WL-21 | IMPLEMENTED, VERIFIED on Windows 11 with NTFS, in a production build |

- **On Linux nothing changes:** nothing is stored or removed there.
- **No text was added or changed.**
- **A new limit:** after a power failure while a copy is cleared, an empty file with a Project's name might stay. **NOT RUN.**
- **The open items above stay open.** Nothing was committed.

## Not approved, and still open

**Nothing below has been decided.** Every question that blocked the Language work, and both designs, were answered on 2026-12-28.

**Open, and not blocking what was built**

- **Synced folders of Google Drive for desktop: OPEN.** They can't be recognised reliably (ADR-006 WL-03). Nothing was run against the real program. *On 2026-12-31 the Owner decided not to install it.* A one-time confirmation was ruled out as a substitute.
- **Everything that writes or deletes, on Linux.** T3c names Linux as a target, and no mechanism was established there that satisfies T21 as a whole. So Studio only reads there (ADR-006 WL-08, WL-17, WL-26).
- **A real screen reader, and a real drive with FAT32, exFAT or ReFS.** Neither has been tested.
- **Windows 10, and Linux outside WSL.** Nothing has been run there. Studio runs there, because the filesystem is the same.
- **What a power failure does to a save on Windows** (ADR-006 WL-17). It hasn't been tested, so the limit stands.
- **Other sync programs that Studio can't recognise** (T3d). The rule for them is on paper only.
- **A text for Linux without `/proc`.** It is refused with W72, which says to choose a folder on a local drive. That advice doesn't help there.

**Found by the closure review of 2027-01-01, and not decided.** None of them lets Studio overwrite or remove a file it shouldn't. For each, the Owner decides whether it is changed or accepted.

- **What a Duplicate says on a full drive: OPEN.** If the note that no copy was made can't be written either, two answers don't fit what was said before. Both first messages are true, and no second copy is made without asking. Seen with the real use cases on a workspace in memory, not on a full drive.

  | What the failed attempt left | First message | After `Retry` |
  |---|---|---|
  | Nothing | "No project copy was created." | Studio asks whether a copy was made, and goes on asking once there is room again |
  | A file, and the drive is still full | "The copy wasn’t finished. Some of its files remain in the Projects folder." | "Studio can’t read its recovery records." In truth it can't write one. |

- **An empty Projects folder where PowerShell is blocked: OPEN.** `New Project` is disabled there. But a request that is sent to the server directly makes the configured folder, if it is missing, before storing the Project fails. No file is written. Its filesystem isn't checked first, because only the Windows component can do that. Seen in the code, and with the use case in memory.

**Found by the same review, and closed on 2027-01-01.** Seven statements in the documents were out of date. The Owner approved correcting them. Each correction is dated in its place, apart from a table row in ADR-006 WL-09 that was only moved back into its table: in this register (engineering choices), ADR-003 (SR-11, SR-12), ADR-005 (OP-09, Status), ADR-006 (WL-09, WL-26) and the Workspace Entry design (Phase 3 amendment). What Studio does didn't change.

**Also found by that review: CI didn't run the Windows safety tests. CLOSED on 2027-01-01.** CI ran on Ubuntu only. Studio writes and removes on Windows only, so the tests that protect this were skipped there. Now a second job runs all tests and the build on Windows, on every push. Its first run failed, because one race test depended on the speed of the computer. That test was corrected, and Studio didn't change. [The run after that](https://github.com/MuhammedAshrafM/SayvaStudio/actions/runs/53173966471) passed on both systems. GitHub's computer runs Windows Server, so Windows 10 stays open.

## Tests each decision needs

| Area | Decisions |
|---|---|
| Identity: the same folder by different paths, and a different folder at the same path | T16 |
| Two real processes; the owner killed; the next one starts | T3a, T3b |
| One queue across pages and Server Actions, in a production build | T17, T2 |
| Order kept; a failure releases its turn; no code path skips the queue | T2, T24 |
| Symlinks, junctions, mounted volumes, unknown markers, bind mounts, missing `/proc` | T28, T34, T35 |
| A file or folder swapped at the last moment; removal disabled where it can't be safe | T21, T32 |
| A Project that is published while an unpublished copy is cleared, at any step and in a race: nothing of it is removed. A weaker version is found. | T21, T37 |
| A record is flushed, then renamed; a crash at each step; unknown files block | T11, T9l, T40 |
| A record whose name is taken by a file, a folder or a link: nothing is copied or deleted, and what has the name stays | T5, T11 |
| One event per copy; the same operation never makes two | T9h, T9j |
| A confirmation is used once and only for its question; a forged token is refused | T9k, T9n |
| Published, then deleted; missing files stay unresolved | Corrections |
| An unsettled copy is locked; a damaged copy can be kept | T9m, T9p |
| Every rule of a Code and a locale, at its limits | P4a, P4b, P5a, T10 |
| A base locale that can't move; a removed locale that comes back with its text | P1, P2, P3, P12, P16 |
| Only the approved transitions; an archived Language refuses edits | P14, P15 |
| A Code reserved by a draft, an active and an archived Language | P5b |
| One damaged file fails its own Project's list, and no other | T4 |
| The same creation twice, in one run and after a restart | N4 |
| Conflicting and non-conflicting edits; unsaved changes | P17a, P17b, P18 |
| A deletion's exact list; a change after it was shown; a crash at each step | P6a, P6b, T5, T6, T7 |
| A copy with Languages; its source changed in the middle | P8a, P8b, N1, N3 |
| Unclassified files are shown and never touched | T12 |
| A draft that comes back after Back and Forward, and still finds a conflict | V1 |
| A narrow window: saving and discarding work, and no field, locale or state can be changed | V2 |
| A dismissed notice: the copy stays unresolved after a restart, is still asked about, and can be found | V3 |
| Finishing a deletion is disabled wherever removal isn't safe, in the page and on the server | V5 |
| No Language is stored where that wasn't verified: a new one, a copied one or a changed one; the controls are disabled before they are used | Follow-up, 3 |
| The Windows component can't start: every control that writes is disabled at every width, with its reason, and reading works | Follow-up, 5 |
| A drive with another filesystem is refused, and nothing is written there | Follow-up, 6 |
| Another program takes a new file's name at any step: its file stays the same, byte for byte, and saving fails. Weaker versions are found. | 2026-12-31, 2 |
| On Linux every command that writes is refused, in the page and on the server, and no file changes | 2026-12-31, 3 |
| No answer that reaches the browser holds the workspace's full path, apart from the header's line | Follow-up, 1 |

Results are in the [implementation plan](./phase-3-implementation-plan.md#results).

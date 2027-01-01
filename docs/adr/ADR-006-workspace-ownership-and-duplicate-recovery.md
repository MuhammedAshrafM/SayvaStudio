# ADR-006 — Workspace Ownership, the Queue, and Duplicate Recovery

**Status:** Approved — the decisions by the Owner from 2026-12-27 to 2027-01-01, the engineering under them as marked
**Applies to:** `packages/domain`, `packages/application`, `packages/infrastructure`, and the Composition Root in `apps/studio`
**Related:** [Owner Decision Register](../planning/phase-3-owner-decision-register.md) · [ADR-003](./ADR-003-storage-mechanism-and-project-persistence.md) (storage; SR-12 to SR-14) · [ADR-004](./ADR-004-project-management-is-pre-shell.md) (WS-06 to WS-09) · [ADR-005](./ADR-005-opening-a-project-the-workspace-url.md) (OP-12, OP-13) · [Architecture Blueprint](../architecture/architecture-blueprint.md) (AD-04, AD-05)

## Contents

- [Context](#context)
- [Decision](#decision)
  - [A workspace is its folder (WL-01)](#a-workspace-is-its-folder-wl-01)
  - [One process owns a workspace (WL-02)](#one-process-owns-a-workspace-wl-02)
  - [Ownership is enforced (WL-03)](#ownership-is-enforced-wl-03)
  - [One registry per process (WL-04)](#one-registry-per-process-wl-04)
  - [One queue, covering everything (WL-05)](#one-queue-covering-everything-wl-05)
  - [Nothing skips the queue (WL-06)](#nothing-skips-the-queue-wl-06)
  - [Links and mounts are refused (WL-07)](#links-and-mounts-are-refused-wl-07)
  - [A removal acts on the object it checked, or doesn't run (WL-08)](#a-removal-acts-on-the-object-it-checked-or-doesnt-run-wl-08)
  - [A write can't leave the workspace (WL-09)](#a-write-cant-leave-the-workspace-wl-09)
  - [Reading and removing are separate contracts (WL-10)](#reading-and-removing-are-separate-contracts-wl-10)
  - [Recovery records (WL-11)](#recovery-records-wl-11)
  - [What is known about a copy (WL-12)](#what-is-known-about-a-copy-wl-12)
  - [Copy Events (WL-13)](#copy-events-wl-13)
  - [The freshness token (WL-14)](#the-freshness-token-wl-14)
  - [The one-time confirmation (WL-15)](#the-one-time-confirmation-wl-15)
  - [Unsettled copies (WL-16)](#unsettled-copies-wl-16)
  - [Language storage (WL-17)](#language-storage-wl-17)
  - [A copy includes the Languages (WL-18)](#a-copy-includes-the-languages-wl-18)
  - [One attempt, one copy (WL-19)](#one-attempt-one-copy-wl-19)
  - [A source that changes is asked about (WL-20)](#a-source-that-changes-is-asked-about-wl-20)
  - [Deleting a Project with Languages (WL-21)](#deleting-a-project-with-languages-wl-21)
  - [Files that nothing explains (WL-22)](#files-that-nothing-explains-wl-22)
  - [Saving an edit (WL-23)](#saving-an-edit-wl-23)
  - [Dismissing a notice (WL-24)](#dismissing-a-notice-wl-24)
  - [What an unfinished copy left behind (WL-25)](#what-an-unfinished-copy-left-behind-wl-25)
  - [A new file never takes another one's place (WL-26)](#a-new-file-never-takes-another-ones-place-wl-26)
- [The Windows removal helper — review](#the-windows-removal-helper--review)
- [Alternatives considered](#alternatives-considered)
- [Consequences](#consequences)
- [Explicitly not decided here](#explicitly-not-decided-here)

---

## Context

Phase 2 assumed one Studio, used by one person, doing one thing at a time ([AD-05](../architecture/architecture-blueprint.md)). Nothing enforced that assumption:

- Two Studios could open the same folder.
- Two requests could read and write the same files at once. "Code unique within Project" can't be kept that way.
- A Duplicate whose reply was lost could be repeated without anyone noticing.
- Delete removed a file by its path. Another program could change what that path means at the last moment.

Phase 3 adds content that belongs to a Project, so each of these gets worse. **T21, the proposal to accept the last one as a small risk, was rejected by the Owner.**

## Decision

### A workspace is its folder (WL-01)

*T16.*

- A workspace is identified by the folder's device number and file number, as the operating system reports them. The text of the path is not its identity.
- The same folder reached through a junction, a symlink, different capitals or a relative path is **one** workspace.
- A different folder that later appears at the same path is **another** workspace.
- Once claimed, a workspace must stay where it is. If the same folder turns up at another real path, Studio refuses it until it restarts, because its files are reached through the old path.
- Studio works on the folder's resolved path, so a link used to reach the root can't be pointed elsewhere while Studio runs.
- A folder that doesn't exist yet has no identity. Pages show the first-run state, and the first Create makes the folder and then claims it.

### One process owns a workspace (WL-02)

*T3a.*

- The owner listens on a system endpoint whose name is a hash of the workspace's identity: a **named pipe** on Windows, an **abstract socket** on Linux.
- The system allows one listener per name, and closes the endpoint when the process ends, however it ends. There is **no lock file and no process ID** to become stale.
- The endpoint carries no data. Any connection is closed at once.

### Ownership is enforced (WL-03)

*T3b.*

- Every turn first checks that the folder at the path is still the folder that was claimed. If it isn't, nothing runs.
- A second Studio is **refused, and says so** on the Picker and on the Workspace Entry. It reads nothing.
- Where ownership can't be established, Studio refuses the folder rather than running without it:

| Place | Result |
|---|---|
| Local drive on Windows | Supported |
| Local filesystem on Linux | Supported for development and tests. *From 2026-12-28 a target of Phase 3, below. Since 2026-12-31 for reading only (WL-26).* |
| Network drive or network filesystem | **Refused.** The endpoint isn't visible to other machines. |
| A Windows folder seen from WSL | **Refused**, for the same reason |
| macOS and others | **Refused.** No endpoint with these properties has been verified. |

**Limits.** Only Studio respects ownership; other programs can still change files. On Linux, two containers with separate networks don't see each other's endpoint.

> **Amended 2026-12-28 (T3c, T3d).**
> - Phase 3 targets **Windows and Linux**. macOS stays refused, and isn't claimed until it is tested.
> - **Network folders and synced folders are unsupported.** Studio refuses a network folder. It **can't recognise a synced one**, such as a OneDrive or Dropbox folder, so for those this is a rule for the person who chooses the folder.
> - Deleting stays disabled on Linux (WL-08). T3c doesn't weaken T21.

> **Amended 2026-12-29** (Final Owner Decision Review, sections 3 and 5).
> - **Studio refuses a folder that it knows to be synced.** It reads nothing there, writes nothing, and doesn't create the folder. It says why, on the Picker, the Workspace Entry and the Languages area. It asks again in every turn, because a sync program can take over a folder at any time.
> - **How it knows,** for the folder and every folder above it:
>
> | Asked | Recognises |
> |---|---|
> | Windows, about the open folder (`CfGetSyncRootInfoByHandle`) | OneDrive, and every program that registers its folder with Windows in the same way |
> | The folders that OneDrive names in its environment variables | OneDrive, also where it doesn't register |
> | Dropbox's own settings file, `info.json` | Dropbox |
> | Marks inside the folders: `.stfolder`, `.sync_….db`, `._sync_….db` | Syncthing, Nextcloud and ownCloud |
> | Two more marks, `.tmp.driveupload` and `.tmp.drivedownload` | Google Drive for desktop, **sometimes** (next amendment) |
>
> - **This is not complete, and isn't claimed to be.** "Not refused" means "not known to be synced". Not recognised are, among others, **Google Drive for desktop** in both of its modes, programs that leave no mark, a backup or copy script, and any older or unknown program. For those, T3d stays a rule for the person who chooses the folder.
> - **The drive no longer needs a name of its own.** The first correction of that day needed one. WL-09 now works without it.

> **Amended again 2026-12-29** (Final Copy and Safety Follow-up, sections 4 and 6).
>
> **Studio works only on a filesystem that its protections were tested on.** They depend on what a filesystem does, and not every one does it: a number that stays with a file, a rename that is one step, a file that can be kept to oneself. So Studio names what was tested, and refuses the rest with the message for an unsupported place. It asks the open folder itself, when it claims a workspace and again before each change on Windows.
>
> | Where | What was run | Result |
> |---|---|---|
> | **Windows 11 Pro, local drive, NTFS** | Every suite, the attack tests of WL-09 and WL-17, and production builds | **Supported** |
> | **Ubuntu 24.04 in WSL 2, ext4** | Every suite, and production builds | **Supported.** Nothing stored is replaced or removed there (WL-08), and no Language is stored (WL-17). *Since 2026-12-31 nothing is stored there at all: Studio only reads (WL-26).* |
> | **The same Ubuntu, ext2 and ext3** | The storage suite, and Studio's tests of copies, recovery and Languages, on real filesystems in an image file | **Supported,** with the same limits. They call themselves the same as ext4. |
> | A filesystem in memory (tmpfs) | That it is refused | **Refused** |
> | Another filesystem on Windows, such as FAT32, exFAT or ReFS | That a drive with another name than NTFS is refused. **The other name was simulated.** No such drive was available. | **Refused** |
> | btrfs, xfs, FUSE, overlay and others on Linux | Nothing | **Refused,** because they aren't on the list |
> | Windows 10, and Linux outside WSL | **NOT RUN.** Studio can't tell from the filesystem, so it does run there. | **Not verified** |
>
> **Limits.** A filesystem says its own name. A pretended drive that calls itself NTFS isn't noticed. Where the Windows helper can't run, Studio can't ask, and doesn't write anything either (WL-09).
>
> **Google Drive for desktop: OPEN, OWNER REVIEW REQUIRED.** No reliable way to recognise its folders was found. It isn't installed on the development computer, so **nothing below was checked against the real program.**
>
> | How it is used | What Studio does |
> |---|---|
> | **Streamed files,** on a drive that Google Drive pretends to have | Refused by the rule above, if that drive calls itself FAT32, as published examinations say |
> | **Mirrored files,** or a folder of this computer that is synced | **Usually accepted.** These are ordinary folders on an ordinary drive, wherever the person put them. |
>
> - **Google documents no way to ask** which folders are synced: no programming interface, no registry value and no file. It doesn't register them with Windows either, as far as is published.
> - **What is known to hold the list** is a private database of the program (`root_preference_sqlite.db`). Only people who examine computers have described it. Its layout differs between versions, and whether a folder leaves it when syncing ends isn't known. Studio doesn't read it: a guess there could refuse a good folder, or accept a synced one without a word.
> - **What Studio does look for:** the folders `.tmp.driveupload` and `.tmp.drivedownload`, which people report finding in synced folders. They come and go. So finding one means that the folder is, or was, synced. **Finding none means nothing.**
> - **So handling of synced folders isn't finished,** and T3d stays a rule for the person who chooses the folder.

### One registry per process (WL-04)

*T17.*

- One registry, on the process's global object, holds each claimed workspace with its queue, its Copy Events and its waiting confirmations.
- The framework may load the Composition Root more than once, for pages and for Server Actions. All copies find the same registry.
- **The whole ready-to-run service is shared**, not only the queue. Each loaded copy has its own error classes, so an error thrown by one copy isn't recognised by another.
- The registry entry is created in one step, before anything is awaited, so two first requests can't both claim.

### One queue, covering everything (WL-05)

*T2.*

- Every use case that reads or writes the workspace takes **one turn**, from its first read to its last write.
- First come, first served. A failure releases the turn like a success does.
- A turn is never held while waiting for the author. A question ends it, and the answer is a new request.
- A use case never takes a turn inside a turn. Use cases aren't given the queue, so they can't.
- **There is no time limit on a turn.** A timeout can't stop a file operation that has started, so another turn could overlap it. A disk that never answers blocks Studio until it restarts.

The queue lives in Application. It can be created only from an owned workspace, so it can't exist without WL-02.

### Nothing skips the queue (WL-06)

*T24.*

- The Composition Root hands out **ready-to-run use cases**, each already queued. It no longer hands out repositories.
- A lint rule stops every other file in `apps/studio` from importing `@sayva/infrastructure` or Node's filesystem modules. It covers static imports, `import()` and `process.getBuiltinModule`. Tests are exempt, because they build fixtures.

### Links and mounts are refused (WL-07)

*T28, T34, T35.*

- Studio follows a link to reach the root (WL-01) and **nowhere else**.
- **Windows:** the parent folder's listing marks every entry that has a reparse point, whatever its type. That covers symlinks, junctions, mounted volumes and unknown types. Any marked entry is refused. Asking about the entry itself isn't enough: a mounted volume then looks like an ordinary folder.
- **Linux:** symlinks are refused. A bind mount is found by comparing mount numbers in `/proc`. If `/proc` can't be read, the check can't be made, and what depends on it is refused. *Run on Ubuntu 24.04 on 2026-12-29, with a real bind mount.*
- A linked entry is reported on the Picker. It never stops other Projects from opening.
- If `recovery/` itself is linked or mounted, it counts as unreadable (WL-11).

### A removal acts on the object it checked, or doesn't run (WL-08)

*T21 rejected; T32; T34.*

**A path can change meaning between a check and an action. An open handle can't.** So Studio removes a file only through the handle it checked.

On Windows, one removal does this:

1. Open the workspace folder and hold it, so it can't be renamed or replaced.
2. Open the file **without following links** and **without letting anyone else write, rename or delete it**.
3. Through those handles, check that:
   - the folder is the claimed workspace;
   - the file has no link marker and isn't a folder;
   - the file is directly inside that folder;
   - its bytes have the expected SHA-256.
4. Remove the file **through the same handle**.

If any step fails, nothing is removed.

**Everywhere else, removal is disabled.** Linux can remove a name inside a held folder, but not "this object, only if it is still the one I checked". Node offers no such call either. Studio shows that deleting isn't available, and why. It never falls back to removing by path.

Before the first removal, Studio also checks the whole plan (T32). In this phase the plan is one file. If a Project owns anything else, **the deletion is refused**, because gate U2 is still open ([WS-06](./ADR-004-project-management-is-pre-shell.md)).

> **Amended 2026-12-28 (P6a).** Gate U2 is ruled ([WS-08](./ADR-004-project-management-is-pre-shell.md#amendment--ws-08-deleting-a-project-deletes-its-languages-after-they-are-named)). The plan is now the Project's Languages, the folders that hold them, and its `.sayva` file.
> - Everything in the plan is opened, checked and **held at the same time, before the first removal**. Then the Languages go, then their emptied folders, then the `.sayva` file.
> - A folder is removed only if it holds nothing that isn't in the plan.
> - **Anything else that belongs to the Project still refuses the whole deletion.** Studio doesn't know what it is.

> **Amended 2026-12-29.** Step 1 changed. The helper opens the workspace **once by its path**, and checks that what it opened is the claimed folder. Then it opens each folder and file by its own name *inside* the folder that is open already. No path is used again, so nothing that a path, a drive letter or a drive's name comes to mean can lead a removal elsewhere (WL-09).

> **Amended 2027-01-01: clearing a copy that was never published.** Its files may go only while there is no Project at the name the copy would have had.
>
> **What was wrong.** Studio looked for that Project before it opened the files. Another program could put one there in between, and its Languages were then removed. The closure review found this, and a test reproduced it.
>
> **What Studio does now:**
> 1. It creates an empty file at that name, before it opens anything else. Windows refuses this if a file, a folder or a link has the name. Then nothing is removed.
> 2. It shares that file with nobody until everything is removed. So no other program can write there, move a file there, or move the empty file away.
> 3. Windows removes the empty file when it is closed, also if Studio is stopped.
>
> **How it was tested.** Another program writes its file there, moves it there, or takes the name by force, before each step. Nothing of its Project was removed. In five races with a second process, each side was first at least 60 times in each race, and nothing was lost. A weaker version, which takes the name and lets go of it again, lost a file within a few tries.
>
> **What is left.** For a moment another program can see an empty file with a Project's name. After a power failure it might stay, and the Picker would then name it as a file that can't be read. **NOT RUN.**

### A write can't leave the workspace (WL-09)

*T21, for renames.*

- **Windows:** during a write, Studio holds a temporary pin file open inside the workspace. While it is open, Windows refuses to rename the folder or any folder above it. Studio then confirms that the path still leads to the claimed folder, and writes. The system removes the pin when it is closed, even after a crash.
- **Linux:** Studio opens the folder and writes through that open handle, by way of `/proc/self/fd`. The path to the folder no longer matters. Without `/proc`, writes are refused. *Since 2026-12-31 nothing is written on Linux (WL-26). Reading still goes through the open handle.*
- A write that fails **leaves its temporary file**. It isn't a Project, so nothing reads it. Removing it by path would break T21.

**Limit.** On Windows, a program that redefines the drive letter itself isn't stopped by the pin. Studio checks the folder's identity after pinning it, which narrows this but doesn't close it. Nothing is removed in a write, and new files carry new random names. Only replacing an existing file would be affected, and no command in this phase does that.

> **Amended 2026-12-28.** Saving a Language **does** replace an existing file, so this limit now applies to it. WL-17 says what is checked first, and what remains.

> **Amended 2026-12-29. The limit above is closed on Windows,** and the pin is gone (Final Owner Decision Review, section 5).
>
> **What was wrong.** An attack test showed that the limit was real: a letter that changed its meaning at the right moment sent every kind of write into another folder. The first correction used the drive's own name, `\\?\Volume{…}\`, instead of the letter. The Owner didn't accept what remained, and was right: any program in the same Windows session can redefine that name too, without special rights.
>
> **What Studio does now.** On Windows, one small program makes every change inside the workspace, for writes as well as for removals (the [helper](#the-windows-removal-helper--review)). *("Inside the workspace" was added on 2027-01-01. The workspace folder itself is made by Node, if it is missing. That replaces nothing, and the folder is claimed afterwards like any other, WL-01.)*
> 1. It opens the workspace folder by its path. **This is the only time that a path is used.**
> 2. It asks *the open folder* for its drive's serial number and its own file number. If they aren't the claimed ones, nothing happens. An open folder can't change into another one.
> 3. It opens or creates everything else by name *inside* a folder that is already open, never follows a link, and renames and removes through open handles.
>
> **How it was tested.** The test gives the drive letter, the drive's permanent name and the system's way around both another meaning. It does so before each step of each kind of change, and then without a pause while Studio works, more than 1,000 times in each case. Nothing outside the workspace was created, changed or removed. The same tests fail on four deliberately broken versions, one for each part of the protection. The other meaning is given inside the helper's own process, which Windows consults first. So the test doesn't touch the computer's own names.
>
> **What this doesn't cover.** A program with administrator rights, or one that changes the Studio process itself, can do anything. No program in Studio's place can prevent that.
>
> **What it costs.** If the helper can't run, for example because company policy blocks it, **Studio can't write at all on that computer**. Reading works. Everything that would write is disabled before it is used, with the reason beside it.

> **Amended again 2026-12-29** (Final Copy and Safety Follow-up, section 5). `New Project`, `New language` and `Duplicate` used to fail only after they were tried. **They are disabled now** where the helper can't start, at every width, and so are `Keep this copy` and `Dismiss`, which write a record.
> - The header is on the page before anyone knows whether the helper starts. Until then `New Project` is shown as busy and does nothing. Waiting with the whole page would leave it blank, and starting the helper has no time limit.
> - The server refuses as well, whatever the page shows.
>
> **Amended again 2026-12-29** (Owner Follow-up on the Four Remaining Questions, section 4). **`New Project` is disabled before it is used whenever the workspace can't safely take a new Project,** and the cause stands beside it.
>
> | Cause | Text beside the button |
> |---|---|
> | The Windows helper can't start | N6 |
> | Another Studio owns the workspace | W71 |
> | The folder is known to be synced | N3 |
> | A network folder, an unsupported filesystem, or Linux without `/proc` | W72 |
> | The folder was moved or replaced while Studio was using it | W73 |
> | The folder can't be read | The list's own text for that |
> | *Since 2026-12-31:* every system except Windows | "Creating a project is turned off because Studio can’t safely save a new project file on this computer." (WL-26) |
>
> - **A folder that doesn't exist yet is checked too.** Studio asks about the nearest folder that exists. Before this, a missing folder inside a synced one offered `New Project`, and only creating was refused.
> - **Linux without `/proc` is refused as a whole.** Studio can't hold a folder open there, so it can't write safely. Reading used to work there.
> - The page asks once, for the button and for the list. So `New Project` stays busy until the list is read, not only until the helper has started.
> - The same holds for `Keep this copy` and `Dismiss`. Other actions belong to a Project in the list, and there is no list then.
> - **What it can't know:** the page shows how things were when it was loaded. If another Studio takes the folder a second later, the button is still enabled, and the server refuses. A full drive is also only found out by trying.

### Reading and removing are separate contracts (WL-10)

*T23, T36, T37.* Storage contracts belong to ADR-003, so [SR-14](./ADR-003-storage-mechanism-and-project-persistence.md) records them.

### Recovery records (WL-11)

*T9l, T11, T9o, T40.*

Before Duplicate writes a copy, it writes a record in `recovery/` inside the workspace.

- **Name:** `duplicate-<operation>--<source>--<copy>.json`. The three IDs can be read even if the content is damaged.
- **Content:** a format version, the same three IDs, the copy's name, and the SHA-256 that the finished copy will have.
- **An outcome is another file** beside it: the same name ending in `.published.json`, `.not-published.json`, `.kept.json` or `.removed.json`. **A record is never changed, replaced or removed.** Evidence can't be lost by the code that reads it. *(Corrected 2026-12-31: this used to add that T21 never applies here. It applies to the name of every new record, as WL-26 says.)*

**Writing one:** write a temporary file, flush it, rename it, then flush the folder where the system supports it. The copy starts only after that.

> **Amended 2027-01-01: a record is written, or the operation doesn't start.**
>
> **What was wrong.** If anything had the record's name already, Studio left it alone and reported success. So a deletion could run without its record, and if it then stopped halfway, nothing would have said so. The closure review found this, and a test reproduced it with a folder at that name.
>
> **Now there are two rules:**
> - **A record** has to be new. If a file, a folder or a link has its name, writing it fails, and nothing is copied or deleted. What has the name stays as it is.
> - **A note beside it,** which is an outcome or a dismissal, says everything in its name. So a *file* that has the name already is enough, and repeating one is still harmless. A folder or a link isn't a note, and writing it fails.
>
> **What follows from it.** Where a note can't be written, the commands that settle earlier copies and deletions first (WL-12) fail until that folder or link is moved. The Picker names it.

**What is promised:** a record survives a Studio crash. Flushing reduces loss in a power failure. **It is not a guarantee**, and none is claimed.

| What is found in `recovery/` | What Studio does |
|---|---|
| A valid record | Settles it from the evidence (WL-12) |
| Damaged content, readable name | Asks before copying **that source** again |
| A name that can't be read, or any other file or folder | **Blocks Duplicate in the whole workspace.** The file is named on the Picker, and never touched. |
| The folder can't be read, or is a link | Blocks every command that needs to know about unfinished copies: Duplicate, Delete and edits. Pages, Open and Create keep working. |
| A record disappears while Studio runs | Studio remembers it, and still asks |
| A record was lost before Studio started | **Can't be detected.** This is accepted (T9o). |

> **Amended 2026-12-28.**
> - **A copy's record now lists its Languages** (format 2): each one's ID and SHA-256. Records of format 1 are still read, and mean a copy without Languages.
> - **Deletions have records too** (WL-21): `delete-<project>--<operation>.json`, with an outcome beside it in the same way.
> - **Languages aren't shown while the records can't be read.** What a deletion left behind would look like a complete list. The Project itself still opens.
> - **Finished Duplicate records are kept for good (T9).** They are what stops an operation ID from being used twice (WL-19). Nothing trims `recovery/`. How long deletion records stay isn't decided, so they are kept too. *(Decided on 2026-12-29: for good, WL-21.)*

### What is known about a copy (WL-12)

*T9j, and the Owner's corrections of 2026-12-27.*

| State | The evidence needed |
|---|---|
| **Confirmed Published** | The file at the destination has exactly the recorded SHA-256, or an earlier check already confirmed it |
| **Confirmed Not Published** | Positive evidence that the last step never happened, below |
| **Published Then Deleted** | It was confirmed, and the file is no longer there |
| **Integrity Finding** | A file is there, and it isn't what the record describes |
| **Unresolved** | Anything else, **including a missing file** |

> **Amended 2026-12-28.** "The file at the destination" now means the Project's file **and every Language in the record**, each with its recorded SHA-256.

> **A missing file never proves that nothing was published.** Someone may have deleted the copy.

**Positive evidence that it wasn't published.** The only step that publishes a copy is one rename of one file, whose name carries the operation's random ID. So a copy was not published if:

- the running operation knows it never issued that rename; or
- the file is still at its name from before the rename, and nothing is at the destination; or
- the record itself was never completed, because no copy file is written before the record is in place.

**When it is checked:** in the same turn after any error, and at the start of every Duplicate, Delete and edit. *Where nothing can be stored safely, those commands end before this, because it writes (WL-26).* Pages only read, so they show the state and record nothing ([AD-07](../architecture/architecture-blueprint.md)).

### Copy Events (WL-13)

*T9h, T9j.*

- A Copy Event is added when a copy is **first confirmed to be published**, in this run of Studio.
- It is keyed by the operation ID, so checking again never adds a second one.
- Deleting the copy never removes it.
- An unresolved operation is **not** an event. It is counted separately, and becomes an event only if it is confirmed.
- Events live in memory. A restart starts a new run, and makes older tokens invalid instead of guessing.

### The freshness token (WL-14)

*T9n: unsigned tokens are rejected.*

- The list carries a token meaning "this page has seen every Copy Event up to number N, in this run".
- It is **signed** with a random key that exists only in this run's memory. A changed number, a token from another run and an invented one all fail the check.
- It is small and stores nothing on the server. It isn't a login, and grants nothing.
- The Duplicate drawer keeps the token from when it opened, so a list that refreshes behind it can't hide a question.

### The one-time confirmation (WL-15)

*T9k.*

Studio asks before copying when, for that source, an operation is unresolved or a copy was made that the page hasn't seen.

1. The server mints a new operation ID and stores what it asked: the source, the name, the exact unresolved operations and the exact unseen copies.
2. The browser gets the question and the operation ID. It sends back **only the operation ID**.
3. In one turn, the server takes the entry out, checks everything again, and copies only if the question is still the same. If anything in it changed, it asks again with a new operation.

- **Used once.** The entry is taken out before anything else happens.
- **Repeating the answer** returns the first result. It never copies again.
- **Bound to this run.** A restart drops every waiting question.
- **It settles nothing.** The older operation stays as uncertain as it was, and the question says that a copy may exist.
- If there is nothing to ask, the first request makes the copy. A lost reply is still safe: the page's token is then older than the new event, so a second try is asked about.

### Unsettled copies (WL-16)

*T9m, T9p.*

- **Edits:** a copy that is Unresolved or an Integrity Finding can't be edited, and can't be copied. Otherwise a normal edit would later look like damage. Renaming is the only edit so far. Its use case has the lock, and no screen offers it yet.
- **Keep:** an Integrity Finding may be kept if the file opens as a valid Project with the recorded ID. It then counts as published.
- **Delete** follows its own rules. The author may delete such a copy like any Project. The outcome is recorded as *removed*, which says that a file was there and the author deleted it. It doesn't claim that the copy was exact, and adds no event.

### Language storage (WL-17)

*T1, T4, N4, P11. Approved 2026-12-28. Until then this section was a proposal.*

- **Place:** `<workspace>/<ProjectId>/languages/<LanguageId>.json`, one UTF-8 JSON file for each Language, with its own format version.
- **The Code is never part of a name.** It can change, and a Language's identity can't.
- **Unchanged:** the `.sayva` file. ADR-003 SR-03 fixes its fields, and a list of Languages isn't one of them.
- **A Project without the folder has no Languages.** That is valid. Reading creates nothing, and opening a Project never creates a Language.
- **Folder, name and content must agree** on which Language it is and whose. Otherwise a copied file would answer to the wrong ID.

**One unreadable Language fails the list (T4).** Every `.json` file in the folder counts. If one can't be read, or isn't a valid Language, the query for **that Project** fails and names the file. Studio never shows a partial list as if it were complete. Other Projects aren't affected. The way out is a Retry, once the file was repaired or moved.

**Creating twice (N4).** The browser gives each attempt an operation ID, and the Language keeps it. The same ID finds the same Language, after a restart too, whatever was typed since.

**A missing Language (P11)** is an ordinary answer: the Project is here, and that Language isn't. It is said where the author is, and nothing redirects.

**Writing**

A **new** Language is written and flushed under a temporary name **beside the Projects**, and then renamed. A leftover in the Project's own folder would block deleting that Project.

A **stored** Language is replaced like this, *since 2026-12-29*. Save, Activate, Archive and Restore all do it, through the helper (WL-09):

1. The stored file is opened **without sharing it**. Until the end, Windows lets no other program write, replace, move or delete it. If another program could still write to it, through an open file or through its memory, Windows refuses, and the save fails after half a second.
2. A file that has a second name on the drive (a hard link) is refused.
3. Through the open file, Studio compares the contents with what this command read. If another program changed it, nothing is written, and the save fails.
4. The complete new contents are written and flushed to a spare file beside the Projects. Windows removes it when it is closed.
5. The new contents are written **into the stored file**, through the same open file, and flushed. The order of the steps leaves a whole file, old or new, wherever Studio might stop.

**Why it changed.** Until 2026-12-29 Studio compared, and then renamed a new file over the old one. A change that another program made between the two was overwritten, and the save reported success.

> **Accepted by the Owner on 2026-12-29** (Final Owner Decision Review, section 4) as an improvement that the tests support, **and not as proof of absolute protection.**

**What was investigated**

| Question | Finding on Windows 11 with NTFS | Status |
|---|---|---|
| Can a program that has the file **in its memory** cause a lost update? | Not in the tests. While the memory can be written, Windows refuses Studio's exclusive opening, so nothing is saved, and removing is refused as *in use*. Nobody can start such a mapping during a save. With read-only memory the save works, but the file can't get shorter then, so blanks can stay at its end. They mean nothing in JSON. | TESTED |
| Can a save write **outside the workspace** through a hard link? | Not in the tests. A file that already has a second name is refused. If another program's file is put in its place, that one is never written to. | TESTED |
| Can a **second name that is made during a save** cause a lost update or a write elsewhere? | Neither. The second name shows the same Language, saved. The next save is refused because of the second name. Deleting the Project removes only the name in the workspace. | TESTED |
| Is a change ever lost when another program **keeps writing**? | No, in three attacks: through memory, through a second name, and by opening and replacing. Each time Studio saved while the other program changed the file at every moment of a save. On a deliberately broken version, the same attacks find between 7 and 18 lost changes in each run. | TESTED |
| What if **Studio is stopped**, the drive is full, or a write stops halfway? | The old or the new Language is whole, at every step. After a write that stopped halfway, Studio puts the old text back. If the drive refuses that as well, the file can't be read. | TESTED, apart from the last sentence |
| What does a **power failure** do? | **Not known.** Writing into a file can be cut off, and then the Language can't be read. Studio would say so (T4), and the complete new contents would be beside the Projects, where the Picker names them (WL-22). | **NOT RUN** |

**These risks aren't closed.** The findings are for one Windows version and one kind of drive. Another kind of drive may treat shared files and memory differently. *Since the follow-up of 2026-12-29 Studio refuses every other kind* (WL-03).

**A stored Language can't be changed on Linux.** Linux has no way to keep other programs out of a file, so Studio refuses, before anything is written. The controls are visibly disabled and say why.

> **Corrected 2026-12-29** (Final Copy and Safety Follow-up, section 3). **No Language is stored on Linux at all, a new one neither.** This section used to say that creating one still works there, because it replaces nothing. The Owner had approved the restriction for *every* change to a Language's data, and creating is one. That a new file replaces nothing doesn't show that storing it is safe.
> - **`New language` is disabled** there at every width, with a reason beside it.
> - **A Project that has Languages can't be duplicated there,** because a copy stores them again. Its `Duplicate` is disabled, with a reason. A Project without Languages could still be duplicated, *until 2026-12-31 (WL-26).*
> - **There is one rule, in one place:** every Language that is written passes it, whether it is new, copied or changed. `LanguageRepository.availability()` lets the page say so beforehand.
> - **Reading works.** Languages that were made on Windows can be read on Linux.
> - It stays like this until creating was checked against the approved requirements, and the Owner approves it.
>
> **Measured on 2026-12-29: a new file isn't safe on Linux either.** Studio checks that the name is free, and then renames its finished file to it. Another program can take the name between the two steps, and the rename then replaces its file. A test let another program do exactly that, again and again:
>
> | System | Attempts | The other file was there first | Studio refused | The other file was lost |
> |---|---|---|---|---|
> | Ubuntu 24.04, ext4 | 1,013 | 534 | 444 | **90** |
> | Windows 11, NTFS | 1,767 | 908 | 908 | **0** |
>
> - On Windows the helper renames in one step that fails if the name is taken. *This was true of a Language, a copy and a record. A new Project was still renamed over whatever had its name. That was measured and corrected on 2026-12-31 (WL-26).*
> - The names are new random IDs, so a program has to know the name to hit it. The test did.
> - `New Project`, and `Duplicate` without Languages, wrote in the same way on Linux. **Decided on 2026-12-31: both are disabled there, and so is everything else that writes (WL-26).**

### A copy includes the Languages (WL-18)

*P8a, P8b.*

- Every Language is copied with its Code, names, locales, tags, notes and **lifecycle state**. An archived Language stays archived.
- **New in the copy:** the Language's ID, its Project, and its times. It keeps no operation ID, because no creation made it.
- **Order:** the prepared Project file, then every Language, then the one rename that publishes the copy. So a published copy always has all its Languages, and WL-12's evidence still works.
- A copy that wasn't published is cleared, with its Languages, under WL-08's rules.
- Anything in the source that Studio doesn't recognise blocks the copy. It would be left out without a word.
- Copy Events (WL-13) don't change.

### One attempt, one copy (WL-19)

*N1, T9.*

- **The browser numbers each attempt.** The operation ID comes with the request, and it names the record.
- **The same ID returns the copy that was made,** even if the name in the form was changed since.
- **After a restart** the kept records answer instead of memory (T9).

| What the records say about that ID | Answer |
|---|---|
| Nothing | It never began, so the copy is made |
| Published or kept, and the copy is there | That copy |
| Published, kept or removed, and no copy is there now | Refused: **it can't be confirmed whether this attempt made a copy.** Only the copy itself would show it. |
| Not published, and there is no copy | Refused, and WL-25 decides what is said. `Retry` starts a new attempt. |
| Not published, and a copy *is* there | Refused: it can't be confirmed |
| Unsettled, or records that contradict each other | "Can't confirm the copy" |
| It belongs to another Project | Refused: it can't be confirmed |
| The records can't be read | Refused |

*These answers were separated on 2026-12-29. Before, one sentence said "already completed" for all of them, also where nothing had been copied. Where trying again can't help, the drawer offers `Refresh the list` in place of `Retry`.*

- **When the browser makes a new ID:** in a newly opened drawer, and after every answer. It keeps the old one only while an answer is missing. A deliberate second copy is therefore always a new attempt.

### A source that changes is asked about (WL-20)

*N3.*

1. The source's SHA-256 values are read **before** its content.
2. They are read again just before the step that publishes the copy.
3. If anything differs, that step isn't taken. The operation is recorded as *not published*, its files are cleared, and the author is asked, as in WL-15.

- The question says that there is no copy, or that files may be left (WL-25). Answering it copies the Project **as it was when the question was asked**. If it changed again, Studio asks again.
- **What this gives:** everything in a copy existed together in the source at one moment.

### Deleting a Project with Languages (WL-21)

*P6a, T5, T6, within T21.*

| Step | What happens |
|---|---|
| **1. Look** | Everything the Project owns is read. A file that can't be read, isn't recognised, or is a link refuses the deletion. |
| **2. Confirm** | The author confirms the exact list. The server sealed a description of it, by content. If anything differs when Delete is pressed, nothing is deleted and the list is shown again. |
| **3. Record** | `recovery/` gets the Project's name and SHA-256, and each Language's ID, name and SHA-256. It is flushed first. *Since 2026-12-29 this is done for every Project,* also for one without Languages. *Since 2027-01-01 nothing is deleted if the record's name is taken* (WL-11): the dialog names the record, and pressing `Delete Project` again starts a new operation. |
| **4. Remove** | WL-08: hold everything, then the Languages, then the `.sayva` file |
| **5. Conclude** | An outcome is added beside the record |

**After an interruption,** the files say what happened:

| What is there | Means | Studio does |
|---|---|---|
| Everything in the record | Nothing was removed | Records *withdrawn*. The Project is normal. |
| Nothing in the record | It finished | Records *finished* |
| Anything else, or a damaged record | **Partly deleted** | Shows it on the Picker, and waits |

- **A partly deleted Project** can't be opened, copied, edited or deleted again. Studio says why. Other Projects aren't affected.
- **Nothing resumes by itself (T6).** The person sees what is gone and what is left, and confirms exactly that.
- **Resuming removes only what the record names,** and only while it still has the recorded content. A file that changed or appeared since is kept, and then nothing is removed.
- A damaged record can't be resumed, because it doesn't say what was agreed.
- **The review compares the content first.** If a file isn't what was agreed any more, or one appeared, it names that file and nothing can be confirmed.
- **Keeping what is left instead of finishing is deferred,** and isn't part of Phase 3 (C4).

- *Since 2026-12-31:* where Studio can't remove files safely, finishing is refused before the records are settled, because settling adds an outcome (WL-26).

**Who may confirm (T6).** Studio has no accounts. "The local operation owner" is the person at the Studio that owns the workspace (WL-02), and they say so by confirming.

**The interface** is on the Picker, as the [approved design](../planning/phase-3-picker-recovery-design-proposal.md) (P9c) draws it.

> **Amended 2026-12-29: deletion records are kept for good** (Final Owner Decision Review, section 7).
> - **The permanent minimal record is the outcome file.** Its name and content hold the operation's ID, the Project's ID, and how it ended: *finished* or *withdrawn*.
> - **The full record** (the names and the SHA-256 of everything) is needed while the operation is unfinished. Afterwards it isn't read for any decision. Studio still leaves it there: removing it would be an automatic deletion, and none was approved.
> - **A finished operation can't start a second one.** Before anything is removed, Studio looks for an outcome of that operation. If there is one, or if that can't be read, nothing is removed. This holds after a restart, and if the same file was put back in the meantime.

### Files that nothing explains (WL-22)

*T12.*

The Picker lists what Studio finds in the workspace and doesn't recognise: a stray file, an old temporary file, a folder with a Project's name and no Project, or an unknown file inside a Project's folder.

- **Studio never deletes them,** and offers no button for it.
- At most 20 are named, and the rest are counted.
- What belongs to an unfinished copy or deletion is shown as part of that, and isn't repeated here.
- **A Project file that can't be read has a notice of its own (T29),** *since 2026-12-29*. It names the file and carries a trace ID, and the other Projects stay in the list. Studio doesn't repair or remove it. The name is the one inside the workspace, not the full path ([SR-10](./ADR-003-storage-mechanism-and-project-persistence.md)).
- **The search doesn't depend on the list of Projects,** or on what is inside a Language file. *Corrected 2026-12-29:* one Language file that another program held used to hide all of these notices, without a word. A Project's folder that can't be looked into is now named itself, and the others are still searched.
- Left out: `recovery/` and `Assets/`, which have their own rules, and the files that Windows and macOS put into folders.
- Inside a Project's folder, such a file also stops that Project from being deleted or copied.

### Saving an edit (WL-23)

*P17a, P17b, P18.*

- **Nothing is saved until the author presses Save.**
- **A save sends only the fields that were changed,** each with the value the author started from.
- **A conflict** is a field whose stored value is neither what the author started from nor what they want. Then **nothing is written**. The answer holds both values for every such field, and the author chooses each one. There is no default.
- A field that only someone else changed keeps its stored value.
- Each translation is a field of its own. The list of locales is one field, and its order isn't a difference.
- An archived Language refuses every edit (P15).
- **Leaving with unsaved changes warns first.** Closing the tab, reloading, or going to another site asks in the browser's own words. Links inside Studio ask with Studio's own dialog.
- **Back and Forward inside Studio can't be stopped,** because Next.js gives no way to. So the draft is kept instead (V1, B5): in the tab's `sessionStorage`, and in memory if the browser refuses that. It holds the author's values **and the values they started from**, so a later save still finds every conflict.
- **A draft isn't stored content.** It is never written to the workspace, no other tab sees it, and it ends with Save, Discard, leaving without saving, or the tab.
- **Below 900px nothing new can be edited (V2).** What was changed already can still be saved or discarded, and a conflict can still be answered, because that finishes a save.

### Dismissing a notice (WL-24)

*C3, V3. Approved 2026-12-28.*

An author may dismiss the notice of a copy that can't be confirmed. **This hides a notice. It decides nothing about the copy.**

- **It is written down as its own file:** the record's name, ending in `.dismissed.json`. Like every other entry in `recovery/`, it is only ever added.
- **It isn't an outcome (WL-11).** No rule reads it to find out what is known about a copy. The operation stays Unresolved, isn't a Copy Event, and its record is kept for good.
- **Studio still asks** before that Project is copied again (WL-15).
- **The notice stays findable.** The Picker lists it under "Dismissed notices", also after a restart.
- **Only an operation that is Unresolved at that moment can be dismissed.** The records are checked again first, as for every command.
- **Later evidence wins.** If the copy turns out to be as recorded, it is confirmed. If a changed file appears, that is an Integrity Finding with a notice of its own.
- **If only this file is left,** because the record was lost, the operation still counts as begun and Unresolved. A dismissal must never make a copy look as if it hadn't been started.
- **Dismissing needs a safe place to write.** On Linux it is disabled since 2026-12-31 (WL-26). What was dismissed earlier stays listed there.

**Alternatives rejected:** a fifth outcome, `dismissed`, because every rule treats an operation with an outcome as settled. Remembering it in the browser, because the notice would come back in another one, and nothing would say that the author had seen it.

### What an unfinished copy left behind (WL-25)

*Approved 2026-12-30. The texts, and the check after every failure, 2026-12-31.*

A copy that was never published can still leave files. Another program can hold a file. And clearing doesn't cover a Language that was never finished. So before Studio says that there is no copy, **it looks at the drive again,** after the last clearing.

- **What it looks for:** the copy's `.sayva` file, its prepared file, its folder with the Languages, a Language file that was never finished, and a recovery record that was never finished.
- **How:** by name. Each of these carries the copy's ID or the operation's. Nothing is opened, so a file that can't be read is found as well.
- **Finished recovery records don't count.** They are kept on purpose (T9).
- **When:** at once, after every attempt that published nothing: when the source changed (WL-20), after a write error, and when the same request is repeated after a restart (WL-19). The open drawer shows the result.

| What Studio sees | What it says |
|---|---|
| Nothing of the copy | "No project copy was created." |
| Something of it | "The copy wasn’t finished. Some of its files remain in the Projects folder." |
| It can't look | "The copy wasn’t finished. Some of its files may remain in the Projects folder." |

Beside an error, `Retry` is offered. Beside a question about copies that may exist, only what is left is said. "No project copy was created" would read there as if there were none.

- **Nothing more is deleted than before.** What is left stays. The Picker lists it as files that Studio doesn't recognise (WL-22), apart from an unfinished recovery record, which it doesn't mention.
- **Earlier attempts count too.** If one of them left files, a later answer about the same Project still says so, although its own attempt left none. This is kept in memory. After a restart each request answers for itself.
- **`Retry` is a new attempt** with new file names. It doesn't touch what an earlier one left.
- **It is a look at one moment.** What another program does afterwards isn't covered.
- **After a write error** the drawer also names the file that couldn't be written.
- **If it isn't known whether a copy was published,** none of these texts is shown. What is there may be the copy itself.

**Alternatives rejected:** relying on the result of clearing, because it doesn't know about a Language that was never finished. Clearing that file as well, because it would be a new automatic deletion, and none was approved.

### A new file never takes another one's place (WL-26)

*T21, for the name of a new file. Approved 2026-12-31.*

**What was wrong.** Studio finishes a file under a temporary name, and then renames it. If the rename may replace, another program's file that got the name in the last moment is lost. A test let another program do exactly that:

| Before 2026-12-31 | The other file was there first | It was lost |
|---|---|---|
| `New Project`, Windows 11, NTFS | 370 | **310** |
| `Duplicate`, Windows 11, NTFS | 397 | 0 |
| `New Project`, Ubuntu 24.04, ext4 | 300 | **300** |
| `Duplicate` without Languages, Ubuntu 24.04, ext4 | 363 | **19** |

The names are new random IDs, so a program has to know the name to hit it. **The Owner didn't accept that as a protection.**

**On Windows, a new file gets its name in one step, which Windows itself refuses if the name is taken.**

- The helper (WL-09) renames the open file with `NtSetInformationFile`, and never allows it to replace. So nothing depends on a look at the name before. *(Corrected 2027-01-01: this said that Studio doesn't look first. That is so for a Project and a Language. Before it writes a copy or a recovery record, it also looks, to fail early.)*
- Whatever has the name stays as it is: a file, a folder or a link. It isn't opened, and saving fails.
- **This covers everything that Studio creates:** a Project, a copy, a Language and a recovery record. The helper has no command for a rename that replaces.
- **What is left:** Studio's own finished file stays under its temporary name (ADR-003 SR-12). For a new Project, the Picker names both files (WL-22). Studio deletes neither. `Retry` creates the Project under a new ID.
- **A stored Project** is changed in the way of WL-17, and only while it is still what was read. No screen changes a Project yet.

**Everywhere else, Studio stores nothing.** On Linux a rename replaces, and Node can't ask for one that doesn't. So every action that would create or change a file is disabled before it is used, at every width, with its reason beside it:

| Action | Reason |
|---|---|
| `New Project` | "Creating a project is turned off because Studio can’t safely save a new project file on this computer." |
| `Duplicate`, without Languages | "Duplicating a project is turned off because Studio can’t safely save the copied project file on this computer." |
| `Duplicate`, with Languages | P2, unchanged |
| `New language` | P3, unchanged |
| `Save changes`, `Activate`, `Archive`, `Restore` | N4, unchanged |
| `Keep this copy` | "Keeping a copy is turned off because Studio can’t safely save your choice on this computer." |
| `Dismiss` | "Dismissing a notice is turned off because Studio can’t safely save your choice on this computer." |
| `Delete`, `Review and finish…` | As before (WL-08) |

- **The server refuses as well,** whatever the page shows. It does so before it settles earlier copies and deletions, because settling adds an outcome.
- **There is one rule, in one place:** every file that Studio writes in a workspace passes `withContainedFolder`, which works on Windows only. The earlier code for writing on Linux was removed.
- **Everything can still be read** on Linux: Projects, Languages, notices, dismissed notices, and the review of an unfinished deletion.
- **Records that are there stay as they are.** None is changed, added or removed.

**How it was tested**

- **On Windows, against another program at every step.** It puts its file at the name before each step of storing a new Project, a copy and a Language, also immediately before the rename. It writes the file there, or moves it there. Each time its file stayed the same, byte for byte, and saving failed. *Since 2027-01-01 the same is done to the record of a copy and of a deletion (WL-11).*
- **The test finds weaker versions.** The same attack runs on two of them, one whose rename replaces, and one that looks first and then replaces. It finds both.
- **On Windows, in a race with a second process,** repeated on 2026-12-31:

| After the change | Attempts | The other file was there first | It was lost |
|---|---|---|---|
| `New Project`, drive C, NTFS | 1,254 | 677 | **0** |
| `New Project`, drive D, NTFS | 836 | 469 | **0** |
| `Duplicate`, drive C, NTFS | 461 | 279 | **0** |

- **On Linux,** an automated test calls every command as the server does, for a workspace with one of every open record. Each is refused, and all files stay the same, byte for byte. It passed on ext4, ext3 and ext2. The same was seen in a production build on ext4.

**Limits**

- **On Windows this was tested on NTFS only.** Studio refuses every other filesystem there (WL-03). Windows 10: **NOT RUN.**
- What a power failure does at the moment of the rename: **NOT RUN.**

**Alternatives rejected**

- **Looking whether the name is free, and then renaming.** Another program can take the name between the two.
- **Relying on random names.** The Owner rejected it, above.
- **On Linux, giving the finished file its name with a hard link.** It does refuse a name that is taken. But then the file keeps its temporary name as a second one, and taking that away is a removal by path, which SR-13 forbids. This was only tried by hand. It wasn't built.

## The Windows removal helper — review

Node can't do WL-08. The commission allows native code only after a review, so here it is.

*Updated 2026-12-29. Since then the helper makes every change on Windows, and keeps running while Studio does.*

| Question | Finding |
|---|---|
| What is it? | About 530 lines of C# with their comments. Windows PowerShell 5.1, which ships with Windows, compiles and runs them. |
| New package or build step? | **None.** No npm dependency, no compiler, no binary in the repository. |
| Which platforms? | Built for Windows 10 and 11, **tested on Windows 11 only**. Elsewhere it isn't used. There nothing is removed or changed. *Since 2026-12-31 nothing new is stored there either (WL-26).* |
| Which calls does it use? | Documented functions of `kernel32` for reading, writing, flushing, listing and removing, and for the name of the filesystem. `CfGetSyncRootInfoByHandle`, to ask about sync. Three functions of `ntdll`: `NtCreateFile`, `NtSetInformationFile` and `NtQueryVolumeInformationFile`. **They are needed because only they open and rename inside a folder that is already open.** Microsoft documents them, and reserves the right to change them for ordinary programs. |
| How does it get its input? | As lines on standard input, including the C# itself. Every name and content is encoded. The command line is fixed text, and nothing that varies is placed on it. |
| What does it cost? | 0.8 seconds once, when Studio first needs it. After that, measured on the development computer: about 20 ms for a save, 50 ms for deleting a Project, 5 ms to ask about sync. It uses the memory of one PowerShell process while Studio runs. |
| How can it fail? | PowerShell is missing, or company policy blocks compiled code. Studio then writes nothing. Every control that would write is disabled, and says why. If it stops while Studio runs, the change in progress fails, and the next one starts it again. |
| Maintenance | One file. The functions have been stable since Windows Vista. The risk is Windows dropping PowerShell 5.1, which the once-per-run test would show. |
| Why not a native npm module? | It adds a compiler or prebuilt binaries for every Node and Windows version, to do the same few calls |

## Alternatives considered

- **A lock file or a process ID file — rejected.** A crash leaves it behind, and process IDs are reused.
- **Queueing only writes — rejected.** A read in the middle of a command can mix old and new content.
- **Removing by path after a last check — rejected.** This is T21.
- **Opening the file twice in Node, once to check and once to delete — rejected.** The first handle blocks the second, and a "delete on close" can't be withdrawn when the check fails.
- **A database for recovery — rejected.** Far beyond one small record per copy.
- **A list of issued tokens on the server — rejected.** A signature gives the same result and stores nothing.
- **A Unit of Work — rejected**, as in AD-04.

*Added 2026-12-29, for replacing a stored Language (WL-17):*

- **Comparing once more, right before the rename — rejected.** It makes the instant shorter, and doesn't close it.
- **The Windows helper — rejected at first, then chosen.** It added about a second to every save. Now it keeps running, and adds milliseconds. Node can open a file without sharing it, but only by its path (WL-09).
- **The drive's own name in place of its letter — used for one day, then replaced.** That name can be redefined as well.

*Added 2026-12-28:*

- **Languages inside the `.sayva` file — rejected.** Every edit of one Language would rewrite the whole Project, and SR-03 fixes that file's fields.
- **Files named after the Code — rejected (T1).** Changing a Code would move a file.
- **A list without its unreadable Language — rejected (T4).** An author could take it for complete, and reuse a Code that is taken.
- **The later save wins — rejected (P18).** It loses the other tab's work without a word.
- **Finishing an interrupted deletion at startup — rejected (T6).** Nobody would have confirmed what is left.
- **Moving a Project's folder away first, then deleting it — rejected.** The folder and the `.sayva` file can't be moved in one step, and the move itself would need T21's protection.

## Consequences

**Gained**

- "Single process" is now true by construction.
- A lost reply, a second tab or a crash can't silently make a second copy.
- Studio never removes a file that it hasn't verified through the same handle.

**Cost**

- Deleting isn't available on Linux. *Since 2026-12-31 nothing that writes is (WL-26).*
- Pages wait while a command runs.
- `recovery/` grows by two small files for each copy and each deletion, and nothing trims it.
- A failed write leaves a temporary file behind.
- An existing folder named `recovery/` that holds other files blocks Duplicate until they are moved.
- *Since 2026-12-28:* an unknown file in a Project's folder blocks deleting and copying that Project until it is moved.
- *Since 2026-12-28:* a Project left half deleted can't be used until its deletion is finished.
- *Since 2026-12-29:* no Language can be created or changed on Linux, and a power failure during a save can leave one unreadable (WL-17).
- *Since 2026-12-29:* a Project that has Languages can't be duplicated on Linux (WL-17).
- *Since 2026-12-31:* on Linux Studio can only read. No Project can be created or duplicated there, no copy can be kept, and no notice can be dismissed (WL-26).
- *Since 2026-12-29:* where Windows doesn't let the helper run, Studio can only read (WL-09).
- *Since 2027-01-01:* clearing an unpublished copy puts an empty file at a Project's name for a moment (WL-08).
- *Since 2027-01-01:* a folder or a link at the name of a recovery note stops the commands that need the note, until it is moved (WL-11).
- *Since 2026-12-29:* a drive with another filesystem than NTFS or ext is refused, even if it would have worked (WL-03).
- *Since 2026-12-29:* a mark that Google Drive left behind refuses a folder that isn't synced any more, until somebody removes it (WL-03).

## Explicitly not decided here

- Everything in the register's [open list](../planning/phase-3-owner-decision-register.md#not-approved-and-still-open). *(What a Language Code is was decided on 2026-12-28. Deleting one Language is deferred, P19a.)*
- Whether an author may give up an unfinished deletion and keep what is left.
- A safe way to delete, and to change a stored Language, on Linux. None is known, so both stay disabled (WL-08, WL-17).
- A safe way to store a new file on Linux: a Project, a copy, a Language or a record. None has been established, so all of it stays disabled (WL-17, WL-26).
- How folders that Google Drive for desktop keeps in sync should be handled. They can't be recognised reliably (WL-03).
- What a power failure does to a save. It hasn't been tested (WL-17). *Since 2027-01-01 also:* whether the empty file of a clearing stays (WL-08).
- macOS, network drives, and several machines sharing one folder.

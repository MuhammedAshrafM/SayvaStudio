# Sayva Studio UI prototype: design handoff

**Status: waiting for Owner review.** Nothing here is approved unless a line says so.

This folder shows every version 1 screen with sample data. It has no business logic: it doesn't read or write files, call a server or store anything. A refresh starts again from the same sample data.

## Open it

Run `pnpm --filter @sayva/studio dev`, then open <http://localhost:3000/ui-preview>.

- The dark bar at the top belongs to the prototype, not the product. It switches screens and states.
- **Design notes** in that bar gives each screen's source and what still needs a decision.
- Every state has its own address, such as `/ui-preview/vocabulary?state=empty`. Add `bar=off` to hide the bar.
- An action that isn't built says so in a dark notice. Finished and failed results, such as a built pack, are sample states chosen in the bar.

## How the product fits together

A **project** holds **languages** and one shared **asset library**. A language holds its own **vocabulary** and **courses**. A course holds **categories**, a category holds **lessons**, and a lesson is an ordered list of four kinds of block. An exercise block holds a **quiz**. **Validation** checks one language, and the **pack builder** turns its published content into the file Sayva Mobile reads. **Import and export** move a whole project between Studios.

All of this comes from the Domain Model. The navigation follows it:

| Rail item | Scope    | Leads to                                     |
| --------- | -------- | -------------------------------------------- |
| Languages | Project  | The languages in this project                |
| Content   | Language | Overview, courses, vocabulary, settings      |
| Assets    | Project  | The shared library                           |
| Validate  | Language | Errors, warnings and the way to each of them |
| Packs     | Language | The next version and earlier ones            |
| Export    | Project  | Export the whole project                     |

Content, Validate and Packs appear once the project has a language.

The approved drawing has seven rail items. Data, Models, Health and Admin have nothing behind them in version 1, so they are left out. The ideas behind them are on a separate page, `/ui-preview/exploratory`, that no product screen links to.

## Where the details pane docks: 1280px or 1560px

The handoff says three different things:

- The Vocabulary and Sign Editor pages dock the pane from 1280px (§13.1, §13.2).
- The Vocabulary page also gives the three-pane shell a minimum of 1560px.
- The breakpoint table opens the pane on demand from 1280px to 1727px, and shows every pane from 1728px.

The prototype bar compares the first two, and `panes=1560` in the address does the same.

| Window | Rule   | Room for content | Vocabulary shows                          |
| ------ | ------ | ---------------- | ----------------------------------------- |
| 1280px | 1280px | 712px            | 4 columns. Asset and Updated are dropped  |
| 1280px | 1560px | 1004px           | All 6 columns. Details open from a button |
| 1440px | 1280px | 872px            | 4 columns                                 |
| 1440px | 1560px | 1164px           | All 6 columns                             |
| 1560px | Either | 992px            | All 6 columns with the pane docked        |

**Recommendation: 1560px.** The list is what authors scan, and at 1280px and 1440px the docked pane costs it two columns. 1560px isn't one of the four approved ranges, so if you want no extra threshold, 1728px is the choice that matches the breakpoint table. The prototype starts on 1280px because the two drawn pages say so.

## Proposed, not approved

- **Page frame.** Projects, Workspace Entry and Import use a centred column on the canvas colour. Their margins and widths were never drawn.
- **Drawer and dialog widths.** 448px, or 576px where a form has two locales side by side. The approved edge-to-edge Delete dialog is for 480×800 only, and the prototype doesn't extend it to wider windows.
- **A dimmed background behind dialogs.** The dialog component has none.
- **Below 900px, fields show their value as text.** One line at the top of the page says why editing is off, instead of repeating it under every field.
- **Tables drop columns by the room they have,** because the docked panes change it. The four approved window ranges are unchanged.
- **Save buttons on editors.** What ships today saves each action at once. How longer editors save is undecided (PD-06).
- **Up and down buttons for ordering,** so it works from a keyboard. Dragging could be added.
- **“All projects” and “Import a project” in the project menu.** The way back to Projects is undecided (PD-07). Workspace Entry still offers no way out, as ruled.

### Type, icons and pictures

- Libre Franklin is the approved typeface. The font file here was extracted from the approved Screens3 file and is loaded only on this page. The product doesn't load it yet, so its real screens still use the browser's default font.
- No monospace typeface is chosen (D13, OQ-10). The prototype uses IBM Plex Mono if it is installed, and otherwise the system's own.
- The icons were drawn for this prototype. The product's icon set is undecided (D6).
- The pictures are placeholders. The sign names and descriptions are sample text, and no linguist has reviewed them.

## Where sources disagree

| Topic           | Approved drawings and handoff                           | Domain Model and roadmap            | Prototype                      |
| --------------- | ------------------------------------------------------- | ----------------------------------- | ------------------------------ |
| Review          | Review, approval, reviewers                             | One author, no accounts (DL-08)     | Left out (PD-01)               |
| Sign fields     | Gloss, handshape, movement, location, variants, history | Label, name, description, one asset | The four domain fields (PD-04) |
| Media           | Video clips with tracks                                 | Images and audio                    | Images and audio (PD-04)       |
| Category        | A tag that groups signs                                 | A group of lessons in a course      | Lessons only (PD-05)           |
| IDs             | Readable, such as `SIGN-04812`                          | UUIDs                               | Not shown                      |
| Deleting in use | Soft delete                                             | Blocked while referenced            | Blocked, with the list of uses |
| Validation      | 15 rules, four severities                               | Nine checks, errors and warnings    | The nine checks (PD-09)        |
| Release         | Staged release composer                                 | Build one pack for one language     | Pack builder only              |

## Component gaps

Phase 1 is frozen and nothing in it was changed. The prototype fills these gaps with its own markup in `ui/`. Adding any of them to the design system would reopen Phase 1, so each needs your approval.

| Gap                                                                               | Smallest fix                                    |
| --------------------------------------------------------------------------------- | ----------------------------------------------- |
| No checkbox, radio, segmented control, table, breadcrumbs, progress or banner     | Add each when the first real screen needs it    |
| No page shell                                                                     | Build it in the app, not in the design system   |
| No file upload or ordered list                                                    | Build with Phase 4 and Phase 6                  |
| `SyDrawer` and `SyDialog` have no width, and `SyDialog` has no backdrop           | Choose widths and a backdrop, then add defaults |
| `SyDrawer` opens only from the end side                                           | Add a start side for navigation                 |
| `SyMenu` can't align to its end edge, so it leaves the window at the end of a row | Add an alignment option                         |
| `SyField` takes no language or direction, so Arabic needs a class override        | Add `lang` and `dir`                            |
| `SyButton` drops an `aria-label` on a text button without a warning               | Pass it through, or refuse it in the types      |
| `SyStateBlock` loading bars are almost invisible on white                         | Use a darker neutral                            |

The `SyButton` gap affects the shipped Project Picker: every row's buttons are announced only as “Open”, “Duplicate” and “Delete”, without the project's name.

## Screens

### Projects

#### Project Picker

`/ui-preview/projects` · Approved wording, proposed look · Working in the product

Find a project, or create, duplicate or delete one.

- **Actions:** New Project, Open, Duplicate, Delete
- **Main parts:** Header, project rows, drawer, dialog
- **States:** With projects; No projects yet; Loading; Can't read the folder; Can't open one project; New Project drawer; New Project: name missing; New Project: failed; Duplicate drawer; Delete dialog; Delete dialog: failed
- **Design source:** Screens3 section 04 and the Phase 2 Project Picker design.
- **Needs first:** Nothing new
- **To decide:**
  - Page margins, row layout and drawer width were never drawn (G-01, G-02).
  - The edge-to-edge Delete dialog is approved at 480×800 only.

#### Workspace Entry

`/ui-preview/workspace` · Approved wording, proposed look · Working in the product

Shows that a project with no languages is open.

- **Actions:** None, by ruling. Retry when it cannot be read
- **Main parts:** Project name, empty message
- **States:** Open, no languages; Opening; Can't open
- **Design source:** Screens3 section 04.1, ADR-004 and ADR-005.
- **Needs first:** Nothing new
- **To decide:**
  - Margins were never drawn.
  - There is no way back to Projects, by ruling.

### Languages

#### Languages

`/ui-preview/languages` · Proposal · Not built

See every sign language in the project and choose one to work on.

- **Actions:** New language, open, export the project
- **Main parts:** Table, project sidebar, drawer
- **States:** With languages; No languages yet; Loading; Can't read; New language drawer; New language: code in use
- **Design source:** Domain Model section 3 and roadmap Phase 3.
- **Needs first:** Phase 3
- **To decide:**
  - What a project without languages shows inside the shell is not decided (PD-07).
  - How an author gets from the shell back to Projects is not decided (PD-07). “All projects” in the project menu is a proposal.

#### Language overview

`/ui-preview/language` · Proposal · Not built

Where one language stands, and what to work on next.

- **Actions:** Open content, validation or the next pack
- **Main parts:** Summary figures, error list, recent changes
- **States:** With content; New language, no content; Archived language; Loading
- **Design source:** The approved sidebar names an Overview; nothing describes it.
- **Needs first:** Phases 3 to 11 for its figures
- **To decide:**
  - What Overview contains has no written requirement.

#### Language settings

`/ui-preview/language/settings` · Proposal · Not built

Edit the name, code, locales and cover image.

- **Actions:** Save changes, archive, delete
- **Main parts:** Form panels, asset picker, dialogs
- **States:** Settings; Name missing; Archive dialog; Delete dialog
- **Design source:** Domain Model section 3 (Language) and roadmap Phase 3.
- **Needs first:** Phase 3; the cover needs Phase 4
- **To decide:**
  - Whether a language can be deleted with its content, and what the dialog must list (PD-06).
  - Whether forms save on request, as here, or automatically (PD-06).

### Assets

#### Asset library

`/ui-preview/assets` · Proposal · Not built

Every image and audio file in the project, shared by all languages.

- **Actions:** Upload, search, filter, preview, open, delete
- **Main parts:** Grid, list, filters, details pane, upload drawer
- **States:** Grid; List; No assets yet; No matches; Loading; Can't read; Upload drawer; Upload: mixed results; Delete an unused asset; Delete blocked: in use
- **Design source:** Domain Model section 3 (Asset) and roadmap Phase 4. The video brief was not used.
- **Needs first:** Phase 4
- **To decide:**
  - The approved Media brief describes video clips for ML; v1 has images and audio (PD-04).
  - Accepted file formats and the size limit are not specified.

#### Asset details

`/ui-preview/assets/asset` · Proposal · Not built

Preview one file, describe it and see where it is used.

- **Actions:** Rename, edit alt text, open usage, delete
- **Main parts:** Preview, form, usage list
- **States:** Image; Audio; Not used
- **Design source:** Domain Model section 3 (Asset).
- **Needs first:** Phase 4; usage needs Phases 5 to 9
- **To decide:**
  - Whether alt text is translated per locale is not specified.

### Vocabulary

#### Vocabulary

`/ui-preview/vocabulary` · Adapted from an approved drawing · Not built

Every sign in one language: find what is unfinished and fix it.

- **Actions:** New sign, search, filter, group, open, deprecate, delete
- **Main parts:** Table, filters, grouping, details pane, drawer
- **States:** With signs; Grouped by state; No signs yet; No matches; Loading; Can't read; New sign drawer; New sign: label in use; Delete blocked: in use
- **Design source:** Screens3 section 01, reduced to the fields and actions of the domain model.
- **Needs first:** Phase 5
- **To decide:**
  - Drawn but left out because v1 has none: reviewers, approval, quality, video, bulk edit (PD-01, PD-03).
  - Drawn grouping is by category, but a sign has no category (PD-05). Grouping by state is shown instead.
  - Drawn IDs such as SIGN-04812 do not exist; IDs are UUIDs and are not shown.

#### Sign editor

`/ui-preview/vocabulary/sign` · Adapted from an approved drawing · Not built

Bring one sign to a state where lessons can use it.

- **Actions:** Save changes, activate, deprecate, choose a reference asset, delete
- **Main parts:** Form, asset panel, sign list, details pane
- **States:** Active sign; Draft, not ready; Fields need attention; Choose an asset; Deprecate dialog; Loading; Can't read
- **Design source:** Screens3 section 02, reduced to the four domain fields.
- **Needs first:** Phases 4 and 5
- **To decide:**
  - Handshape, movement, location, variants and history are drawn but not in the domain model (PD-04).
  - Which fields a sign needs before it can be active is not specified.

### Courses and categories

#### Courses

`/ui-preview/courses` · Proposal · Not built

The courses of one language, in teaching order.

- **Actions:** New course, reorder, open
- **Main parts:** Ordered table, drawer
- **States:** With courses; No courses yet; Loading; Can't read; New course drawer
- **Design source:** Domain Model section 3 (Course) and roadmap Phase 6.
- **Needs first:** Phase 6

#### Course

`/ui-preview/courses/course` · Proposal · Not built

Arrange a course into categories and lessons, then publish it.

- **Actions:** New category, reorder, edit details, publish, hide
- **Main parts:** Category panels, course outline, drawers, dialogs
- **States:** Structure; No categories yet; Edit course drawer; New category drawer; Publish dialog; Publish blocked; Hide dialog
- **Design source:** Domain Model section 3 (Course, Category) and roadmap Phases 6 and 7.
- **Needs first:** Phases 6 and 7
- **To decide:**
  - Whether publishing a course also publishes its lessons is not specified.

#### Category

`/ui-preview/courses/category` · Proposal · Not built

The lessons of one category, in teaching order.

- **Actions:** New lesson, reorder, edit, delete
- **Main parts:** Ordered table, drawers, dialog
- **States:** With lessons; No lessons yet; Edit category drawer; New lesson drawer; Delete dialog
- **Design source:** Domain Model section 3 (Category), DL-04 and roadmap Phase 7.
- **Needs first:** Phases 7 and 8
- **To decide:**
  - The approved Vocabulary drawing uses “category” as a tag on signs (PD-05).

### Lessons and quizzes

#### Lesson editor

`/ui-preview/lesson` · Proposal · Not built

Build a lesson from tips, media, vocabulary and exercises.

- **Actions:** Add, edit, reorder and remove blocks, preview, publish
- **Main parts:** Block list, four block editors, pickers
- **States:** With content; No blocks yet; Choose signs; Choose an asset; Publish dialog; Publish blocked; Loading; Can't read
- **Design source:** Domain Model section 3 (Lesson, Content Block), DL-07 and roadmap Phase 8.
- **Needs first:** Phases 4, 5 and 8
- **To decide:**
  - DL-07 says lesson UI design has not started; this is a first proposal.
  - Whether edits save as you go or on request (PD-06).

#### Lesson preview

`/ui-preview/lesson/preview` · Proposal · Not built

Read the lesson in order, in each locale.

- **Actions:** Switch locale, return to editing
- **Main parts:** Read-only lesson, locale switch
- **States:** English; Arabic
- **Design source:** Pack Specification sections 4 and 5 for order and locale fallback.
- **Needs first:** Phase 8
- **To decide:**
  - Sayva Mobile decides how lessons look. This shows content and order only.

#### Quiz editor

`/ui-preview/lesson/quiz` · Proposal · Not built

Write the questions of one exercise.

- **Actions:** Add, edit, reorder and remove questions, preview
- **Main parts:** Question list, three question editors, pickers
- **States:** Sign recognition; Multiple choice; Image selection; Question needs attention; No questions yet
- **Design source:** Domain Model section 3 (Quiz, QuizQuestion), DL-05 and roadmap Phase 9.
- **Needs first:** Phases 4, 5 and 9
- **To decide:**
  - Whether a multiple-choice prompt can include an image or a sign is not specified.
  - The unit of the passing score is not specified; a percentage is shown.

#### Quiz preview

`/ui-preview/lesson/quiz-preview` · Proposal · Not built

Read the questions as a learner would meet them.

- **Actions:** Choose answers, show the correct ones
- **Main parts:** One question at a time
- **States:** Questions; Answers shown
- **Design source:** Domain Model section 3 (QuizQuestion).
- **Needs first:** Phase 9
- **To decide:**
  - Sayva Mobile decides how questions look and how they are scored.

### Validation

#### Validation

`/ui-preview/validation` · Proposal · Not built

Find and fix everything that stops a language from being built.

- **Actions:** Check again, open the affected content
- **Main parts:** Issue list, check list, details pane
- **States:** Errors and warnings; Everything passed; Checking; Not checked yet; Couldn't finish
- **Design source:** Domain Model section 7, PS-05 and roadmap Phase 10. The 15-rule catalogue was not used.
- **Needs first:** Phase 10
- **To decide:**
  - The approved brief lists 15 rules and four severities; v1 defines nine checks (PD-09).

### Packs

#### Pack builder

`/ui-preview/packs` · Proposal · Not built

Build the file Sayva Mobile reads, one language at a time.

- **Actions:** Build pack, open validation, open a pack
- **Main parts:** Next version, contents, steps, earlier packs
- **States:** Blocked by errors; Ready to build; Building; Built; Build failed; Never built
- **Design source:** Pack Specification, Blueprint section 4 and roadmap Phase 11.
- **Needs first:** Phases 10 and 11
- **To decide:**
  - Where the built file is saved and what it is called are not specified (PD-09).
  - Whether Studio keeps a list of earlier packs is not specified.
  - The minimum app version is deferred by the Pack Specification, so it is not offered.

#### Pack details

`/ui-preview/packs/pack` · Proposal · Not built

What one built pack contains.

- **Actions:** Read only. A pack never changes
- **Main parts:** File table, lesson list, manifest pane
- **States:** Pack 1.4.0
- **Design source:** Pack Specification sections 3 to 7.
- **Needs first:** Phase 11

### Import and export

#### Import project

`/ui-preview/import` · Proposal · Not built

Bring in a project exported from another Studio.

- **Actions:** Choose a file, review it, import
- **Main parts:** Three steps, checks, results
- **States:** Choose a file; Checking; Review; Not a project export; Made by a newer Studio; Importing; Imported; Import failed
- **Design source:** Roadmap Phase 12.
- **Needs first:** Phase 12
- **To decide:**
  - Where Import is reached from. The approved Picker header has one action, so it was not added there.
  - What happens when the project is already in the folder is not specified.

#### Export project

`/ui-preview/export` · Proposal · Not built

Save the whole project as one file for another Studio.

- **Actions:** Export project
- **Main parts:** Contents, progress, results
- **States:** Ready; Exporting; Exported; Export failed
- **Design source:** Roadmap Phase 12.
- **Needs first:** Phase 12
- **To decide:**
  - The export file format and where it is saved are not specified.

### Outside the product

#### System pages

`/ui-preview/system` · Proposal · Not in the product

What an author sees when an address, the app or its setup is wrong.

- **Actions:** Try again
- **Main parts:** One message, one action
- **States:** Page not found; Something went wrong; Projects folder not set
- **Design source:** Audit finding PA-09. No design or wording exists.
- **Needs first:** Nothing new
- **To decide:**
  - The wording and behaviour of these pages (PD-15).

#### Exploratory concepts

`/ui-preview/exploratory` · Proposal · Not in the product

Ideas from the approved drawings that are not part of v1.

- **Actions:** None. For discussion only
- **Main parts:** Concept list
- **States:** Concepts
- **Design source:** Screens3 sections 01 and 02 and the design handoff.
- **Needs first:** A decision on each
- **To decide:**
  - Whether any of these belong in the product (PD-01, PD-03).

## What is in this folder

| Path                                       | What it holds                                       |
| ------------------------------------------ | --------------------------------------------------- |
| `../app/ui-preview/[[...screen]]/page.tsx` | The only route. Answers 404 in a production build   |
| `preview-app.tsx`, `preview-bar.tsx`       | The prototype's frame and dark bar                  |
| `preview-context.tsx`                      | Address handling and what every screen shares       |
| `screens.ts`                               | The screen list this document's inventory came from |
| `fixtures.ts`                              | All sample data                                     |
| `screens/`                                 | The screens                                         |
| `ui/`                                      | Design-only pieces and the shell                    |
| `ui-preview.css`, `fonts/`                 | Typeface wiring for this page only                  |

It imports from React, Next.js and `@sayva/design-system`, and never from the application, domain or infrastructure packages.

**A side effect:** Tailwind scans the whole `src` folder, so classes used only here are also written into the app's stylesheet. They change nothing there: the Picker, Workspace Entry, Create drawer and Delete dialog render pixel for pixel the same with and without them. The prototype is also compiled into the production build, where its address answers 404 and no page loads it.

**Another:** `next dev` writes `apps/studio/AGENTS.md` by itself (a Next.js 16.5 feature). It isn't part of the prototype.

**To remove it:** delete this folder and `src/app/ui-preview`. Nothing else refers to them.

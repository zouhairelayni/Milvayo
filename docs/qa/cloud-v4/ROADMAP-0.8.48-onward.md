# STATUS 2026-12-08 (read this first; the older text below is kept for the design notes)

**Done (all built, Planner-tested; 0.8.50 also run on Elay's Termux: app 1365 passed / 0 failed, cloud with emulators 468 passed / 0 failed, 2026-12-08):** 0.8.45 governance, 0.8.46 simple project lists, 0.8.47 boards and dependency links, 0.8.48 project settings, 0.8.49 create/delete project, 0.8.50 portfolios and programs. **Elay has approved: 0.8.51.** Nothing else is approved yet; the order below is my suggestion.

## What is left (one build each, one fix per version)
| Build | What it adds | Size / risk | Decision needed |
|---|---|---|---|
| **0.8.51 (BUILT 2026-12-09, Planner-tested only)** | Which board and column a card sits in (move a card to another board or column; a new card created in a column) | Medium. Server checks the board and column exist; the board-delete and column-removal refusals from 0.8.47 stop being "not shared yet" and work with the card moves | None (approved). Not included: sprint, phase, release on a card (0.8.58 below) |
| 0.8.52 (BUILT 2026-12-09, Planner-tested only) | Share the project task configuration (workflow, task types, custom fields) | Medium-high. A removed status/type/field that tasks still use must be refused (like removing a column) | Yes: Elay's OK. Alternative: keep local for ever |
| **0.8.53 (BUILT 2026-12-09, Planner-tested only)** | Put a card in a planned sprint (task `sprintId`); sprint delete waits for its cards. New index `projectId`+`data.sprintId` | Medium | Done |
| **0.8.54 (BUILT 2026-12-09, Planner-tested only)** | Sprint start and finish; server-written burndown history; managers only; finish in steps of 90 (limit 500 cards) | High | Done |
| **0.8.55 (BUILT, Planner-tested only)** | Delete a comment or a time entry (author or manager). The app has no edit for either | Medium | Done |

| **0.8.56 (BUILT, Planner-tested only)** | Canvas comment thread move and delete on its own (through undo/redo). Task field removal: proven not to arise from the app, nothing to build | Medium | Done |

| **0.8.57 (BUILT, Planner-tested only)** | Nested groups: an empty frame grouped into a frame (all the app can make). New index `projectId`+`data.groupId` | Medium | Done |

| **0.8.58 (BUILT, Planner-tested only)** | Phase and release on a card; delete of a phase/release waits for its cards. New indexes `projectId`+`data.phaseId` / `data.releaseId` | Medium | Done |

| **0.8.59 (BUILT)** | Legacy `pull` guard for protocol 4 (Planner-tested). Emulator tests for sprints, phase/release, comment delete (written, **Not run**). Emulator tests for createProject, workspace records, config, canvas threads and groups: still open | Medium | Done, partly |

| **0.8.60 (BUILT, partly)** | Cloud panel build text now reads `app.json`. Android cleartext fix: waits for Elay's test-build result and an `app.json`/plugin change. `storage.rules` warning: not verifiable without emulators, unchanged | Small | Done, partly |
| **0.8.61 (BUILT)** | Test-only fix of emulator test F1 after the 0.8.59 pull guard | Tiny | Done, not re-run on emulators |


Not planned (stays on each device on purpose): automations and automation history; project chat messages when a project is deleted; a live signal for portfolios and programs (they arrive within about 60 s).
Numbers shifted by one against section B below because sprint/phase/release on a card was split out of 0.8.51 (it is a different kind of check). Section B's old numbers are superseded by this table.

## After the last build (Elay)
1. Say "all builds done".
2. Deploy the indexes: `firebase deploy --only firestore:indexes` (0.8.47 and 0.8.48 added some).
3. Run the two-device checklists `CHECKLIST-0.8.40.md` to the last one, and `FINAL-QA-CHECKLIST-0.8.28-to-0.8.39.md`; re-test MIL-QA-001..009.
4. Measure billing on real Firebase (`npm run cloud:cost`).
5. Fixes for whatever the two-device round finds (each its own version).

# Milvayo roadmap: every remaining feature and its release number (written 2026-11-26, after 0.8.47)

Plain words first. Today, project settings, creating/deleting projects, portfolios and programs are still "not shared yet" (they stay on the device that made them). Each build below makes one more kind of edit travel between people through the cloud, with the same safety checks as the app. Owner rule: **one build per version, delivered one at a time**, each with summary.md, changed files, full zip, checklist; testing on real devices happens only after Elay says all development builds are done.

Status key: **APPROVED** = Elay said yes ("yes to all", 2026-11-23, plan in `PLAN-projects-governance.md`). **PROPOSED** = my suggestion, needs Elay's yes (or a reorder) before building. **ELAY** = work that only Elay can do.

## A. Approved builds (in this order)

### 0.8.48: Project settings (BUILT 2026-11-27, Planner-tested only; decisions: workflow/taskTypes/customFields stay not shared yet; archive/recover = manager; last-active check by a (kind, projectId) query; board delete cleans its kanbanViews/powerUps entries; board delete also switches off the `automationCommands` records that name the board)
What a person sees: renaming a project, changing its description, colour, code, goal, status, label colours, tools, governance and scheduling settings, and archiving/recovering it now reaches the other people on the project.
What is stored: the single `projects` record (key = project id). Its fields today: `tools, governance (info + budget settings only; the lists live in their own records), budget, projectStatus, goal, kanbanViews, powerUps, labelColors, taskTypes, customFields, workflow, format, id, name, code, description, archived, version, color, importedAt, scheduling (calendar only; links are separate records)`.
Plan:
- New table entry `projects` in `PROJECT_KINDS` (`noCreate`, `noDelete` until 0.8.49; edit by field; `anyKey` is not allowed: every field is listed). The cleaner is the app's whole-project cleaner: `model.makeProject` (it runs `normalizeTools`, `normalizeGovernance`, `normalizeProjectExtras`, `normalizedPowerUps`, `normalizeLabelColors`, `normalizeSchema`, `kanbanUX.normalizeViews`, `projectScheduling.normalizeProjectScheduling`). The server must reproduce the stored data exactly through that cleaner (as `canonical` does), refuse unknown fields, refuse oversized values (name 180, code 30, description 2000, version 50, color 24; the record limit is 400 KB).
- The app's own rule for `updateProject` (store.js:241): name and code required (trimmed, 180/30 characters). Keep the same message.
- **Archive is a field edit** (`archived: true/false`). The app refuses to archive the last active project (`model.archiveProject`: "Cannot archive the last active project"): the server must check that another non-archived project record exists (a query over `projects` records of the workspace; **needs an index check**, see the index rule in WORKFLOW.md section 7; the cheapest design is a query on kind `projects` with `archived` false limited to 2 rows, or refuse that single case as "not shared yet" and keep it local: decide, state it in the changelog). Permission: contributor may edit settings; archive/recover = manager (recommended, mirrors delete rules; say so to Elay).
- **DECISION to take at the start of 0.8.48 (ask Elay, recommended answer first):** `workflow`, `taskTypes` and `customFields` define which task values are valid (the server's task checks read them: `taskMutation.needsConfiguration`). Changing them can make existing tasks invalid. **Recommended: keep these three "not shared yet" in 0.8.48** (planner `notYet('changing the task configuration')`) and make them their own build 0.8.51a (see section B), because they need a rule for existing tasks (refuse while a task uses a removed status/type, like column removal in 0.8.47). Everything else in the record is shared in 0.8.48.
- Also in 0.8.48: cleanup of `kanbanViews`, `powerUps` and `automationCommands` entries that belong to a board that was deleted in 0.8.47 (they live in the project record). Approach: when a board is deleted via `deleteProjectRecord` the server removes those board-keyed entries from the project record in the same transaction (the project record is already in the transaction's reads).
- Planner (`v4Writes.cjs`): add `projects` to the edit branch (field-level, `set` of changed top-level keys; nested fields such as `governance.info` or `scheduling.calendar` are sent as the whole top-level value and merged by `schema.mergeChange`; two people editing different top-level fields both win, same field = conflict as for tasks). Create/delete of a `projects` record stays `notYet` (0.8.49). Add `'patchProjectRecord'` is already in the retry list.
- Tests: two-person scenario (A renames, B changes colour; both visible; viewer refused; oversized description refused; archive refused when last active; archive/recover by manager; unknown field refused; workflow/taskTypes/customFields stay local with label); contract rows; docs; CHECKLIST-0.8.48.
- Evidence label when done: Planner-tested.

### 0.8.49: Create a project, delete a project (BUILT 2026-11-28, Planner-tested only; decisions: create = managers only, delete = manager, archived first, no restore; actions `createProject` / `deleteProject`; quiet tombstones then project record last)
- **Create:** one server action creates the `projects` record plus its default records (default board `board-default` is built in and not stored; default `governance` settings; `canvases` default board if the app creates one: read what `makeProject`/`createWorkspace` produce and store exactly that) in one step, under the 100-records-per-change limit; the new id must not exist; workspace project cap is 30 (`normalizeWorkspaceWith` caps projects at 30). Permission: workspace manager (recommended) or contributor? Ask Elay; recommended: manager.
- **Delete:** managers only, **only after the project is archived** (already approved). A project can own thousands of records but a cloud change touches at most 100, so deletion is done in **chunks that can be repeated safely**: each call tombstones up to 99 records (keep `lastOpId` idempotency), the `projects` record is tombstoned **last**, and nothing shows as deleted for other people until that last chunk lands (so a half-finished delete never looks half-deleted; a repeated call continues where it stopped). Same pattern as 0.8.42 `deleteCanvasBoard` ("up to 99 items per call, a bigger board sends its items first"): reuse its chunking idea and the client side that sends items first. Realtime change signal `heads/{org}/{ws}/{project}` must be sent after each chunk (WRITERS in `feed.cjs`).
- Each query used to find the project's records needs `where projectId == p` (that single-field filter is indexed automatically; filtering by `data.X` is not). Read in pages of `LIMITS.queryRows`.
- Open edge cases to handle explicitly and test: a person is editing a record of the project while it is being deleted (their change must get a clear "project was deleted" refusal, not a conflict loop); restoring a deleted project is **not** built (say so; the data stays in tombstones; it would be its own approved build).
- Tests: create then both people see it; delete refused while not archived; delete refused for contributor; delete of a 250-record project over several calls; interrupted delete repeated; nothing deleted-visible before the last chunk; limits; contract rows; CHECKLIST-0.8.49.
- Needs Elay's explicit OK on the delete behaviour wording before building (it is deletion): confirm D2 style text in plain words at the start.

### 0.8.50: Portfolios and programs (BUILT 2026-12-08, Planner-tested only; actions `saveWorkspaceRecord` / `deleteWorkspaceRecord`; managers only; project delete prunes links; change feed now delivers deleted workspace-level records)
- Workspace-level records (kinds `portfolios`, `programs`, `projectId ''`). Not inside one project, so **project permissions do not apply**: **only workspace managers** (approved) may create, edit, delete them; everyone in the workspace can read.
- Programs may reference only projects that exist (and non-deleted portfolio ids): the server checks the references against the project records (the app's cleaners are `operations.normalizePortfolios` and `programs.normalized(input, projects, portfolios)`; use them as `norm` hooks).
- Deleting a portfolio that programs point at: follow the app's own delete rule (read `operations.cjs` and `programs.cjs`); if the app clears pointers, the server clears them in the same change (100-record limit applies).
- These records have no `projectId`, so the existing `createRecord` project-scoped permission and index assumptions need a workspace-level variant; check `cascade.cjs`, `feed.cjs` (the change signal path for workspace-level records) and `schema.mergeChange` (portfolios/programs). Tests with a manager and a contributor; contract rows; CHECKLIST-0.8.50.
- After 0.8.50 the statement "everything the app edits is shared" is still **not** true: see section B for what remains.

## B. Proposed follow-ups (PROPOSED: Elay decides; numbers are suggestions, one build each)
| Proposed version | Content | Why / risk |
|---|---|---|
| 0.8.51 | Share which **board and column a card sits in** (`boardId`, `listId` on a task) | Needs a server check that the board and column exist; today a moved card stays "not shared yet". Elay was asked after 0.8.47: no answer yet. Suggested as the first one after 0.8.50 |
| 0.8.51a (or 0.8.52) | Share project `workflow`, `taskTypes`, `customFields` (task configuration) | Needs a rule for tasks that use a removed status/type/field (refuse like column removal). Only if Elay did not want it inside 0.8.48 |
| 0.8.52 | Sprint **start/finish** | Rewrites tasks (frozen history, burndown per `AGENTS.md` sprint rule, logic stays in `src/domain/agile.cjs`); own design first |
| 0.8.53 | Comment edit/delete, time-entry edit/delete | Narrow actions (`patchComment`, `patchTimeEntry`, deletes) with author/manager rule; today only add is shared |
| 0.8.54 | Task field removal; Canvas comment thread move/delete alone | Removal needs `clearable`-style support in the task patch (`taskMutation.cjs`) |
| 0.8.55 | Nested groups on the Canvas | 0.8.43 refused nesting on purpose; needs depth/cycle rules |
| 0.8.56 | Emulator-side tests for the 0.8.45 to 0.8.50 actions + legacy `pull` guard for protocol 4 | Lifts evidence from Planner-tested to Server-tested; the legacy guard stops an old client from pulling a protocol-4 workspace the wrong way |
| 0.8.57 | Housekeeping: Cloud panel text ("demo-milvayo-083 · build 0.8.5" → current build), long-term Android cleartext fix (local addresses only) after Elay reports the test-build result, trace the `storage.rules` line 8 warning | Small, low risk |
Not planned and left on each device on purpose: automations and automation history (a shared rule that runs on everyone's phone needs a separate safety design).

## C. Elay-side work (no code from me)
1. Run `/mnt/mtest.sh` on each delivered zip, starting with `Milvayo-v0.8.47.zip` (never run), and send the evidence zip.
2. Answer D2, D4, D5 (`FIX-PLAN-0.8.28.md`; D5 assumed 60 s) and the questions in section A/B (workflow/taskTypes/customFields in 0.8.48, who may create projects, card board/column).
3. Commit/push to branch `work` (his own commands); add the 0.8.46 and 0.8.47 lines to the commit text.
4. When all development builds are finished, say so. Then: **deploy** `firestore.indexes.json` (`firebase deploy --only firestore:indexes`) before any real-Firebase use; run the two-device checklists `CHECKLIST-0.8.40.md` … `CHECKLIST-0.8.50.md` and `FINAL-QA-CHECKLIST-0.8.28-to-0.8.39.md`; re-test the earlier QA cases MIL-QA-001..009 (`AUDIT-0.8.27.md`); measure billing on real Firebase (`COST-BEFORE-AFTER.md`, `npm run cloud:cost`); report the installed-APK sign-in result (cleartext test build).
5. Optional: edit the "tags start with rivna" line in his Claude account preferences (the right convention is in `WORKFLOW.md` section 3); decide whether to add "milvayo" to the MemoryRelay "topic index" entry.

## D. Order at a glance
0.8.47 (delivered, Elay to run) → **0.8.48 project settings** → 0.8.49 project create/delete → 0.8.50 portfolios/programs → (if approved) 0.8.51 card board/column → 0.8.51a task configuration → 0.8.52 sprint start/finish → 0.8.53 comments & time entries → 0.8.54 field removal + Canvas thread → 0.8.55 nested groups → 0.8.56 emulator tests + legacy pull guard → 0.8.57 housekeeping → Elay: "all builds done" → deploy indexes → two-device test round → fixes found there.

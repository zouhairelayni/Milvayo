# Milvayo handoff: 0.8.52 delivered, next build 0.8.53 (proposed: sprint start/finish; see ROADMAP status block) (move to a new chat)

Owner: Elay (not a developer: plain words, short copy-paste commands). App: Milvayo (Expo / React Native + web; Firebase emulators only, demo project `demo-milvayo-083`). Written 2026-11-27.
Read order in the new chat: this file, then `WORKFLOW.md` (how we work, every rule), then `docs/qa/cloud-v4/ROADMAP-0.8.48-onward.md` (what to build and in which version), then `summary.md`.
**Do NOT reread the old chat.** Everything needed is in these four files and the code.

## 1. Situation in five lines
- Milvayo shares edits between people through "cloud v4" (a Firebase function `cloudApi`, Firestore records, Realtime Database signals). Every kind of edit needs its own small, checked server action. Edits the cloud cannot take yet stay on the device, labelled "not shared yet" (decision D1, never a red conflict).
- Since 2026-11-23 Elay approved "yes to all" for the remaining items: they are built **one per version**, each delivered as soon as it is done. Done so far: 0.8.40 to 0.8.48 (restore task, Canvas board rename/create/delete, group/ungroup, Canvas comments, governance records, simple project lists, Kanban boards + dependency links, project settings).
- **Next: 0.8.49 project create/delete, then 0.8.50 portfolios/programs.** Details in the roadmap file.
- Testing on real devices starts only when Elay says all development builds are done. Until then his runs are the automatic test suites (`mtest`, see WORKFLOW.md). Nothing from 0.8.28 to 0.8.48 is device-verified.
- Feature-freeze wording in summary.md is historical: the freeze was lifted for the items above ("yes to all"). Anything NOT on the roadmap still needs Elay's approval first.

## 2. What to attach to the new chat
1. `Milvayo-v0.8.48.zip` (full code; `credentials.json` and logs left out on purpose, keep them out of every attachment).
2. If you use the plain delivered zip instead of the "with handoff" zip, also these three files (they are NOT inside it): `HANDOFF-0.8.48-to-new-chat.md`, `WORKFLOW.md`, `ROADMAP-0.8.48-onward.md`.
3. Optional: the newest evidence zip from `/mnt/mtest.sh` when 0.8.47 and 0.8.48 have been run.
Tell the new chat to copy the three files into `docs/Milvayo-Handoffs/` (handoff, workflow) and `docs/qa/cloud-v4/` (roadmap) so later zips carry them.

## 3. First message to paste in the new chat
> Updating Milvayo. Attached: Milvayo-v0.8.48.zip, HANDOFF-0.8.48-to-new-chat.md, WORKFLOW.md, ROADMAP-0.8.48-onward.md. Read them in that order, then summary.md, then MemoryRelay (do the searches WORKFLOW.md section 3 describes), then only the code files the task needs. Do NOT reread any old chat. Build release 0.8.49 (create and delete a project) exactly as the roadmap says: one version, deliver summary.md, the changed files, the full zip Milvayo-v0.8.49.zip, CHECKLIST-0.8.49.md, then wait for my test result before 0.8.49. My answers to the open questions: (write them here or say "use the recommended ones").

## 4. What is done (honest labels)
Labels: **Planner-tested** = sandbox tests running the real server code on an in-memory fake database with two different people. **Server-tested** = emulator tests Elay ran on his phone (rules, presence, storage). **Flow-tested** = two real clients with timing (none yet). **Owner device-verified** = Elay saw it work on two real devices (none from 0.8.28 on).

| Version | Content | Evidence |
|---|---|---|
| 0.8.28 to 0.8.39 | Fix plan for the 0.8.27 QA failures (see `FIX-PLAN-0.8.28.md`): diagnostics, stuck edits, conflicts on deleted tasks, banner, quick send (~1.5 s), 60 s check + watchdog, Canvas stale fix, "not shared yet", whole-scenario tests, web-reload message, storage.rules null check | Planner/Server |
| 0.8.40 | `restoreTask` (manager only) | Planner |
| 0.8.41 / 0.8.42 | Canvas board rename/archive; create/delete + new sign-in card (`CloudSignIn.js`, screen code only syntax-checked) | Planner |
| 0.8.43 / 0.8.44 | group/ungroup + linked objects; Canvas comments | Planner |
| 0.8.45 | Governance: risks, WBS, budget lines, documents (`createProjectRecord` / `patchProjectRecord` / `deleteProjectRecord`) | Planner. Elay's run: app 1328/0, cloud 431/0 |
| 0.8.46 | Simple lists: phases, releases, schemas, API contracts, playbooks, changelog, saved views, resources, reminders, sprints (planned only) | Planner. Run: app 1340/0, cloud 443/0 |
| 0.8.47 | Kanban boards + dependency link type/lag; card moves shown as "not shared yet" instead of conflict; WBS-delete query fixed + 3 new Firestore indexes | Planner. **Elay has not run it yet.** Sandbox: cloud 343 pass / 13 old failures, app 1061 pass / 76 old failures |
| 0.8.48 | Project settings (name, code, description, colour, version, goal, status, budget, tools, governance, scheduling, label colours, Power-Ups, Kanban views, archive via `patchProjectRecord` kind `projects`); archive/recover manager only, last active project refused; board delete now also cleans the board's Power-Ups, view settings and automation commands; task configuration (workflow, taskTypes, customFields) stays not shared yet; new index (kind, projectId) | Planner. **Elay has not run it.** Sandbox: cloud 353 pass / 13 old failures, app 1071 pass / 76 old failures |

Elay's earlier runs: 0.8.41 app 1310/0 cloud 413/0; 0.8.42 1316/0, 419/0; 0.8.43 1319/0, 422/0; 0.8.44 1323/0, 426/0 (app/cloud, passed/failed).

## 5. What is left
See `ROADMAP-0.8.48-onward.md`. In short: 0.8.49, 0.8.50 approved; a list of optional follow-ups proposed (Elay decides); then Elay's two-device test round.

## 6. Open questions owed by Elay (ask once, at the start)
- D2 (what "Drop my edit / Bring back" does after a conflict on a deleted task), D4 (two test users for presence), D5 (safety check 60 s; assumed, can veto) of `FIX-PLAN-0.8.28.md`: unanswered. Use the recommended answers if he does not answer.
- Should we add a build for sharing **which board and column a card sits in** (needs a server check that the board exists)? Proposed as 0.8.51.
- Add the word "milvayo" to the MemoryRelay entry "topic index"? (no answer yet; ask before touching it.)
- Elay's own to-do: run `/mnt/mtest.sh` on 0.8.47 and 0.8.48 and send the evidence zip; deploy `firestore.indexes.json` before any real-Firebase use; commit/push (the commit command written earlier covered 0.8.28 to 0.8.45; add the lines below for 0.8.46 to 0.8.48).

Commit lines to add (0.8.48: `0.8.48: share project settings and archive on cloud v4; clean a deleted board's Power-Ups, view settings and automation commands; add Firestore index (kind, projectId)`): `0.8.46: share simple project lists (phases, releases, schemas, API contracts, playbooks, changelog, saved views, resources, reminders, sprints) on cloud v4` and `0.8.47: share Kanban boards and dependency link type/lag on cloud v4; fix work-breakdown delete check; add three Firestore indexes`.

## 7. Facts the new chat must not re-derive

### 7.1 Cloud v4 architecture
- Firebase HTTP function `cloudApi` (`src/cloud/server`). Firestore `orgs/{org}/workspaces/{ws}/records/{key}`: one record per item, per-record `revision`, tombstones (`deleted`, `deletedAt`, data kept), `lastOpId/lastOpHash` (idempotency). Protocol-4 workspaces reject the legacy `commit`. Realtime Database: access list, presence, change signals `heads/{org}/{ws}/{project}`.
- Limits (`LIMITS`): 100 records per change, 400 KB per record, 9000 tasks per project, 100 rows per query (`queryRows`).
- A user needs a seat in `orgs/org/subscription/current`.seats. Permissions: viewer read; commenter + comment; contributor + create/edit; manager + manage/approve/export/delete/restore.
- Record kinds and keys: `projects` (id = project id; project settings = project minus lists), the `FIELDS` lists (tasks, boards, resources, timeEntries, comments, reminders, phases, releases, sprints, savedViews, automationCommands, automationHistory, automations, schemas, apiContracts, playbooks, changelog), `governance.risks|wbs|budget.lines|docs`, `dependencies` (id `pred>succ`, data `{predecessorId,successorId,type FS/SS/FF/SF,lagDays<=365}`, created/removed automatically by a task's `dependsOn` through `cascade.cjs`), `canvases` + `canvas.objects|connectors|threads` (boardId), workspace-level `portfolios`/`programs` (projectId ''). `order` = array index.
- The `projects` record (from `schema.pack`) holds: tools, governance (info + budget settings, lists moved out), budget, projectStatus, goal, kanbanViews, powerUps, labelColors, taskTypes, customFields, workflow, format, id, name, code, description, archived, version, color, importedAt, scheduling (calendar; links moved out). About 1 KB for an empty project. Task checks read it (`taskMutation.needsConfiguration` reads workflow/customFields/taskTypes), so **changing workflow, taskTypes or customFields can make existing tasks invalid**; see the roadmap for how 0.8.48 handles that.

### 7.2 Client files
`v4Writes.cjs` planner (`single(c)`, `plan(changes,opId)`, `requestFor`, `notYet(why)` → "not shared yet", `rank`, `alignOrders`, retry-after-conflict list `['patch','patchCanvas','patchCanvasConnector','patchCanvasThread','patchProjectRecord']`), `journal.cjs` (strict-order queue), `session.cjs` (connect, signal, polling, conflict resolving), `schema.cjs` (`FIELDS`, `pack/unpack/diff/mergeChange`, `mergeReplies`, `mergeKeys`, `BOARD_LOCAL`), `changeFeed.cjs`, `queueOrder.cjs`, `syncBanner.cjs`, `diagnostics.cjs`, `polling.cjs`, `client.js`.

### 7.3 Server files
`src/cloud/server/patch.cjs`: `run(uid,b,spec)` generic field patch (supports `spec.clearable`: `set[k]===null` deletes the key), `createRecord(uid,b,spec)` (kind, permission, identify, prepare; cap check before prepare), `deleteProjectRecord`, `preflight`, `commitAll`, `timedTx`, `fingerprint`, `stamp`, and the **`PROJECT_KINDS` table** (see WORKFLOW.md section 7). `cascade.cjs` (`createCascade`: `query(field,op,value)`, `get(kind,id)`, TASK_LINKED incl. reminders/comments/timeEntries, `newEdge`, `readEdges`). `feed.cjs` WRITERS must list every writer action (otherwise the change signal is not sent).

### 7.4 Firestore index rule (important, easy to break)
`firestore.indexes.json` exempts the whole `data` map from automatic indexing, so **every `data.*` query needs a composite index (projectId, data.X)**. Existing: data.dependsOn (array), data.parentId, data.taskId, data.groupId, data.from, data.to, data.objectId, data.parent, data.boardId, data.listId, plus (projectId,kind), (projectId,sequence), (projectId,updatedAt). Emulators ignore indexes, so a missing one only fails on real Firebase. Write queries as `where projectId == … where data.X …`, then filter `kind` in code. Real Firebase needs `firebase deploy --only firestore:indexes` first (Elay does it; not before the final test round).

### 7.5 Decisions in force
- Fractional task positions. Server owns `updatedAt` of tasks and Canvas objects. Board `revision`, `updatedAt`, `viewport` are local-only. Automations and automation history stay on each device.
- Project delete = managers only, only after archiving. Portfolios/programs editable by workspace managers only. Approving budgets/documents needs manager level.
- New governance/list items join the end of the list; a real reorder stays "not shared yet".
- Deleting a phase/release/sprint does not make the server refuse (the app's delete clears the tasks' pointers).
- D1 (keep unsupported changes on the device, labelled), D3 (after a web refresh stay signed in via Google/Apple/email sign-in before a real deploy) approved; D5 assumed 60 s.
- Task patch rules (`src/cloud/taskMutation.cjs`): `PATCHABLE` = independent fields + workflow (status, stage, owner, position, listId only as '') + extended fields. References (parent, board, phase, release, sprint, dependsOn) are not patchable; the planner marks them "not shared yet".
- Sprints: only name, goal, start, end are shared, and only while the sprint is planned. Starting/finishing stays "not shared yet".
- Real-Firebase billing is unmeasured. The installed APK cannot reach the emulators (cleartext http suspected; Expo Go works). Elay approved a test-build-only `expo-build-properties` change and has not reported back.

## 8. Rules that stay in force
See `WORKFLOW.md` (the full list). The five that matter most: never edit `.env`, `package.json`, `app.json`; never install packages (give Elay the exact command); one feature per version, delivered each time with summary.md + changed files + full zip; plain words; no pass count presented as proof of device behaviour.

## 9. Known loose ends (not blockers)
- Emulator tests for the new actions (0.8.45 to 0.8.48) were not added: evidence is Planner-tested only.
- 0.8.48 caveats: a queued local task-configuration edit holds later settings edits of the same project until configuration sharing ships (journal behaviour); governance/budget/tools/scheduling merge as one whole field (two people in the same setting at once = conflict); the last-active and board checks read at most 101 records (marked `shortcut:`); the last-active query needs the new index on real Firebase (tested only on the fake/emulator). Project create/delete and task configuration remain not shared yet (0.8.49, 0.8.51a).
- Cloud panel still shows the old text "demo-milvayo-083 · build 0.8.5". `storage.rules` line 8 warning untraced (0.8.39 added a null check and the storage checks passed on his emulator, but the original warning source was never traced). Legacy `pull` guard for protocol 4 not added.
- Not shared yet: nested groups, comment edit/delete, time-entry edit/delete, task field removal, Canvas thread move/delete alone, card board/column, sprint start/finish.


## 10. Added in 0.8.49 (create / delete a project)
- Actions `createProject` (manager only; project + `board-default` + `w0` in one call; 30-project cap; idempotent by opId) and `deleteProject` (manager only; archived first; chunks of 90 live records, page 250; quiet tombstones keep `updatedAt` so the feed and signals stay silent; project record tombstoned last; envelope `deleteStartedAt` blocks settings edits; repeat with `cursor` and `opId.cN`).
- Client: `v4Writes.plan` builds one `createProject` per new project (+ follow-up settings patch), `collapseProjectDeletes` / journal `forget` keep a project delete to one change; `createSender` loops while `done===false`.
- Known limits: others see changes within about 60 s; contributor create is refused; project chat messages are not deleted; late orphan records are invisible garbage; templates/imports lose tasks with board, list, sprint, phase or release set; no restore.
- Not run: emulator, real Firebase, devices. Baselines: cloud 386/358/13, app 1168/1076/76/16.


## 11. Added in 0.8.50 (portfolios and programs)
- Actions `saveWorkspaceRecord` (create/replace the whole record with `baseRevision`, 0 = new) and `deleteWorkspaceRecord` for kinds `portfolios` / `programs` (`projectId ''`). Manager only (`IAM.can(..., '', 'manage')`, so workspace role only). Validation reuses `operations.savePortfolio` and `programs.save`; the saved result must equal the sent data.
- `deleteProject` last step prunes the project from portfolios and programs (reads workspace-level rows before any write). `deleteWorkspaceRecord` on a portfolio clears it from programs.
- `changeFeed.sync` delivers a deleted marker for a workspace-level key that vanished from the directory (the directory lists live ones only). `alignOrders` keeps stored positions for these kinds; planner ranks them before project deletes.
- Limits: 60 s visibility (no signal), 101-row read, contributor save refused, no reorder.
- Not run: emulators (cannot run on Termux), real Firebase, devices. Baselines: cloud 392/364/13, app 1174/1082/76/16.


## 12. Added in 0.8.51 (card board and column)
- `boardId` is in `taskMutation.EXTENDED` (so in PATCHABLE and the server ALLOWED set); `eligiblePatch` no longer limits `listId` to ''. Server `placeCheck` (patch.cjs) runs in the task patch (when board or column changed) and in `taskCreate.prepare`: board record must be live; a column must be in `board.lists` or, with none stored, `<board>-lane-<n>`. Main board with no column: no read. Sprint/phase/release on create still use `fallbackIfSet`.
- Planner: the 0.8.47 notYet throws for board delete / column removal with cards are gone; those board changes get rank 2.5 (after card moves at rank 1.9).
- Baselines: cloud 394/366/13, app 1176/1084/76/16. 0.8.50 on Termux: app 1365/0, emulators 468/0.
- Not run: emulator tests of 0.8.51, devices.


## 13. Added in 0.8.52 (task configuration)
- `PROJECT_KINDS.projects.fields` now includes `S.PROJECT_TASK_CONFIG`; `managerFields` too (so `manage`). Validation: the project cleaner (makeProject/normalizeSchema) plus `taskConfigCheck`: if `configRisky(old,new)` (type removed, field removed/type changed/made required, select option removed) every live task (<= 2000) must pass `taskSchema.validateTask(new,...)`, else "N tasks would no longer fit...".
- Planner: config fields go in the normal project patch; a change that removes a type or field gets rank 2.5 (after task edits at 2). Required-field removal with values cannot be sent (deadlock) and ends as needs-review. Automations stay local ("changing the project property automations"); tests use them as the "not shared yet" example.
- Baselines: cloud 397/369/13, app 1179/1087/76/16. Not run: emulators, devices.


## 14. Added in 0.8.53 (card in a planned sprint; roadmap reordered)
- Order change: 0.8.53 = card `sprintId` (planned sprints only); 0.8.54 = sprint start/finish (needs 0.8.53; own design note first); later numbers shifted by one (see ROADMAP).
- `sprintId` is in `taskMutation.EXTENDED`. Server `sprintCheck` (patch.cjs) runs in the task patch (when `sprintId` changed) and in `taskCreate.prepare`: target sprint must be a live planned sprint; leaving a started/finished sprint is also refused. `fallbackIfSet` now covers only `phaseId`, `releaseId`.
- Sprint delete (`sprintRules` on the `sprints` kind) is refused while a live task names it; query `projectId` + `data.sprintId` needs the new index in `firestore.indexes.json` (Elay must deploy it).
- Planner: task sprint edits rank 1.9; a planned-sprint delete with cards leaving goes in `late` (2.5). Planned sprints keep `taskIds` empty and no history, so assign touches only the task.
- Known limit: moving a card into/out of an active sprint is refused by the server (needs-review) until 0.8.54.
- Baselines: cloud 400/372/13, app 1090 pass/76 fail/16 skipped. Not run: emulators, index deploy, devices.


## 15. Added in 0.8.54 (sprint start and finish)
- Design approved by Elay 2026-12-09: managers only; server writes history; finish in steps of 90.
- Server (patch.cjs): `sprintLifecycle` = `startSprint` / `finishSprint` (permission `manage`, key = the sprint record). Start: planned, no other active sprint (query projectId+kind), cards counted via projectId+`data.sprintId` (max 500), data built and required to equal `agile.normalizeSprint(data)`. Finish: first step stores `finishing:{at,scope,total,remaining}` on the envelope (revision unchanged), clears up to 90 cards per call, answers `done:false`; the last step writes completed state, `taskIds`, final history entry, clears `finishing` (null) and bumps the revision with the last cards through `commitAll`.
- `sprintHistory` / `sprintsTouched`: the task patch (new `sideRecords` hook in `run()`), `createTask` and `deleteTask` append `{at,remaining,total}` to the active sprint (only if counts changed; skipped while `finishing`). `sprintCheck` now allows planned and active, refuses completed and finishing.
- Planner: sprint planned->active = `startSprint`, active->completed = `finishSprint` (rank 2.5), history-only changes on an active sprint = noop, other changes to a started sprint = notYet. The app's card edits that clear `sprintId` on finish are dropped from the plan (the server does it and records the scope). `createSender` repeats `finishSprint` while `done===false`.
- Limits: 500 cards; cascade/restore add no history entry; entry times are server times.
- Baselines: cloud 404/376/13, app 1186 tests, 1094 pass/76 fail/16 skipped. Not run: emulators, devices.


## 16. Added in 0.8.55 (delete a comment or a time entry on a card)
- Server `deleteTaskNote` (patch.cjs): kinds comments/timeEntries; preflight level `comment`/`create`; non-author needs `delete` (author = `updatedBy`, records are never edited). Planner: delete of these kinds -> `deleteTaskNote`; card-delete cascade still drops them from the plan.
- The app has no comment or time-entry edit; nothing added for it.
- Baselines: cloud 406/378/13, app 1188 tests, 1096 pass/76 fail/16 skipped. Not run: emulators, devices.


## 17. Added in 0.8.56 (move and delete a Canvas comment thread on its own; task field removal checked)
- `deleteCanvasThread` (manager level) and thread `x`/`y` patch (THREAD_ALLOWED). Planner: thread delete -> `deleteCanvasThread`; x/y allowed in the thread patch; anchor change still notYet.
- Task field removal: `defaultTask` keeps every key, so it cannot arise from app edits (test in v4-writes.test.cjs); planner notYet kept as a safety net.
- Baselines: cloud 408/380/13, app 1190 tests, 1098 pass/76 fail/16 skipped. Not run: emulators, devices.


## 18. Added in 0.8.57 (group an empty frame into another frame (nested groups))
- App's own rules (`canvasGroups.groupProblem`) allow only an empty frame to be grouped into a new frame (depth 2). Server: `canvasSpec.validate` now lets a frame join a frame after a members query (`projectId`+`data.groupId`, new index, Elay must deploy); `canvasObjectCreate` no longer refuses a frame with a `groupId`. `frameOf` still refuses a target frame that is itself grouped.
- Baselines: cloud 410/382/13, app 1192 tests, 1100 pass/76 fail/16 skipped. Not run: emulators, devices.


## 19. Added in 0.8.58 (phase and release on a card)
- `phaseId`/`releaseId` in `taskMutation.EXTENDED`; server `refCheck` (live phase/release of the project) in task patch and `createTask` (the old `fallbackIfSet` is gone). Delete guard is the table rule `taskRef` (+`label`) on sprints, phases, releases (query `projectId` + `data.<field>`; indexes for sprintId, phaseId, releaseId; Elay must deploy).
- Planner: `REFS` map {sprints:sprintId, phases:phaseId, releases:releaseId}; card edits that change one rank 1.9; a delete of such a record with cards leaving goes in `late` (2.5); task creates rank 1.2 (after the project records they name).
- Baselines: cloud 412/384/13, app 1194 tests, 1102 pass/76 fail/16 skipped. Not run: emulators, devices.


## 20. Added in 0.8.59 (legacy pull guard and emulator tests for the 0.8.53 to 0.8.58 actions)
- `service.cjs` `pull`: refused with failed-precondition when `a.meta.protocol===4`. `security-regress.test.cjs` viewer-pull test now sets protocol 3.
- New emulator test `tests/cloud/sprint-refs-notes.emulator.test.cjs` (NOT RUN). Still no emulator test for createProject/deleteProject, workspace records, project config, board/column placement, canvas thread delete, nested groups.
- Baselines: cloud 414/385/13/16 skipped, app 1196 tests, 1103 pass/76 fail/17 skipped. Not run: emulators, devices.


## 21. Added in 0.8.60 (housekeeping: Cloud panel build text)
- Last roadmap release. Cloud panel footer reads `app.expo.version`. Not done: Android cleartext (needs Elay's test-build result + app.json/plugin change by Elay); `storage.rules` warning (unverifiable without emulators, rules unchanged).
- Baselines: cloud 414/385/13/16 skipped, app 1196 tests, 1103 pass/76 fail/17 skipped.
- Remaining for Elay: deploy the indexes (sprintId 0.8.53, groupId 0.8.57, phaseId and releaseId 0.8.58), run the two-device checklists 0.8.45 to 0.8.60, run `mtest.sh` for the new emulator file, measure billing, report what the two-device round finds.


## 22. Added in 0.8.61 (emulator test fix (legacy pull guard))
- Test-only fix: emulator test F1 (security.emulator.test.cjs) pulled after protocol 4 was set; now pulls first. Elay's 0.8.60 run: app 1386/0 failed, cloud 493 passed/2 failed (F1 and its parent).
- Remaining for Elay: run `mtest.sh` again, deploy the indexes (sprintId 0.8.53, groupId 0.8.57, phaseId and releaseId 0.8.58), run the two-device checklists 0.8.45 to 0.8.60, measure billing.

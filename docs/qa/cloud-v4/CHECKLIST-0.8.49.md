# Check for 0.8.49: create a project and delete a project (two DIFFERENT accounts; A is a workspace manager)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices. No new Firestore index is expected (not run on real Firebase).

1. A creates a new project. Within about a minute B sees it, with its main board. The Cloud screen does NOT say "not shared yet" or "needs review".
2. A project with a blank name, or a name or code with spaces at the start or end, is not accepted.
3. A contributor (not manager) creates a project on their device: the cloud refuses it and the Cloud screen shows it needs review. This is by design in this build.
4. With 30 projects in the workspace, adding another is refused.
5. A tries to delete a project that is NOT archived: refused ("Archive the project before deleting it").
6. A contributor tries to delete an archived project: refused.
7. A archives a small project, then deletes it. Within about a minute B no longer sees it, and nothing is waiting or needs review on either device.
8. Delete a project with a lot of tasks (more than 100 records). It finishes; B keeps seeing the project until the end, then it disappears all at once. If you close the app in the middle and reopen it, the delete continues.
9. While a delete is running, a settings change of that project on B is refused ("This project is being deleted").
10. There is no way to restore a deleted project in this build (by design).

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-08)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 386 tests, 358 pass, 13 fail = the same 13 environment failures as the 0.8.48 baseline (no new failure) |
| App suite (`tests/run-all.cjs`) | **Pass**: 1168 tests, 1076 pass, 76 fail = the same 76 environment failures as baseline, 16 skipped (no new failure) |
| New tests | **Pass**: 5 two-person scenarios, planner cases, contract rows |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network in the sandbox; no dependency changed |
| Emulator / real Firebase (queries, cost of a big delete) | **Not run** |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.49.zip`, then the checklist above. No index deploy needed.
- Undo: restore `Milvayo-v0.8.48.zip`. Projects created by 0.8.49 stay valid. A project whose delete was half done stays hidden-as-archived with some records marked deleted; run delete again from 0.8.49 to finish it.

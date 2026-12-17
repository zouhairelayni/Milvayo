# Check for 0.8.59: legacy pull guard and emulator tests for the 0.8.53 to 0.8.58 actions

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.
**This release is mostly an emulator run.** Deploy the indexes from 0.8.53, 0.8.57 and 0.8.58 first if you have not: `firebase deploy --only firestore:indexes`.

1. On Termux run `mtest.sh` (app suite and cloud suite with emulators). Send me both results.
2. Expected: the new file `sprint-refs-notes.emulator.test.cjs` runs 5 sub-tests. If any fails, send the failure text: it was written without being run, so the test itself may be wrong, not the app.
3. Old app against a new workspace (only if you still have an old build): its sync should show "Update the app to continue syncing this workspace" instead of an empty workspace.

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-10)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 414 tests, 385 pass, 13 fail, 16 skipped; no new failure against the baseline |
| App suite (`tests/run-all.cjs`) | **Pass**: 1196 tests, 1103 pass, 76 fail, 17 skipped; no new failure against the baseline |
| New and changed tests | **Pass** |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.59.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.58.zip`. Records written stay valid for the previous version.

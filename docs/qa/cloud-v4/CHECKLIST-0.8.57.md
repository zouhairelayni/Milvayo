# Check for 0.8.57: group an empty frame into another frame (nested groups)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.
**Before testing, deploy the new index:** `firebase deploy --only firestore:indexes` (adds `records`: `projectId` + `data.groupId`).

1. On the Canvas, A adds an empty frame and a note, selects both and groups them. B sees the empty frame inside the new frame (about a minute); nothing says "not shared yet".
2. A moves the outer frame: B sees all of it move.
3. A tries to group the outer frame (it holds members) with another object: the app itself refuses.
4. A deletes the outer frame: the empty frame and the note come out of the group (as before).

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-10)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 410 tests, 382 pass, 13 fail; no new failure against the baseline |
| App suite (`tests/run-all.cjs`) | **Pass**: 1192 tests, 1100 pass, 76 fail; no new failure against the baseline |
| New and changed tests | **Pass** |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.57.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.56.zip`. Records written stay valid for the previous version.

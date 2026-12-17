# Check for 0.8.56: move and delete a Canvas comment thread on its own; task field removal checked

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.


1. A adds a comment to a Canvas note. B sees it.
2. A presses undo, then redo, on the Canvas. B sees the comment disappear and come back (about a minute); nothing says "not shared yet".
3. Moving a note does not move its comment: unchanged.
4. A contributor undoing the creation of a comment thread: the removal is refused (manager level) and shows as needs-review on that device.

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-10)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 408 tests, 380 pass, 13 fail; no new failure against the baseline |
| App suite (`tests/run-all.cjs`) | **Pass**: 1190 tests, 1098 pass, 76 fail; no new failure against the baseline |
| New and changed tests | **Pass** |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.56.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.55.zip`. Records written stay valid for the previous version.

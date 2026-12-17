# Check for 0.8.55: delete a comment or a time entry on a card

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.


1. A writes a comment and logs time on a card. B sees both.
2. A deletes the comment and the time entry. B sees them go within about a minute; nothing says "not shared yet".
3. C (contributor) writes a comment; A (manager) deletes it: works. A writes one; C tries to delete it: refused, shown as needs-review on C's device.
4. C deletes C's own comment: works.
5. Delete a whole card that has comments: they go with it (no extra step).

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-10)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 406 tests, 378 pass, 13 fail; no new failure against the baseline |
| App suite (`tests/run-all.cjs`) | **Pass**: 1188 tests, 1096 pass, 76 fail; no new failure against the baseline |
| New and changed tests | **Pass** |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.55.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.54.zip`. Records written stay valid for the previous version.

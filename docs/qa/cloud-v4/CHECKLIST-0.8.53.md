# Check for 0.8.53: a card in a planned sprint (two DIFFERENT accounts; A is a manager, C a contributor)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.
**Before testing, deploy the new index:** `firebase deploy --only firestore:indexes` (adds `records`: `projectId` + `data.sprintId`; it can take a few minutes to build).

1. A creates two planned sprints. Within about a minute B sees both.
2. A puts a card in sprint 1. B sees the card in sprint 1. Nothing says "not shared yet".
3. B moves the card to sprint 2, then takes it out. A sees each step.
4. A creates a new card directly inside a planned sprint (if the app allows it). B sees it there.
5. A deletes a planned sprint that still has cards: the cards leave it first, then the sprint goes. Both devices end equal, nothing waits.
6. Start a sprint (this stays on the device, by design in 0.8.53). Moving a card into or out of that started sprint on A is refused by the cloud and shown as needs-review.
7. C (contributor) puts a card in a planned sprint: allowed as any card edit; a viewer is refused.
8. Phase and release on a card: still only on the device (0.8.58).

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-09)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 400 tests, 372 pass, 13 fail = the same 13 environment failures as the baseline (no new failure) |
| App suite (`tests/run-all.cjs`) | **Pass**: 1090 pass, 76 fail = the same 76 as baseline, 16 skipped (no new failure) |
| New and changed tests | **Pass**: 3 new scenarios; contract and patch tests updated |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Index deploy and emulator tests of 0.8.51 to 0.8.53 | **Not run** here; run `mtest.sh` on Termux after deploying the index |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.53.zip`, deploy the index, then the checklist above.
- Undo: restore `Milvayo-v0.8.52.zip`. Cards already placed in sprints stay valid for 0.8.52 (same record format); the extra index is harmless.

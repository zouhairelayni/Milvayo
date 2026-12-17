# Check for 0.8.54: start and finish a sprint (two DIFFERENT accounts; A is a manager, B a manager or contributor, C a contributor)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices. No index deploy needed beyond the 0.8.53 one.

1. A creates a sprint, puts three cards in it, starts it. Within about a minute B sees the sprint as active, and the burndown chart starts at "3 left of 3".
2. B marks one card Done. A sees the chart drop to 2 left. The cloud, not B's device, wrote that point.
3. A puts a fourth card in the active sprint, then takes it out. The chart total goes 3, 4, 3 on both devices.
4. A creates a new card directly in the active sprint, then deletes it: same, one point each.
5. C (contributor) tries to start a second sprint or finish the active one: refused, shown as needs-review on C's device.
6. A tries to start a second sprint while one is active: refused by the app as before.
7. B finishes the sprint. A sees it as finished; every card in it has no sprint any more; the finished sprint's history and card list stay as they were.
8. Moving a card into the finished sprint is impossible (app refuses).
9. Big sprint: put about 100 cards in a sprint (a test project) and finish it. All cards leave it; the sprint finishes once. A sprint of 500+ cards: start or finish is refused ("too many cards... use the full editor").
10. Compare (Cloud panel) on both devices: sprint records equal.

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-09)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 404 tests, 376 pass, 13 fail = the same 13 environment failures as the baseline (no new failure) |
| App suite (`tests/run-all.cjs`) | **Pass**: 1186 tests, 1094 pass, 76 fail = the same 76 as baseline, 16 skipped (no new failure) |
| New and changed tests | **Pass**: 4 new scenarios; contract and sprint tests updated |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests of 0.8.51 to 0.8.54 | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.54.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.53.zip`. A sprint started or finished through the cloud stays valid for 0.8.53 (same record format; the extra `finishing` marker is only present during a finish).

# Check for 0.8.51: which board and column a card sits in (two DIFFERENT accounts; C is a viewer)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices. No index deploy needed.

1. Make a second Kanban board with 3 columns. A drags a card from the main board to a column of the second board. Within about a minute B sees the card there. Nothing says "not shared yet" or "needs review".
2. B drags the same card to another column of that board. A sees it.
3. A drags the card back to the main board. B sees it.
4. A creates a new card directly inside a column of the second board. B sees it in that column.
5. A removes a column after moving all its cards out: accepted, B sees the column gone.
6. A removes a column that still has cards in it (without moving them): refused as before ("Move the cards out of a column before removing it").
7. A deletes the second board and, in the same edit, moves its cards to the main board: accepted; B sees the cards on the main board and the board gone.
8. While A is moving a card into a column, B removes that column: one of the two is refused, and nothing ends up in a missing column.
9. C (viewer) cannot move a card.
10. Sprint, phase, release and parent on a card: still "not shared yet" (by design in this build).

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-09)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 394 tests, 366 pass, 13 fail = the same 13 environment failures as the baseline (no new failure) |
| App suite (`tests/run-all.cjs`) | **Pass**: 1176 tests, 1084 pass, 76 fail = the same 76 environment failures as baseline, 16 skipped (no new failure) |
| New and changed tests | **Pass**: 2 new scenarios, 1 rewritten scenario, 1 updated field test |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests of 0.8.51 | **Not run** here; run `mtest.sh` on Termux (the emulators work there) |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.51.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.50.zip`. Cards already moved in the cloud stay valid for 0.8.50 (same record format).

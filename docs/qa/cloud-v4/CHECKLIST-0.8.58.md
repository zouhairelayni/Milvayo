# Check for 0.8.58: phase and release on a card

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.
**Before testing, deploy the new indexes:** `firebase deploy --only firestore:indexes` (adds `projectId` + `data.phaseId` and `projectId` + `data.releaseId`).

1. A creates a phase and a release, then sets both on a card. B sees both on the card; nothing says "not shared yet".
2. B changes the release, then clears the phase. A sees each step.
3. A creates a new card with a phase and a release set (if the app allows it). B sees it.
4. A deletes the phase while cards still use it (the app clears the cards in the same edit): the cards lose the phase first, then the phase goes. Both devices end equal.
5. Same for a release.
6. Start a new project from a template whose cards have a phase or a release: all cards should arrive on the other device (before 0.8.58 they were lost; **not tested in the sandbox**, so report what you see).

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-10)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 412 tests, 384 pass, 13 fail; no new failure against the baseline |
| App suite (`tests/run-all.cjs`) | **Pass**: 1194 tests, 1102 pass, 76 fail; no new failure against the baseline |
| New and changed tests | **Pass** |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.58.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.57.zip`. Records written stay valid for the previous version.

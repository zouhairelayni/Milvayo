# Check for 0.8.60: housekeeping: Cloud panel build text

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.


1. Open the Cloud panel: the grey footer line reads `demo-milvayo-083 · build <the version in app.json>`, not "build 0.8.5".
2. Everything else is unchanged from 0.8.59.

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-10)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 414 tests, 385 pass, 13 fail, 16 skipped; no new failure against the baseline |
| App suite (`tests/run-all.cjs`) | **Pass**: 1196 tests, 1103 pass, 76 fail, 17 skipped; no new failure against the baseline |
| New and changed tests | **Pass** |
| JSX syntax check | **Not run**: **Not run**: no Babel in the sandbox; one import and one text node changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.60.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.59.zip`. Records written stay valid for the previous version.

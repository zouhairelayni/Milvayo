# Check for 0.8.50: portfolios and programs (two DIFFERENT accounts, both workspace managers; C is a contributor)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices. No index deploy needed (not run on real Firebase).

1. A creates a portfolio with one project. Within about a minute B sees it. The Cloud screen does NOT say "not shared yet" or "needs review".
2. A creates a program that contains that portfolio. B sees it.
3. A changes the portfolio's objective and B changes its manager at the same time. Afterwards both devices show both changes.
4. A tries to put the same portfolio into a SECOND program: the app refuses ("Portfolio already belongs to another program").
5. C (contributor) creates or edits a portfolio: refused by the cloud and shown as needs review on C's device. This is by design.
6. A deletes the portfolio. B no longer sees it, and the program no longer lists it.
7. A deletes a program. B no longer sees it.
8. A project that is in a portfolio and a program: archive it, then delete it. B opens the app normally, and the portfolio and program no longer list the project. Nothing is waiting or needs review.
9. With 50 portfolios, a 51st is refused.

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-08)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 392 tests, 364 pass, 13 fail = the same 13 environment failures as the baseline (no new failure) |
| App suite (`tests/run-all.cjs`) | **Pass**: 1174 tests, 1082 pass, 76 fail = the same 76 environment failures as baseline, 16 skipped (no new failure) |
| New tests | **Pass**: 5 two-person scenarios, 1 planner case, contract rows |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network in the sandbox; no dependency changed |
| Emulator / real Firebase | **Not run** (the emulator tests cannot run on Termux: missing `@firebase/rules-unit-testing`, `firebase-functions`) |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.50.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.49.zip`. Portfolios and programs saved in the cloud stay valid for 0.8.49 (same record format).

# Check for 0.8.52: project task configuration (two DIFFERENT accounts; A is a manager, C a contributor)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices. No index deploy needed.

1. A adds a custom field (number) and a select field with two options. Within about a minute B sees both. Nothing says "not shared yet".
2. A adds a task type "Bug" and turns the workflow on with two allowed moves. B sees the type and the workflow.
3. B fills in the number field on a task. A sees the value.
4. A removes the number field while a task has a value in it: accepted; the value is gone on both devices.
5. A removes an unused task type: accepted.
6. A tries to remove a task type that tasks use: refused by the app as before.
7. In a test project, make a field required while some task has no value: refused.
8. C (contributor) changes the workflow: refused by the cloud, shown as needs-review on C's device.
9. Automation rules: still only on the device that made them (by design).
10. Large project (about 2,000+ tasks): removing a field gives "too many tasks to check... use the full editor" (by design).

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-12-09)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 397 tests, 369 pass, 13 fail = the same 13 environment failures as the baseline (no new failure) |
| App suite (`tests/run-all.cjs`) | **Pass**: 1179 tests, 1087 pass, 76 fail = the same 76 environment failures as baseline, 16 skipped (no new failure) |
| New and changed tests | **Pass**: 3 new scenarios; planner, contract and not-shared-yet tests updated |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network; no dependency changed |
| Emulator tests of 0.8.51 and 0.8.52 | **Not run** here; run `mtest.sh` on Termux |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.52.zip`, then the checklist above.
- Undo: restore `Milvayo-v0.8.51.zip`. Configuration saved in the cloud stays valid for 0.8.51 (same record format).

# Check for 0.8.48: project settings (two DIFFERENT accounts)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices. Before real Firebase: deploy the new index (`firebase deploy --only firestore:indexes`).

1. A renames the project and changes its description. B changes the goal, the status and the colour at the same time. Within about a minute both devices show ALL of these changes. The Cloud screen does NOT say "not shared yet".
2. A and B rename the project to two different names at the same moment. Afterwards both devices show the same name (one of the two), and nothing is stuck.
3. A switches a project tool on or off (Settings > Tools). B sees it.
4. A edits the project's workflow, task types or custom fields. The Cloud screen says "not shared yet" for it and B does NOT get it. This is by design (later edits of that project wait behind it for now).
5. A project name made only of spaces, or a name or code with spaces at the start or end, is not accepted by the cloud.
6. A contributor (not manager) changes a project setting: works. The same contributor archives the project: refused. A manager archives it: B sees it archived. The manager recovers it: B sees it active.
7. With only ONE active project left, archiving it is refused ("Cannot archive the last active project").
8. Delete a Kanban board that has Power-Ups, view settings or an automation command. B still opens the project normally and the command shows as switched off.

Write down for each step: as described, not as described, or unclear, and what you saw.

## Evidence (sandbox, 2026-11-27)
| Check | Result |
|---|---|
| Cloud suite (`tests/cloud`) | **Pass**: 381 tests, 353 pass, 13 fail = the same 13 environment failures as the 0.8.47 baseline (no new failure) |
| App suite (`tests/run-all.cjs`) | **Pass**: 1163 tests, 1071 pass, 76 fail = the same 76 environment failures as baseline, 16 skipped (no new failure) |
| New tests | **Pass**: 10 two-person scenarios, planner cases, contract rows |
| `pack` output unchanged | **Pass**: identical to 0.8.47 on the sample (648 records) |
| JSX syntax check | **Not run**: no screen or component file was changed |
| `npx expo install --check` | **Not run**: no network in the sandbox; no dependency changed |
| Emulator / Firestore index on real Firebase | **Not run** |
| Device and browser testing | **Not run** |

## Update and undo plan
- Update: replace the project with `Milvayo-v0.8.48.zip`, run `firebase deploy --only firestore:indexes` once (new index kind + projectId), then the checklist above.
- Undo: restore `Milvayo-v0.8.47.zip`. Settings already saved in the cloud stay valid for 0.8.47 (same record format; nothing new is stored). The extra index is harmless to keep.

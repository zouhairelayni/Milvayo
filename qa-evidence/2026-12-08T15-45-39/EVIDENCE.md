# Milvayo test evidence

- Version: 0.8.49
- Date (UTC): 2026-12-08T15:52:34.600Z
- Machine: android arm64, Node v26.14.0
- Build fingerprint (all project files): e9a402f1847778a8 (2020 files, see project-files.txt)

Level: Planner-tested / Server-tested only. These runs do NOT prove anything works on two real devices; that is the separate checklist.

## App and planner tests

- Result: PASSED (exit code 0, 192 s)
- Numbers: 1359 passed, 0 failed, 1374 total
- Full log: app-tests.log

## Cloud emulator tests

- Result: FAILED (exit code 1, 222 s)
- Numbers: 371 passed, 15 failed, 386 total
- Full log: cloud-tests.log
- Failed tests:
  - emulator conversations, organization administration, licenses and staged recovery
  - emulator-backed authorization, incremental sync, recovery and collaboration
  - v4 change feed: full sync, incremental sync, tombstones, ties, access reset and the per-project signal in the emulators
  - per-project change signal rules: read follows project access, nobody but the server can write
  - the global workspace change signal is readable only with unrestricted workspace-wide read access
  - I/O audit: organization creation and billing history use actual emulators
  - I/O audit: group deletion, Canvas geometry and latency probe use Firebase emulators
  - v4 Canvas creates write one document each, enforce the schema and the connector ends in the emulators
  - v4 deleteCanvasObjects removes an object with its connectors and comment anchors in the emulators
  - v4 deleteTask and patchDependencies reach the domain-defined state in the emulator with bounded reads
  - v4 create handlers write one document each, keep canonical state and enforce permissions in the emulators
  - Firebase v4 field patch: one write, protocol guard, stale and duplicate handling in the Functions and Firestore emulators
  - presence rules: per-resource path, access checks, entry lifetime and per-person child events
  - Gate 2 security fixes hold against the real Functions, Firestore and Auth emulators
  - storage rules: members by role, strangers refused, size and type limits
- Probable reason: A file or package is missing (see the log).

## Please also attach (by hand, from the app)

1. Settings > Sync > Diagnostics text (copy) from BOTH devices after the test.
2. Settings > Sync > "Compare with cloud" result from BOTH devices.
3. A screenshot of the sync banner / line if anything looked wrong, with the time you saw it.
4. The checklist with Pass / Fail written next to each line.

# Milvayo test evidence

- Version: 0.8.60
- Date (UTC): 2026-12-10T13:23:18.840Z
- Machine: android arm64, Node v26.14.0
- Build fingerprint (all project files): 5644b6cc9cda2fe1 (2043 files, see project-files.txt)

Level: Planner-tested / Server-tested only. These runs do NOT prove anything works on two real devices; that is the separate checklist.

## App and planner tests

- Result: PASSED (exit code 0, 202 s)
- Numbers: 1386 passed, 0 failed, 1402 total
- Full log: app-tests.log

## Cloud emulator tests

- Result: FAILED (exit code 1, 816 s)
- Numbers: 493 passed, 2 failed, 495 total
- Full log: cloud-tests.log
- Failed tests:
  - F1: an operation ID cannot acknowledge a different edit or another user

## Please also attach (by hand, from the app)

1. Settings > Sync > Diagnostics text (copy) from BOTH devices after the test.
2. Settings > Sync > "Compare with cloud" result from BOTH devices.
3. A screenshot of the sync banner / line if anything looked wrong, with the time you saw it.
4. The checklist with Pass / Fail written next to each line.

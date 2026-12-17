# Milvayo test evidence

- Version: 0.8.49
- Date (UTC): 2026-12-08T16:21:22.042Z
- Machine: android arm64, Node v26.14.0
- Build fingerprint (all project files): 2cba636cea4a8ac9 (2021 files, see project-files.txt)

Level: Planner-tested / Server-tested only. These runs do NOT prove anything works on two real devices; that is the separate checklist.

## App and planner tests

- Result: FAILED (exit code 1, 266 s)
- Numbers: 1358 passed, 1 failed, 1374 total
- Full log: app-tests.log
- Failed tests:
  - every app source parses and every JSX component root has an import or local binding

## Cloud emulator tests

- Result: PASSED (exit code 0, 446 s)
- Numbers: 462 passed, 0 failed, 462 total
- Full log: cloud-tests.log

## Please also attach (by hand, from the app)

1. Settings > Sync > Diagnostics text (copy) from BOTH devices after the test.
2. Settings > Sync > "Compare with cloud" result from BOTH devices.
3. A screenshot of the sync banner / line if anything looked wrong, with the time you saw it.
4. The checklist with Pass / Fail written next to each line.

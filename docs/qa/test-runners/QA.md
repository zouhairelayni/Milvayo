# Independent runner QA — 26 December 2026

Baseline: Milvayo_Spark_Authentication_Candidate.zip, package 0.8.10. No source data, UI, dependency, manifest-version, Git or deployment change. Patch archive contains root-relative files only. Existing qa-evidence.cjs interface now delegates to the new runner; no duplicated old report logic. Existing legacy emulator suite and cost tools remain because they still support legacy code paths. Legacy test discovery is now recursive as well.

| Check | Result |
|---|---|
| Shell and changed Node syntax | PASS |
| Runner self-tests + folder structure | PASS: 12/12 |
| Full app suite through mtest | FAIL: 921 pass / 233 fail / 17 skip (same 233 failures as previous reported baseline; +6 runner tests) |
| Legacy cloud phase | BLOCKED: Firebase CLI unavailable |
| Dedicated Spark phase | BLOCKED: Firebase CLI unavailable |
| Spark-only mode | BLOCKED, exit 2, evidence ZIP produced |
| Offline moctest, 10 samples | PASS: 17 scenarios / 170 samples, provisional budgets |
| Deliberately stricter budget (task-rename reads <= 0) | FAIL as expected, exit 1, operation named and ZIP produced |
| moctest --emulator | BLOCKED, exit 2, offline evidence retained |
| Evidence generation | PASS: independent functional and operation-cost folders and ZIPs |
| Live Firebase, actual TCP/TLS bandwidth, invoiced operations, physical devices | NOT RUN |

Emulator runs are implemented but not verified here because Firebase CLI and project dependencies are unavailable. The optional emulator instrumentation must pass on Termux before treating it as verified. Offline measurements count executed calls made by the existing pilot/controller against SDK doubles; modeled rule reads and production-scale estimates are not measured. See docs/instructions/test-runners.md.

Functional and cost regressions are independent; mtest tests runner mechanics (not the current production operation budgets), moctest checks the candidate budgets. Reported full suite counts are per phase, no double-counting. No tests removed. Rollback and install described in the instructions.

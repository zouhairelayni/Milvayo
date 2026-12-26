# Firebase Spark Termux checkpoint

26 December 2026 · Git branch `work` · package, lockfile and Expo manifest 0.8.10 · Node 24.24.0 · Firebase CLI 15.38.1 · OpenJDK 21.0.13.1. Tested the existing working directory with its in-progress candidate changes. The Spark emulator used `firebase.spark.json`, `demo-milvayo-spark`, and loopback Auth 9198 / Firestore 8189. Legacy tests used their separate demo project.

## Functional results

| Check | Result | Evidence archive under `qa-evidence/functional/` |
| --- | --- | --- |
| Initial `bash mtest.sh` app phase | Fail. 1,406 passed, 2 failed, 18 skipped | `2026-12-26T09-18-13-664Z-3841-cee370.zip` |
| Corrected `bash mtest.sh --skip-cloud` | Pass. 1,408 passed, 0 failed, 18 skipped | `2026-12-26T09-22-47-681Z-9397-1269fc.zip` |
| Initial MTEST legacy emulator phase | Pass. 511 passed, 0 failed, 2 Spark-only tests intentionally skipped | `2026-12-26T09-18-13-664Z-3841-cee370.zip` |
| Initial MTEST Spark emulator phase | Pass. 2 passed, 0 failed, 0 skipped | `2026-12-26T09-18-13-664Z-3841-cee370.zip` |
| Expanded Auth regression, `bash mtest.sh --spark-only` | Pass. 2 passed, 0 failed, 0 skipped. Verified fresh resend code, token claim, password reset, logout and scope across account changes | `2026-12-26T09-27-56-356Z-13733-36fb5c.zip` |
| Post-Auth-change app regression, `bash mtest.sh --skip-cloud` | Pass. 1,408 passed, 0 failed, 18 skipped | `2026-12-26T09-28-09-724Z-13874-95a788.zip` |
| Runner and folder structure self-tests | Pass. 12 passed, 0 failed | `node --test tests/app/qa-runners.test.cjs tests/app/folder-structure.test.cjs` |
| Budget failure control | Pass. Temporary budget of zero rename reads rejected the observed one read, returned 1 and wrote evidence | `qa-evidence/operation-cost/2026-12-26T09-19-47-153Z-6491-358051.zip` |
| JSX and CommonJS syntax | Pass. Parsed changed candidate App, Workspace, SparkAccount and uiControls with Babel, and checked the changed test files with Node | Local source checks |
| `npx expo install --check` | Fail. Online check recommends ten newer Expo SDK 58 package versions. Offline check passed with Expo's offline validation warning | Local dependency checks |
| Metro Web and Android bundles | Pass. HTTP 200 for both platforms. React Native DevTools installer reported an arm64 lookup error, then Metro served both bundles | Loopback `npx expo start`, Web 1,372 modules and Android 1,794 modules |
| Web/PWA in a browser, Expo Go and Fast Refresh, physical-device account persistence, real email and Google provider | Not run | Emulator evidence covers API behavior only |

The historical 233 failures did not reproduce with the installed Termux dependencies. The two current failures were Workspace screen tests that could not load the new child component in their isolated harness. The fix adds the missing stub and preserves the history and automation assertions. The initial full runner hashes source when it writes its summary, so it picked up that fix during the later emulator phases. The initial app-phase source inventory was captured before the fix and is included in the initial archive's `initial-source/project-files.txt`. The corrected app run has its own evidence. Counts overlap across suites and should not be added.

## Operations

Offline MOCTEST passed 170 samples across 17 scenarios. Emulator MOCTEST passed 110 additional samples across 11 scenarios. Evidence under `qa-evidence/operation-cost/` is `2026-12-26T09-18-13-718Z-3843-3c0015.zip` and `2026-12-26T09-27-07-824Z-13526-4431e2.zip`. The post-test-change offline cost rerun passed all 170 samples again in `2026-12-26T09-28-09-718Z-13879-3368dc.zip`. The independent offline Auth cases observed zero Firestore SDK reads, writes and deletes. Account UI and controller use Firebase Auth as the identity store.

In the demo emulator, a task rename used one measured SDK document read and one committed write, with zero deletes and retries across ten samples. Median was 93.0 ms and p95/p99 were both 131.1 ms with this small sample. Maximum instrumented JSON was 157 bytes up and 290 down. Exact replay used one read and zero writes. Opening and reopening a listener emitted snapshots separately from explicit SDK document reads. No natural contention occurred in this run. The offline forced retry exercised two reads and one committed write.

Rule-dependent reads, index scans and billed operations were unmeasured. Application JSON sizes exclude TCP/TLS and other protocol overhead. The 100,000-daily-user example is an estimate at two edits and one five-document open per user per day, with one watcher per edit. It projects 1.6 million reads and 200,000 writes per day, including 700,000 modeled dependent reads, plus 13.824 GB/month of payload proxy. Those assumptions exceed Spark quotas and provide no production scalability measurement. Real contention, concurrency, bandwidth and quota-exhaustion recovery remain open.

## Decisions and rollback

Use the narrow Spark pilot for emulator verification. Broader collaboration still requires project/account-scoped cache and journal wiring, rule-enforced invitation acceptance, and proof of supported sync/recovery before any legacy removal. Keep native Google disabled in Expo Go. Expo's supported native Google libraries require custom native code, a signed development build and platform OAuth configuration. A Firebase credential can consume the resulting Google ID token without a custom backend. [Expo Google authentication](https://docs.expo.dev/guides/google-authentication/) · [Firebase Google provider](https://firebase.google.com/docs/auth/web/google-signin)

Modified `tests/helpers/screen-harness.cjs` and `tests/cloud/spark-auth.emulator.test.cjs`. Added this report and [the 73-action migration inventory](LEGACY-ACTIONS.md). Updated the roadmap, cumulative changelog and runner instructions. No files removed. Roll back by reverting these test and documentation edits individually. No data or manifest migration is required. Evidence ZIPs are generated by the runners and excluded from Git.

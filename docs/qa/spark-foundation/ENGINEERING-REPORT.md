# Spark foundation candidate — engineering QA

Date: 26 December 2026. Source archive SHA-256 a05d1e830747d9a1921b50b854b3b75b7eb54cea9ce30ab2a3f9593224b69889.

**Status: partial migration foundation only. NOT READY FOR PRODUCTION.** No existing runtime source, Firebase config, existing rules, versions, user data or UI routes were changed. No Git actions, paid services, deployment, or cloud project creation. The archive has package/app/lock 0.8.10 and earlier cumulative changelog up to 0.8.61; the source identity discrepancy remains unresolved; retain synchronized existing versions rather than falsely assigning a release number. The new candidate is recorded as unreleased in the existing changelog.

| Test | Status | Evidence |
|---|---|---|
| Untouched source npm test | FAIL | 1,147 tests; 899 pass / 233 fail / 15 skip |
| Candidate npm test | FAIL (environment baseline unchanged) | 1,156 tests; 907 pass / 233 fail / 16 skip; identical failed-test entries before/after |
| New focused tests | PASS | 8 new unit/fake-SDK/recovery tests pass |
| Folder-structure tests | PASS | 6 tests pass |
| Firestore rule emulator | NOT RUN | 1 new test skipped; Firebase CLI/emulator/dependencies not present |
| New CJS syntax + configuration JSON parse | PASS | node --check; JSON.parse |
| Existing full app JSX/Expo dependency checks | NOT RUN | missing dependencies; no JSX edited |
| Web / Expo Go / Android APK | NOT RUN | no runtime test; no UI changed |
| Real 100k concurrency / latency and actual quota | NOT RUN | no live cloud load test; cost model is theoretical |

Missing dependency errors observed on baseline and candidate: js-sha256, @babel/core, react, @babel/parser, fflate. Do not interpret identical failing baseline as a green suite. Tests do not prove candidate Firestore rules compile, real SDK transactions, app synchronization or production security. Existing archived source does not include installed node_modules; user must run full suite in their installed Termux checkout.

Before adoption: follow docs/instructions/spark-foundation.md with a disposable clone; confirm actual latest work branch and version, execute emulator rules checks and full suite. No production deployment. Pilot contains narrow title/priority edits only; no automatic invitations, wider task/Canvas operations, full project imports, real Auth persistence or live UI integration. Do not use candidate schema with real user data. Review architecture and complete remaining stages in ARCHITECTURE.md.

Rollback: this is an additive isolated candidate. Remove new spark files and documentation/changelog entry or restore original archive. No existing storage migration or backend change has occurred; existing user app remains on prior code path. Never overwrite signing files or node_modules through destructive install; compare on a disposable copy.

# Spark Authentication candidate — QA and remaining gates (26 Dec 2026)

Baseline: saved Milvayo_Spark_Foundation_Candidate.zip (0.8.10 manifests; cumulative changelog through 0.8.61 plus unreleased foundation). Kept all three manifest versions synchronized and unchanged: an unreleased source candidate, not a numbered release. No Git commit, merge, push or Firebase deployment.

## Implementation
- Real Firebase JS Auth API: createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, sendEmailVerification, reload/getIdToken(true), sendPasswordResetEmail, signOut, onIdTokenChanged.
- Platform adapters: initializeAuth with React Native AsyncStorage or web browser local persistence, Firebase Google popup on web. Native Google blocked until compatible native integration and QA. No new dependencies.
- Dedicated project config requires explicit Milvayo project or dedicated demo emulator. No cloud operation without config; local app still loads.
- Existing local workspace and backup formats untouched, no user-document read or write. Account operation cost: zero Firestore reads/writes/deletes by construction, not a measurement of Firebase Auth quotas. No auth-driven project sync/import. Future cloud cache scope must use dedicated project+UID; guarded handles expire at account change. No claim of encrypted local device storage or private guest partitions.
- Spark pilot rules require email_verified; legacy test-only emulator remains separate because it still implements existing collaboration features. No replaced legacy account code is dead yet; do not delete working features before Spark parity, then remove the old engine rather than leave duplicates.

## Results
| Check | Result |
|---|---|
| Focused Auth controller tests | PASS, 8/8 |
| Focused combined regression set | PASS, 28 passed, 0 failed, 1 skipped (Auth emulator) |
| Full npm test | 915 passed / 233 failed / 17 skipped (1165 total); same 233 failures as the reported foundation baseline (907 passed / 233 failed / 16 skipped). +8 passes, +1 emulator skip. |
| Changed JS/JSX parser check | PASS, 7 files using runtime Babel parser |
| CommonJS syntax check | PASS |
| npx expo install --check | NOT RUN successfully: Expo absent, npm registry unavailable and cache empty (ENOTCACHED) |
| Auth emulator end-to-end | NOT RUN: Firebase CLI / emulator unavailable |
| Spark rules emulator | NOT RUN: same blocker; new unverified-user cases authored |
| Web/PWA real Google, native Android/iOS signup, restart persistence, real verification/reset e-mail, device UI | NOT RUN: runtime/dependencies/config and device access unavailable |
| Native Google | NOT IMPLEMENTED |
| Cloud project cache/outbox, membership & invitation wiring | NOT IMPLEMENTED; existing Spark pilot transport remains emulator-only |

Auth and rules emulator test command and manual setup: docs/instructions/spark-auth.md. Confirm that accounts A/B cannot obtain one another's cloud data when the shared project transport is eventually integrated; no claim that this candidate tests that yet. Verify live Firebase Auth quotas and authorized domains before rollout. Retain the original candidate ZIP for rollback. Keep source-only changes isolated until Termux/device acceptance.

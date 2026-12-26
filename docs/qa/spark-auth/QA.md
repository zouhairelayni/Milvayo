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

## Stage B automated verification and device acceptance

The installed SDK 58 patch set passed the online Expo dependency check. Auth emulator coverage now uses the Firebase SDK's React Native persistence implementation with a test storage fixture. It verifies restoration after SDK reinitialization, durable logout, stale account scope rejection and a different scope after account switching. The emulator's Google credential path produced a Google provider token for a synthetic identity. [Firebase Auth emulator testing](https://firebase.google.com/docs/emulator-suite/connect_auth)

| Device acceptance | Status |
| --- | --- |
| Android and iOS physical app restart, offline local workspace, session restore, logout and restart, then switch accounts | Not run |
| Web/PWA browser reload, persistence across tabs, popup success and cancellation, and repeat sign-out/sign-in | Not run |
| Actual email verification and password reset delivery and hosted handler on the phone | Not run |
| Real Google account consent, Firebase authorized domains and popup behavior | Not run |
| Native Google in Expo Go | Unsupported |
| Native Google on a signed custom client | Not implemented. Requires native SDK and platform OAuth configuration |

Stage B evidence lives under `qa-evidence/`. The focused emulator run `functional/2026-12-26T09-44-04-721Z-19218-6d8b3e.zip` passed all three tests. Offline cost coverage passed 170 samples in `operation-cost/2026-12-26T09-44-30-047Z-19440-f9b58a.zip`. The cost runner with emulators passed 170 offline and 110 emulator samples in `operation-cost/2026-12-26T09-44-34-584Z-19623-8089db.zip`, with the Stage A budgets intact.

The Stage B full MTEST run recorded 1,408 app passes and 511 legacy emulator passes with zero failures in those phases. Its final Spark phase reported an occupied port because an isolated candidate test overlapped the transition. The same Stage B fingerprint passed all three Spark tests in the focused MTEST archive above. The full-run partial archive is `functional/2026-12-26T09-44-30-005Z-19434-774e34.zip`.

SDK alignment resolved `expo@58.1.5`, `@expo/metro-runtime@58.0.19`, `expo-crypto@58.0.9`, `expo-document-picker@58.0.5`, `expo-file-system@58.0.18`, `expo-font@58.0.12`, `expo-sharing@58.0.25`, `expo-status-bar@58.0.6`, `react-native@0.88.2` and `react-native-worklets@0.13.3`. The installed versions match the lockfile. The Stage A commit predates these manifest changes. Roll back the dependency and Metro changes together if restoring the older SDK patch set.

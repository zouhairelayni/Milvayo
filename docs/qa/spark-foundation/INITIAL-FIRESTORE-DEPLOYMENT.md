# Initial Spark Firestore deployment

Deployed 26 December 2026 to Firebase project `milvayo`. The default Firestore database is Standard in `us-east1`. Cloud Billing reported disabled before and after deployment. Firebase listed the Web app and the Android app registered for `com.milvayo.projects`. The Authentication configuration showed email/password, Google and Apple enabled. App Check showed the Web reCAPTCHA providers and Android Play Integrity registered, with Firestore and Authentication enforcement both `UNENFORCED`. No debug credentials were read or printed.

## Deploy and verification

- Deployed the rules and indexes from checkpoint `ace80ef` using `firebase.spark.json` and the two Firestore-only deploy selectors. The default Firebase config and legacy Cloud Functions were outside the deploy scope.
- Verified the active release `projects/milvayo/rulesets/521c8e2a-2309-4b13-83ad-1e39a72f3756`. Its source exactly matched `spark.firestore.rules`, SHA-256 `ccfc8678a45dd3e48c97c8737a87e3a59e648af1f1c5053187eb4415e53c73bf`.
- Verified all 11 field index exemptions. The collection-scoped notes composite index reached `READY` after provisioning. All 12 index operations, including the exemptions, reported `SUCCESSFUL`.
- Full pre-deployment MTEST passed with 1,411 app, 514 legacy emulator and 5 Spark emulator tests passed. No failures. Archive `qa-evidence/functional/2026-12-26T14-20-27-512Z-18350-22d840.zip`.
- Offline MOCTEST passed 170 samples, and emulator MOCTEST passed 230 additional samples. All budgets passed. Archives `qa-evidence/operation-cost/2026-12-26T14-20-27-561Z-18352-9dc44b.zip` and `qa-evidence/operation-cost/2026-12-26T14-20-47-191Z-18990-b6ac3f.zip`.
- Live device sign-in, App Check attestation, and application data reads/writes were **Not run**. The app's Spark collaboration UI remains scoped to the demo emulator.

There was no previously published Firestore rules release or custom index configuration. For a future authorized rollback, restore the initial deny-all client policy with an explicit Firestore-rules-only deployment. Preserve any stored data and leave indexes available until dependent queries are reviewed. The Git rollback checkpoints remain available on `work`.

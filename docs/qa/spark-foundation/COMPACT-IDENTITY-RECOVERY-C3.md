# C3 compact attempt identity and recovery

The application publication coordinator uses the existing account-scoped storage and writer lease. The compact binding has its own versioned key under the original project ID. It records protocol, source ID, cloud attempt ID, private stage ID, archive checksum, typed migration checksum, initial commitment and verified-stage readiness. It is persisted before the session exposes any reservation or append operation. The protocol-2 pointer and its alias keep their original format.

A resumed attempt reconstructs the exact proof from the checksum-verified private stage. Server progress must match the source, owner, cloud ID, digest, commitment, row count and expected cursor. For reattachment by cloud ID, a fresh owner inspection gives the expected import identity and the original archive supplies the records. The client never fills in missing archive records from an incomplete publication. An explicit new attempt may replace a local binding after an authoritative check of the previous cloud tombstone.

Remote inspection, owner cancellation and verified export still accept the cloud ID independently of a local stage. Published snapshots remain immutable. The normal application omits compact write capability and checked-in Rules keep the same disabled flag. The emulator suite runs the application coordinator against the disposable demo with private staging storage persisted across closed and reopened sessions. Interactive restart and reinstall on a real device are **Not run**.

## Scope and rollback

Application changes are confined to Spark publication staging, client wiring and authoritative progress checks. Rules, indexes, budget definitions and legacy handlers have no changes. Reverting this application patch restores A0–A2 behavior. Keep both existing local storage formats and any verified backups when rolling back. No Firestore cleanup is part of the rollback.

## Verification

- Expo dependency compatibility and JavaScript syntax passed.
- Metro produced Web and Android bundles. Headless Chromium rendered the guest workspace, dismissed onboarding and opened Tasks. Metro reproduced the existing ARM64 DevTools installation warning.
- The 89-budget file matches the approved checkpoint byte for byte. The 70 original ceiling objects also match the `892c191` baseline.
- A separate two-process probe used the application staging code with disk-backed storage. The first process exited before reservation or lease close. The second regenerated the same cloud ID and commitment from persistent state without calling the ID generator. The probe and outputs are in the functional evidence directory.
- Binding reconstruction uses local storage only. Explicit reattachment and replacement first inspect one owner-authorized project root. The existing checkpoint transaction verifies the computed cursor using the root document it already read.

The first full run passed the application and legacy suites. The Spark directory test failed because its account also owned a tombstone created by the new recovery test. The recovery fixture now has a dedicated emulator account, preserving the directory assertion and all security checks.
A subsequent run stopped after the repository-wide file audit flagged the saved probe’s executable suffix inside the evidence directory. The probe is now preserved as text and all six focused file-audit checks passed. No test expectations were changed.

MOCTEST passed 170 offline and 612 emulator samples across 89 budgets. The raw archives are `2026-12-27T14-58-35-666Z-6930-8433f6.zip` and `2026-12-27T14-59-06-763Z-31923-9d8753.zip` in `qa-evidence/operation-cost/`. The 1,000-record scenario used 1,336 SDK reads and 1,336 writes, with zero listeners. The corresponding verified export used 1,002 SDK reads and zero writes. The existing shared-screen peak remained one active listener. SDK counts and serialized JSON sizes are emulator observations. They cannot establish billed operations, wire bandwidth or production capacity.

The current fingerprints are `7ca8d0e9e8cb8fb65ce701d4cef6b250a5a664c4383d95d740d59e4f44f16fab` and `2ea09a65dc9188f077e124deec14a66ea92ae9e3e52fb8fdef1f4f416e37951f`. Both cost archives were checked against a freshly generated inventory.

Full MTEST passed with 1,431 application, 530 legacy emulator and 12 Spark emulator tests. There were zero failures, 25 application skips, nine legacy skips and zero Spark skips. The verified archive is `qa-evidence/functional/2026-12-27T15-00-55-780Z-9473-f56796.zip`. It contains the verified reverse patch `C3-identity-reverse.patch`, SHA-256 `05b11928e8376d90848a729f854c7900f9e6b5a7c67ca074d49342129020ff33`.

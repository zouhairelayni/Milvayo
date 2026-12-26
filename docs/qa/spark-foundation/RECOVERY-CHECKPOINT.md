# Spark journal recovery and project discovery checkpoint

This slice advances `directoryV4`, `createTask`, the existing narrow `patch` and the relevant task subset of `pullV4`. Project discovery uses a bounded, server-only membership query. It adds no global feed, project counter or traffic on startup. Opening a task page retains the existing foreground listener and role rules.

## Recovery contract

- Offline task creation persists its task ID, mutation ID, title and priority before sending. An exact replay returns the existing acknowledgment while the original payload remains provable. If subsequent edits obscure that proof, the queue retains the operation for review.
- Review fetches one server-confirmed copy of the affected task. The account can discard the exact queued operation locally or apply a fresh edit from the reviewed field values. A newer shared change to the same field blocks the replacement again. Unrelated fields still merge. The original remains on disk if replacement cannot be saved.
- Browser clients acquire the existing same-origin Web Locks writer lease before reading a Spark journal, with a key scoped to the Firebase project, account and Milvayo project. A browser without this API cannot open the demo journal. Native clients retain the in-process lease. Logout closes the account session, stops the listener and waits for outstanding work before releasing the lease.
- Existing local projects and local backups use their existing storage format. Cool-start offline task snapshots, full cloud project projection, and dependency or Canvas parity remain open. Creation adds a new queued intent kind to the existing journal. Before rolling back, finish or securely retain the new creation rows in the current version. An older client cannot replay that new kind.

## Checks

- The Spark emulator tests cover authorized discovery, cursor paging, access removal, rejection of unverified and broad queries, a conflicting write after review, and queued creation resumed after reopening the journal.
- Focused unit tests verify local writer arbitration, replacement failure that leaves disk state unchanged and a lost create acknowledgment replaying the same task and mutation IDs.
- Web and Android Metro bundles returned HTTP 200. React Native DevTools reported its existing arm64 installer error. Browser, Expo Go, Fast Refresh and physical-device tests were **Not run**. Real email delivery, Google OAuth popup consent and native Google remain outside the verified scope.

## Operation costs

Existing budgets remain byte-for-byte equivalent at the metric level. The added demo measurement for a membership page with one returned document uses one SDK read and zero writes/deletes. A conflict preview uses one SDK read and zero writes/deletes. Local replacement or discard alone uses zero Firestore operations. Sending a resolved edit or queued creation uses the original task transaction cost budgets. Rule-dependent reads and minimum billing for empty queries are distinct from measured SDK documents. Billed operations, wire bytes and production capacity were not measured.

## Rollback and source

Verified predecessor `6f43993`. Stage A rollback checkpoint `fc24277` is also preserved. Keep workspace backups and Spark journals. Do not send an unresolved creation row with the older checkpoint.

Modified the Spark model, outbox, transport, sync session and client, the Spark collaboration screen, cost scenarios and budgets, Spark unit/emulator tests, the roadmap and changelog. Added the [UI audit](RECOVERY-UI-AUDIT.md) and this report. Removed no files.

## Evidence

- Spark-only MTEST passed all 4 checks. Archive `qa-evidence/functional/2026-12-26T10-13-38-580Z-7303-c5f331.zip`.
- Offline MOCTEST passed 170 samples. Archive `qa-evidence/operation-cost/2026-12-26T10-13-54-121Z-7606-c19a3a.zip`.
- Emulator MOCTEST added 180 emulator samples, passing all candidate budgets. Archive `qa-evidence/operation-cost/2026-12-26T10-14-18-290Z-8299-98e22d.zip`.
- Online Expo dependency check passed. Metro served 1,378 Web modules and 1,803 Android modules. Syntax and focused local writer and Spark outbox tests passed.
- Full MTEST passed with zero failures: 1,410 app tests, 513 legacy emulator tests and 4 Spark emulator tests. The app and legacy phases had 20 and 4 intentionally skipped emulator tests respectively. Archive `qa-evidence/functional/2026-12-26T10-13-54-117Z-7607-b402d5.zip`. Both cost reports share this source fingerprint.

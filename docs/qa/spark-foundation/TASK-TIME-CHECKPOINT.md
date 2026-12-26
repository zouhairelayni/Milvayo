# Spark shared time-entry checkpoint

The Spark emulator transport now accepts a verified editor's own time entries under `sparkProjects/{projectId}/tasks/{taskId}/timeEntries/{entryId}`. Owners and managers can set hourly rates at `sparkProjects/{projectId}/timeRates/{uid}`. Each entry records a UTC epoch day, hundredths of an hour, integer rate cents captured at commit, a bounded note and a server timestamp. The existing legacy action remains in use for named-resource time, normal workspace editing and historical import. [Legacy action inventory](LEGACY-ACTIONS.md)

## Authorization and recovery

- The rules require an active project membership and an existing parent task on create. Owners, managers and contributors can append time for their own verified UID. Project members can read the charged rate on logged entries. Direct rate lookups are limited to the rate owner and project managers or owners.
- The rules compare the entry's rate to its authorized rate record, or to zero when the rate is absent. Time and rate writes leave the parent task and project unchanged. Time entries are immutable and hard deletes are disabled.
- The outbox retains the ID, reporting day, duration and note before sending. On reconnect a matching record acknowledges the queued operation without another write, even after the hourly rate changes. A reused ID with different input is retained for explicit review. A first successful write uses the rate current at commit. Rate administration is an online compare-and-set operation.
- Pages are task-scoped and limited to 100 entries, ordered by creation timestamp and document ID. Listing is on demand. There are no time listeners or automatic rereads after a write.
- Read permissions and immutable historical rates assume members are authorized to see shared labor costs. Private rates per role, delegated time entry, correction records and local projection require separate design and acceptance. A removed member's historical rate and entries remain in the project.
- Linked-record deletion still needs rules for task and Canvas tombstones, connector endpoints, stale queued writes, dependency cycles and historical references. Project migration needs lossless mapping of attachments, protected records and historical actors, plus a checksum-verified staged publication path. No legacy code is eligible for removal based on verified transport behavior alone.

## Cost evidence

| Emulator scenario | SDK reads | Committed writes | Deletes | Retries | JSON bytes up/down, max | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Update member rate | 1 | 1 | 0 | 0 | 14/0 | 48.505 |
| Append time | 2 | 1 | 0 | 0 | 134/14 | 97.077 |
| Replay exact time draft | 1 | 0 | 0 | 0 | 0/180 | 46.394 |
| Read one-entry page | 1 | 0 | 0 | 0 | 0/180 | 50.953 |

Rules dependencies are estimates. Each standalone rate write, entry read or page query references the project ACL once as a distinct document. Appending references the project ACL and parent task and probes the rate document in the write rule, in addition to the entry and rate reads made by the SDK. Request boundaries and caching can affect authorization billing. Emulator counts and JSON sizes are SDK instrumentation. [Firestore billing and rules-dependent reads](https://firebase.google.com/docs/firestore/pricing#cloud_firestore_security_rules) Live billing, wire bandwidth, index read costs and production contention were not measured.

Four new cost scenarios passed ten times each. All 41 previous budgets in `3a713e4` passed, including the original 40 and the previous owner invitation page budget. MOCTEST passed 170 offline samples. MOCTEST emulator passed 170 offline and 280 emulator samples. Archives are under `qa-evidence/operation-cost/` as `2026-12-26T16-57-49-899Z-29653-83ac20.zip` and `2026-12-26T16-57-49-815Z-29649-fc6e15.zip` respectively.

## Acceptance and rollback

- Full MTEST passed with zero failures: 1,414 app tests, 517 legacy emulator tests and 7 Spark emulator tests. There were 23 app skips, 7 legacy skips and zero Spark skips. Archive `qa-evidence/functional/2026-12-26T16-57-44-883Z-29265-ec797e.zip`. The full MTEST and both MOCTEST reports match source fingerprint `1924c0566cafece8cce108d18740df181bc2cf94cfb11760cee536ba872bf00d`.
- Focused Spark MTEST passed 7/7, including direct rate forgery and viewer denials, missing task enforcement, ignored lost acknowledgement, immutable history, bounded paging, access revocation and no shared metadata writes. Archive `qa-evidence/functional/2026-12-26T16-58-42-968Z-31199-5ddc83.zip`.
- Expo dependency alignment passed. Metro successfully served Web and Android bundles on Termux. React Native DevTools reported a Termux ARM64 setup error, independent of Metro bundle serving. Browser interaction, Fast Refresh and Expo Go acceptance were **Not run**.
- Android signing requirements are in the [App Check guide](../../instructions/spark-app-check.md). Signed native APK, real Web and Android attestation, Google and Apple consent, and real email delivery were **Not run**. The registered Android app returned no certificate fingerprints in the read-only Firebase check. Native Google integration remains open.
- Preserve `3a713e4` and all earlier checkpoint commits. A revert should retain queued journal data and time records. Older clients cannot submit new time intents. If the rule change needs rollback, release the prior Spark rules from `3a713e4` to stop access to the new paths. Retain the data and use the approved Firestore-only release procedure. Local-only projects and backup formats need no migration.

## Live Firestore verification

The scoped Firebase CLI release (version 16.0.1, `firebase.spark.json`, `firestore:rules,firestore:indexes`) passed compilation and deployed to `milvayo`. Read-only verification confirmed the active source bytes match the tested rules, six field exemptions are active, and the existing notes composite is READY. The database remains Standard in `us-east1`. Cloud Billing reports disabled and both Authentication and Firestore report App Check UNENFORCED.

- Active ruleset `projects/milvayo/rulesets/aa6919a9-fa75-4aad-bd02-d8a4836459e8`
- Rules SHA-256 `9fd2d690e9001309df27e3f5a3bd224a3bec62de85fb753fcfdbffded916f3d7`
- Index configuration SHA-256 `4b98ed7a0d883e6359b8eb3323d37bf1f5b44814daa7bc435678f0467102bcaa`

Live verification checked configuration and source only. Application collaboration still uses the isolated demo transport.

## Files

Added `src/cloud/spark/taskTime.cjs`, `tests/cloud/spark-time.emulator.test.cjs` and this report. Updated the Spark transport, task session, outbox, rules and indexes, MOCTEST scenarios and budgets, the roadmap, legacy action inventory, App Check guide and cumulative changelog. No files were removed.

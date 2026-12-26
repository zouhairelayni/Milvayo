# Spark collaboration demo checkpoint

The verified emulator account can open a demo project, create and edit narrow task records, send or accept email-bound invitation links, and manage roles. This checkpoint implements the corresponding subset of the [legacy action inventory](LEGACY-ACTIONS.md). It uses the dedicated Spark demo Auth and Firestore emulators. Device acceptance and general collaboration parity are open.

## Decisions and data compatibility

- Reuse the existing bounded project ACL and independent task documents. Only membership changes update the project ACL. Task edits use the existing field-base transaction and leave the project root untouched. The 32-member cap remains in effect.
- Invitation IDs contain 32 cryptographically random bytes. The client issues 24-hour links and shares them through the OS. The token stays in the URL fragment. Configure `EXPO_PUBLIC_MILVAYO_INVITE_URL` with the exact HTTPS origin and path recipients use. For the demo, paste the received link into the account panel to accept; automatic deep-link routing has not been enabled.
- The invitation document is visible to its verified email recipient by ID or to the project owner. A private claim and the membership change commit with invitation consumption in one transaction. The rules validate the exact recipient role addition, expiry, ownership, consumed state and project path. The invitation record doubles as the replay result. A duplicate reports the earlier acceptance and cannot reinstate revoked access.
- Member removal increments the invitation epoch and invalidates all earlier pending links for that project. This avoids a per-recipient revocation index and ensures that an older pending link cannot undo revocation. Reissue affected invitations after removing a member. Older project documents without the optional epoch behave as epoch zero.
- The task sync session isolates the journal by Firebase project, user and Milvayo project. It holds one in-process outbox lease per scope. Closing the session stops its listener and waits for in-flight operations. It ignores cached and unconfirmed Firestore snapshots. Local task intents survive failed requests, and ambiguous acknowledgments enter review using the existing journal. Cross-process or multi-tab writer arbitration and a review resolution UI remain open. Creation and invitation administration are online actions. The current panel displays the last prepared invitation and there is no automatic expiration cleanup or owner quota enforcement.
- Demo tasks and local workspaces stay separate. This checkpoint does not upload or migrate existing local projects, and does not replace their local backup format. Deletion and restore, dependency graphs, Canvas, planning, governance, large project imports and full application projection are still gated. Legacy emulator code stays for parity testing.

## Verification scope

The rules emulator exercised matching verified recipients, mismatched and unverified accounts, standalone invitation consumption, single-use replay, expired and revoked invitations, role enforcement, ownership, and old invitation invalidation after access removal. The direct sync test verified two accounts using separate journals, retained drafts after scope closure, merging independent task fields, paged reads, and no project metadata update during task edits.

A separate disposable smoke run connected the real Firebase Auth and Firestore SDKs to loopback emulators. It verified that a signed-in Google emulator identity could read a task only after accepting its own invitation, a different identity on the same SDK app was denied, and the original identity was denied after revocation. The smoke run used dedicated alternate test ports and never connected to live Firebase.

## Operation budgets

| Operation | SDK reads | Committed writes | Deletes |
| --- | ---: | ---: | ---: |
| Send invitation | 2 | 1 | 0 |
| Accept invitation | 1 | 3 | 0 |
| Replay acceptance | 1 | 0 | 0 |
| Revoke invitation | 1 | 1 | 0 |
| Remove member | 1 | 1 | 0 |
| Rename task | 1 | 1 | 0 |

The atomic accept uses three writes for membership, invitation state and its private claim. The rule source for acceptance references five path/state pairs: the invitation and project before and after the commit, plus the claim after the commit. This is a source-level estimate. Rule evaluation caching and billed reads were not measured. Wire bytes, billed operations, production throughput and 100,000-user capacity were not measured. Existing cost limits were retained.

## Device acceptance

Not run. On a configured emulator build, verify Settings → Milvayo account → Open Spark demo with two verified users. Create a project, share a link through the OS, paste and accept as the intended account, and exercise role change and removal. Rename a task while offline, reconnect and retry, then verify the second client sees the result. Verify the local workspace still opens, edits and exports offline. Check both Web/PWA and Android and capture bundle/Fast Refresh results separately from emulator tests.

## Rollback

Revert the uncommitted collaboration source, rules, test budgets and documentation as a patch. Preserve local workspaces and scoped journals. Use a fresh demo emulator database when rolling back the rules, since an epoch-bearing project may be rejected by the older schema. This checkpoint did not alter live Firebase or production data.

## Evidence and files

- Full MTEST passed. App phase 1,408 passed and 20 emulator-only skips. Legacy phase 511 passed and 4 Spark-only skips. Spark phase 4 passed and zero skips. All three phases had zero failures. Evidence `qa-evidence/functional/2026-12-26T09-54-59-264Z-27782-222827.zip`.

- Spark-only MTEST passed 4 tests with zero skips. Evidence `qa-evidence/functional/2026-12-26T09-54-34-887Z-27499-354550.zip`. The earlier focused attempt found an acceptance race. The retry now confirms the exact invitation and accepting UID from the server before returning a duplicate.
- Final-tree MOCTEST and emulator MOCTEST passed using the same fingerprint as the full MTEST report. Evidence `qa-evidence/operation-cost/2026-12-26T10-06-30-389Z-2907-85356b.zip` and `qa-evidence/operation-cost/2026-12-26T10-06-30-379Z-2911-b2b346.zip`. Both retained the operation budgets.
- Offline MOCTEST passed 170 samples. Evidence `qa-evidence/operation-cost/2026-12-26T09-54-59-818Z-27781-6e616f.zip`.
- MOCTEST with emulators passed 170 offline and 160 emulator samples. Evidence `qa-evidence/operation-cost/2026-12-26T09-55-06-752Z-27970-ee255a.zip`. All existing and new budgets passed. Rename stayed at 1 SDK read and 1 write. Invitation acceptance used up to 330 bytes up and 190 bytes down in instrumented application JSON. Acceptance latency was 100.5 ms median and 398.3 ms p95/p99 with ten samples per scenario on this Termux device. The suite ran alongside build/test activity. These latency values are emulator observations and are outside the operation budget.
- Online Expo dependency check, JSX parsing and runner self-tests passed. Initial SDK 58.1 Metro builds failed because its nested runtime was filtered out. The targeted Metro exclusion exception restored the Web (1,378 modules) and Android (1,803 modules) loopback bundles. React Native DevTools installation still reports its arm64 lookup error on Termux. Browser, Expo Go and Fast Refresh acceptance were not run. [Metro resolver configuration](https://metrobundler.dev/docs/configuration/) All three app manifests still report 0.8.10.

Added `src/cloud/spark/client.js`, `invitations.cjs`, `taskSync.cjs`, `src/screens/workspace/SparkCollaboration.js`, `tests/cloud/spark-invitations.emulator.test.cjs`, this report and the [UI audit](COLLABORATION-UI-AUDIT.md). Modified `.env.example`, Spark rules/indexes, Spark model/transport, Auth client, SparkAccount, Auth/pilot emulator tests, operation-cost scenarios and budget, app and npm manifests, Metro config, the roadmap, usage guide, Auth QA and changelog. Removed no files. The Stage A baseline commit is `fc24277`.

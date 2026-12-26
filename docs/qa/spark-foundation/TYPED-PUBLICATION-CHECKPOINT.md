# Bounded typed Spark publication

Predecessor `bb526cb` introduced the private checksum-verified archive stage. The Tasks shared sheet can now preflight, publish, resume, cancel, reopen and export a supported project snapshot with the Spark demo emulators. The immutable protocol-2 snapshot is an increment of C3 and C4. Full shared editing and complete legacy archive parity remain open.

The later [chunk publication checkpoint](CHUNK-PUBLICATION-CHECKPOINT.md) extends this writer and compares costs against the single-record baseline preserved here.

## Supported projection

| Canonical record family | Protocol 2 support |
| --- | --- |
| Project settings | Original ID, name, code, description, version, color, import date, budget amount and currency. Remaining settings must equal canonical defaults. |
| Membership and permissions | The verified importer owns the new Spark copy. An owner can explicitly grant and revoke viewer access to Firebase UIDs. Private state admits only the importer. Legacy ACLs remain outside this profile. A repeated ID never overwrites an existing shared project. |
| Boards | Original board IDs and names, including the canonical main board. Custom lists, archives and board extensions block publication. |
| Tasks | Original task IDs, titles, descriptions, parent links, board references, statuses, priorities, historical owner labels, positions, scheduling dates, progress, estimates, and creation and modification dates. Other task properties must equal canonical defaults. |
| Dependencies, custom fields, releases, phases, milestones, sprints, saved views | Unsupported. Populated fields or records block publication. |
| Comments, time entries, resources, reminders | Unsupported in protocol 2. Clock entries and comments in the separate protocol-1 demo retain their existing evidence and access semantics. |
| Canvas boards, objects, connectors, threads | Unsupported. Populate any of these families and preflight refuses the archive. |
| Governance risks, WBS, documents and budget lines | The canonical empty WBS root and remaining defaults round-trip locally. Nondefault governance blocks publication. |
| Schemas, API contracts, playbooks, automation rules, commands and history, changelog | Unsupported. Any populated source records block publication. |
| Messages, conversations, watchers, notifications and read markers | Legacy v2 collaboration archives remain privately stageable. Protocol-2 publication rejects those archives. |
| Portfolio and program relationships, archived/tombstoned records and attachments | Unsupported in this slice. Attachment reference fields block publication and underlying bytes stay local. |

Canonical source: `src/cloud/schema.cjs`, `src/cloud/archive.cjs`, `src/cloud/recovery.cjs`, and the existing local screen/store domain model. The projection round-trips through that same canonical codec and compares the whole ordered archive before upload. Protocol 2 is limited to a single v1 canonical project envelope with at most 100 independently addressable records. It reserves the existing default settings semantics for this schema version. Future changes to canonical defaults need an explicit compatibility decoder or schema version.

## Publication and authority

- One root under `sparkProjects/{projectId}` holds the immutable ordered address manifest, migration digest, importer UID and private progress until publication. The records live independently under `projectRecords/{key}`, with stable settings, board and task keys. Imported owner labels carry no permissions. The verified importer creates a new shared copy under an unused ID and gains no authority over the local origin or other projects.
- Each checkpoint atomically creates the exact next named record and advances the root by one. Rules check both sides of the commit and deny jumps, duplicate addresses, record mutation, prepublication membership, mismatched record types and references to missing parent tasks or boards. Parents already exist before children, preventing a cycle in this profile. Rules authorize the final visibility transition only after the accepted manifest is complete.
- Firestore enforces completeness against the manifest addresses and record validation. The client independently hashes and compares the full typed readback against the originally staged archive before publish. Reopen verifies the digest and canonical projection before display or export. A malicious owner can submit their own typed records for a new copy. Source ownership and historical provenance depend on the chosen local data and cannot be independently inferred by Firestore.
- Unknown acknowledgements recover through the immutable manifest and exact record replay. Beginning a different local snapshot against an occupied ID fails. Aborting first closes append access, then deletes accepted records in reverse order in bounded transactions. A terminal tombstone reserves the ID against stale operations. The original local project, archive and private stage are retained.
- Metadata is written during import checkpoints and explicit ACL changes. The published reader uses one bounded snapshot query and no listener. The protocol-1 shared session keeps its existing listener budget. The prior shared demo ignores protocol-2 roots, and the new publication controls resolve the snapshot by project ID.
- The new field exclusions cover unused payload, type, order, manifest and progress indexes. The primary document-ID index is sufficient for the supported queries. The protocol remains emulator-gated at the application entry. Real workload adoption and outbound bandwidth require separate acceptance.

## Cost evidence

Each tested emulator path had 10 samples. “Large” refers to the 64-record fixture within this profile's 100-record cap.

| Fixture | Records | SDK reads through publish | Committed writes through publish | Checkpoint p95 | Open reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small | 4 | 10 | 10 | 298 ms | 5 |
| Medium | 18 | 38 | 38 | 1,250 ms | 19 |
| Large | 64 | 130 | 130 | 4,898 ms | 65 |

Preflight used zero SDK operations. Manifest creation used one write. Each checkpoint used one read and two writes. The interrupted reopen and exact replay scenario used three reads and zero writes. The two-record abort scenario used five reads, four writes and two deletes including final verification. All publication scenarios recorded zero retries and zero listeners. The existing shared-session peak stayed at one listener. The 64-record checkpoint series transferred a measured application JSON maximum of 22,875 bytes up and 79,414 bytes down. That repeated manifest payload motivates a future larger-profile design.

Rules-dependent billing is an estimate separate from SDK counts. An append commit refers to the root and newly addressed record before or after the commit, plus the task's existing board and optional parent. A snapshot query refers to the project ACL. Rule evaluation caching and query floors affect billed reads. No production billing, wire transfer, throughput or production scalability was measured. Independent projects distribute writes across their own roots. Within one import, progress is intentionally serialized. [Firestore rule access call limits](https://firebase.google.com/docs/firestore/security/rules-conditions#access_call_limits) · [Firestore rules-dependent billing](https://firebase.google.com/docs/firestore/pricing#cloud_firestore_security_rules)

Offline MOCTEST passed 170 samples. Emulator MOCTEST passed 170 offline and 500 emulator samples across 67 budgets. All 50 prior ceilings were compared byte-for-byte as budget entries and preserved. Cost archives under `qa-evidence/operation-cost/` are `2026-12-26T22-47-58-928Z-19840-0cf27f.zip` and `2026-12-26T22-47-26-383Z-19183-df7a08.zip`.

Full MTEST passed 1,425 app, 525 legacy emulator and 8 Spark emulator tests with zero failures. There were 24 app and 8 legacy skips for gated suites. Spark had zero skips. The full functional archive is `qa-evidence/functional/2026-12-26T22-47-19-477Z-18909-12f2cd.zip`. All three reports match source fingerprint `f8c43471c8b90afd66d49264fa233893b90b83a3c0a731e277eaaa607155675d`. Three shared-screen harness tests passed. Expo dependency alignment and JSX parsing passed. Metro served both Android and Web bundles. React Native DevTools reported a Termux ARM64 setup error. Browser interaction, Expo Go and Fast Refresh were **Not run**.

## Recovery and acceptance

In the demo emulators, create a local project with a basic board and tasks. In Tasks, open Shared tasks, check compatibility, then explicitly publish. Close the sheet mid-import, reopen it, and resume using the same verified account. Check the shared project by its original ID from a second account after the owner grants viewer access. Export, compare the canonical project with the original, revoke access and confirm the next verification is refused. Repeat on a different project and cancel mid-import. Add a custom field, attachment link, Canvas board or time entry to another local project and confirm preflight refuses upload.

Browser and Android interaction, downloaded-file handling on device, real email and OAuth consent, signed builds and attestation remain device acceptance gates. Shared rich edits, scheduled dependencies, named resources and rate privacy, linked-record lifecycle, Canvas and governance parity remain open. Keep all legacy callers and backups while those gates are open.

Rollback source with a revert that preserves `bb526cb` and prior history. Keep the local workspace, backup, scoped stage and journal. If necessary, restore the preceding rules and index configuration from `bb526cb` using the approved Firestore-only procedure, preserving all stored documents. Published protocol-2 snapshots require a compatible reader.

## Firestore release

Firebase CLI 16.0.1 compiled and released only `firestore:rules,firestore:indexes` via `firebase.spark.json` to `milvayo`. Read-only verification compared the exact active source, confirmed six added field exemptions and the existing READY notes composite, and rechecked Standard Firestore in `us-east1`, disabled billing and unenforced Auth and Firestore App Check. Publication testing used disposable demo projects.

- Active ruleset `projects/milvayo/rulesets/decf2a07-04e8-48f5-b3df-81111b9d126f`
- Rules SHA-256 `70f919f106fa297bef2364e6349e5d6bbe0b92f2340c50b05e6127bb3feca39f`
- Index configuration SHA-256 `1beab222c0428823ef3bc5c83db4aed740549bcbc33371eb3758788585216549`
- Previous ruleset `projects/milvayo/rulesets/aa6919a9-fa75-4aad-bd02-d8a4836459e8`, preserved in the rollback checkpoint.

## Files

Added the typed model and publication client, Tasks publication controls and UI audit, emulator test and MOCTEST publication scenarios. Updated the shared sheet, Spark client and pilot discovery, Spark rules and indexes, cost runner and budgets, screen tests, roadmap, action inventory and cumulative changelog.

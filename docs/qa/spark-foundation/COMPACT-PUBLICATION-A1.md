# A1 compact publication candidate

A0 evidence and the reversible source patch are recorded in [A0 QA](PUBLICATION-RECOVERY-A0.md). This next working-tree checkpoint is a disposable Spark emulator prototype. The Tasks UI continues using protocol 2. Work remains uncommitted.

## Storage and authorization

Protocol 3 is additive. It reserves a UUIDv4 cloud ID distinct from the canonical source project ID and retains the same single project root and typed record collection. Record keys stay compatible with the typed codec. Each record has an immutable import ordinal in addition to its canonical order within its family. The root stores the archive digest, the immutable initial segment digest, the current commitment, total and accepted counts, and at most three named keys. No manifest collection or second copy of the archive is written to Firestore.

The UTF-8 commitment grammar is ASCII and begins with `milvayo:v3`. It binds the cloud ID, original ID, archive digest, total, offset, segment length, comma-separated keys and following commitment, separated by vertical bars. The terminal marker is `end`. Client preflight uses an iterative parent-first traversal and splits segments before references to a record in the same segment. Rules independently verify the next proof, exact record names, ordinals, absence before and presence after, and prior board and parent references. Viewed separately, the root write makes at most six document accesses and each row makes at most four. The conservative total is 18. Billing and SDK call counts are separate. [Firestore Security Rules access limits](https://firebase.google.com/docs/firestore/security/rules-conditions#access_call_limits) · [Firebase Rules hash functions](https://firebase.google.com/docs/reference/rules/rules.hashing)

The commitment proves structural and address completeness against the importer's declared manifest. The importer supplies the archive digest. The client independently reads back the typed records, reprojects the canonical source, checks both the payload digest and address commitment, then finalizes through an owner transaction. It preserves the original project ID in exports. The protocol remains immutable after publication.

Compact reads use server-backed pages of 20 ordinal-sorted rows with an explicit cursor. A page contains at most 20 individually bounded typed records. Reopen and export reauthorize once after paging. Publication reauthorizes through the final transaction. Recovery can find the last accepted ordinal with a bounded query and delete it in the transaction that moves the root offset. This remains available to the owner after compact writes are disabled. Every page and delete is account-scoped. The single ascending ordinal index supports both pagination and equality cleanup. The root proof fields are exempt from single-field indexing.

## Candidate gate and rollback

The normal application create path and the checked-in Rules gate both default to disabled for protocol-3 creation. The dedicated demo emulator test and cost helpers substitute that one flag in memory and preserve all other rules. No production project was queried or changed. The prototype caller supplies and retains the generated cloud ID alongside its verified local stage. The app's default-disabled writer has no production rollout or UI activation.

To roll back a candidate with existing protocol-3 roots, restore `function compactWritesEnabled() { return false; }` in `spark.firestore.rules` and keep the additive Rules, reader and ordinal index. In disposable demo testing this stops creation, append and finalization while retaining previous publication, verified read/export and owner-only cleanup. Older binaries only understand their original profile. Reverting the entire Rules file to A0 while protocol-3 data exists would remove this compatibility. For an emulator experiment with no data to retain, the A0 patch beside its MTEST evidence reconstructs the last verified working tree from `892c191`. Preserve both the canonical source and local journal. Deployment requires separate approval.

## Environment and verification runs

Web and Android bundles, Expo dependency alignment and JS/JSX parsing passed. The compact writer is absent from the screen flow while this candidate is gated. Actual Expo Go and shared-device acceptance are **Not run**.

The first full emulator cost run hit the emulator's 192 MiB Java heap ceiling. Its failed archive is `qa-evidence/operation-cost/2026-12-27T10-51-13-290Z-22275-113c60.zip`. The retry uses `JAVA_TOOL_OPTIONS='-Xms64m -Xmx640m -XX:ActiveProcessorCount=2' bash moctest.sh --emulator` with the same implementation and ceilings. A separate precheck found that the deep fixture exceeded the canonical 40-level task hierarchy limit. The retry uses multiple maximum-depth branches while retaining 120 total records. SDK counts, queries and application payloads are instrumented. Dependent calls are cost estimates, while the Java heap cap is a tool setting. Neither is production billing evidence.

The deterministic terminal vector `milvayo:v3|p3-00000000-0000-4000-8000-000000000000|Source_0-a|0000000000000000000000000000000000000000000000000000000000000000|2|0|2|settings,board-board-default|end` has SHA-256 `ae9e41c79b19fabbbfbcde7e3549b67f272de6d7847abb3572b6bf7cc4a5d186` in both the candidate codec and an independent Node SHA-256 invocation. The actual Rules test validates the same grammar against real emulator commits.

MTEST passed 1,429 app, 529 legacy emulator and 11 Spark emulator tests with zero failures. There were 25 app skips and nine legacy skips for emulator-only or Spark-only cases, and no Spark skips. The newer Spark case also revokes a viewer between export pages and verifies denial. Full functional evidence is `qa-evidence/functional/2026-12-27T10-51-03-683Z-21709-57a357.zip`. Offline MOCTEST passed 170 samples in `qa-evidence/operation-cost/2026-12-27T10-59-30-547Z-28265-996910.zip`. Both report source fingerprint `92774a8bd162073f4747cbfa3fb1e04db9e8c40ed4183b0f4702b0bf66535188`.

The checked-in Rules source hash is `fd12301a435b8737d808836fc8ec52105e1d5a899309adaa46d816047052838b`. The demo-only one-flag-enabled Rules hash is `400880a22447381ca3d57f2e4bbdb6ce6f6c3376a9d8de97a5a4e9c16b669dcd`. The index configuration hash is `76e1eb68d7264c7b14cd88909d5cf1bb90c2064fad3c9832cd384f6b33795455`. Real index readiness is outside these emulator checks.

## Emulator cost results

The larger-heap retry passed 170 offline and 608 emulator samples across 85 ceilings, preserving all 70 original budgets. The retry archive is `qa-evidence/operation-cost/2026-12-27T11-04-07-235Z-27552-726f06.zip` and matches the functional and offline fingerprint. Paired 4-, 18- and 64-row fixtures used ten samples per path. Larger, deep and multibyte cases ran once each.

| Records | Chunks | SDK reads and writes each | Checkpoint JSON download v2 → compact | Compact root max |
| ---: | ---: | ---: | ---: | ---: |
| 4 | 2 | 8 | 698 → 1,028 B | 530 B |
| 18 | 7 | 27 | 3,867 → 3,745 B | 545 B |
| 64 | 22 | 88 | 27,320 → 11,898 B | 544 B |
| 100 | 34 | 136 | 18,426 B compact | 544 B |
| 500 | 167 | 669 | 91,306 B compact | 548 B |
| 1,000 | 334 | 1,336 | 183,490 B compact | 550 B |

An explicit 1,000-row export verified the original archive with 1,002 SDK reads and zero writes. The single 1,000-row sample took about 18.5 seconds through publication and 7.8 seconds for export. Publication used 51 result queries including the empty ending page, and zero listeners or transaction retries. Its sampled process heap peak was about 81 MB during the publication path. The 120-row deep fixture used 117 chunks and the 25-row multibyte and multi-board fixture used nine. These are local emulator observations and application JSON, with billed Rules reads and wire traffic unmeasured.

The verified working-tree patch relative to `892c191` is `A1-source.patch` beside the full functional report. The application remains gated on the original writer.

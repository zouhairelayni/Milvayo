# A2 publication cost and recovery

This working-tree checkpoint follows [verified A0 recovery](PUBLICATION-RECOVERY-A0.md) and the [verified A1 emulator candidate](COMPACT-PUBLICATION-A1.md). Candidate protocol-3 creation and append remain disabled in the application and checked-in Rules.

## Changes

- The owner first closes the import to writes. Cleanup can then remove up to three records from the end of its accepted prefix in a single transaction. Protocol 2 uses adjacent manifest keys. Protocol 3 queries the bounded ordinal range and the Rules prove each named row had the required old ordinal and is absent after the transaction. The root count and row deletes are coupled. Older one-row clients still work. A terminal tombstone reserves the old cloud ID. A separate candidate attempt can use a fresh cloud ID without changing the original archive.
- Duplicate finalization uses the existing fresh, complete canonical readback and an owner and import identity check, then skips the redundant transaction when the immutable snapshot is already published. A first-time publication still requires that transaction. The direct verify-and-export action avoids requesting a second verification just to download.
- The bounded member directory categorizes editable projects and snapshots in the same query and retains the raw document cursor. Tasks routes a snapshot selection to the existing recovery and export controls. Choosing a snapshot starts zero editable listeners. No composite index or extra root query is added for this change.
- The SDK meter reports queries, returned documents, empty queries and denials separately. A second fingerprint includes the Expo entry, Metro configuration, legacy security files, assets and copied audit. It is emitted beside the original fingerprint so earlier evidence remains comparable.
- Append remains transactional. A known-cursor write batch would defer its server result when offline, and this candidate does not establish cancellation or exact acknowledgement recovery for a batch queued before an account change. Keeping the transaction preserves this invariant and the A1 append budget.

## Rollback

Keep the original archive and private stage. Restore A1 code and Rules together to return the v2 app to one-row cleanup. The v2 manifest, ordinal records, published snapshots and accepted offsets retain A1 shapes. Keep additive protocol-3 reads, owner cleanup and the ordinal index if a candidate root exists. The default-disabled Rules variant preserves this path. Do not remove tombstones or private stage data.

## Verification

The focused Spark suite initially found that the client returned a one-row decrement after a multi-row transaction. The return value now uses the same offset written in the transaction. The denied atomic request assertions and existing budgets are intact. Final MTEST and both MOCTEST modes passed. Real device recovery, downloaded-file handling, provider consent and App Check attestation remain separate acceptance work.

Expo dependency alignment, JS/JSX parsing and both Metro bundles passed. Headless Chromium rendered the guest app, dismissed the tour and reached Tasks. The existing onboarding SVG console error and ARM64 DevTools setup warning reproduced. Interactive shared Web and native acceptance, Fast Refresh and signed builds were **Not run**.

The implementation-only reverse patch is `qa-evidence/operation-cost/2026-12-27T11-11-13-991Z-11938-6788ee/A2-code-to-A1.patch`. `git apply --reverse --check <patch>` passed against the A2 working tree. Applying the reverse patch after review restores the verified A1 implementation while retaining evidence and private data. The checked-in A2 Rules SHA-256 is `f3d09578a0f982cc20448cc387614050029029da3a51d749c792a0b48d2a72f6`. Index source remains `76e1eb68d7264c7b14cd88909d5cf1bb90c2064fad3c9832cd384f6b33795455`.

Offline MOCTEST passed 170 samples. Emulator MOCTEST passed 612 emulator samples plus 170 offline samples across 89 ceilings. The original 70 ceilings are unchanged. A2 measured the new cases once each, and kept the prior standard sample counts.

| Case | SDK reads | Writes | Deletes | Queries | Peak listeners |
| --- | ---: | ---: | ---: | ---: | ---: |
| Six-record protocol-2 cleanup including status checks | 6 | 4 | 6 | 0 | 0 |
| Six-record compact cleanup including status checks | 12 | 4 | 6 | 2 | 0 |
| Four-record verified duplicate finalization | 5 | 0 | 0 | 1 | 0 |
| Mixed three-project directory across two pages | 3 | 0 | 0 | 2 | 0 |

For six accepted records, one-row cleanup requires eight transaction reads and writes before status checks. The measured three-row path took four transaction reads and writes, plus two explicit status reads. The compact path added its two ordinal queries, returning six records total. No retry occurred in these samples. Rules-dependent document accesses, minimum query charges and wire bandwidth are outside these SDK totals.

Cost evidence is `qa-evidence/operation-cost/2026-12-27T11-11-13-991Z-11938-6788ee.zip` and `qa-evidence/operation-cost/2026-12-27T11-11-14-645Z-11971-8835e8.zip`. Both use original source fingerprint `fc302cdddc7ee28110c4669394c20ff3bc29dac03d694809514c858e8785030d` and expanded source fingerprint `55a402f7c3f437e5b253e8a65cf34058d7b3afd6f2cab9dd8ea014139655a8a9`.

Full MTEST passed 1,431 app tests, 530 legacy emulator tests and 12 Spark emulator tests with zero failures. The app had 25 emulator-only skips. The legacy phase had nine Spark-only skips. All Spark cases ran. The functional archive is `qa-evidence/functional/2026-12-27T11-15-37-379Z-11930-695d43.zip`. Both fingerprints match the two cost archives. Existing shared sessions peaked at one listener and publication scenarios used zero.

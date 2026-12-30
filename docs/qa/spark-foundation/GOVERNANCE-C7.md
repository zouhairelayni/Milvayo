# C7 governance development evidence

C7 passed automated development verification on `work` at the approved C6 base `6de02d4dd655f6b533181772cd635b22dae34d61`. Local HEAD and the remote `work` branch matched at entry. The C6 primary and expanded source inventories, Rules, index and budget hashes matched the approved values. All earlier rollback commits and C6 evidence remain intact.

## Verified foundation

The ordinary record model and transport use the same project-scoped outbox, writer lease and page-listener slot as Tasks. Demo Rules fence writes to published editable protocol-2 projects. Checked fixtures cover risk creation, mutation, exact replay, archive and restore, role denial, an invalid direct field write, and stale revision rejection. The model and Rules include the first bounded information, budget, change, phase, specification and PMI record contracts. PMI tests cover typed section shapes, missing parent rejection and approval authority. This foundation run preceded the shared screen integration.

Focused local tests passed 21 cases. The dedicated Firestore emulator passed both focused governance tests. Evidence is in `qa-evidence/functional/2026-12-29-c7-foundation/`.

| Targeted emulator scenario | Samples | SDK reads | Committed writes | Deletes | p95 / p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary risk creation | 10 | 0 | 1 | 0 | 455.10 / 455.10 |
| Multi-field risk edit | 10 | 1 | 1 | 0 | 139.68 / 139.68 |

The samples identified only the named governance document as a write target. They recorded zero retries and listener starts. The measurement counts explicit SDK operations. Rules depend on the project root before and after. Production billing and wire bandwidth were outside this run. The samples and logs are in `qa-evidence/operation-cost/2026-12-29-c7-foundation/`. All 218 C6 budget definitions remain equal field for field. Two C7 budgets are present, for a total of 220.

## Sprint history storage decision

Section 5.2 requires a sprint event inside a stored list to have a server-authoritative timestamp equal to the atomic request's `request.time`. The installed Firebase SDK rejected both a literal list containing `serverTimestamp()` and an `arrayUnion` event containing it before transmission. Firestore's write API provides server timestamps as field-path transforms and accepts concrete values for array append transforms. The proposed ordinal-keyed map keeps the event in the same sprint record and preserves an ordered list in the application and export. The owner approved the ordinal-keyed map. The specification now records the same-document format, server timestamp proof, numeric projection and reserved completion capacity. [Firestore Write API](https://docs.cloud.google.com/firestore/docs/reference/rest/v1/Write)

Offline MOCTEST passed all 330 existing offline samples on this intermediate source. The archive is `qa-evidence/operation-cost/2026-12-29T14-35-50-775Z-12509-ddb037.zip`, SHA-256 `b81302813875502eb0d93b04f30f5f131d76ada9d5ec1305ad94f57bd5be4865`.

The earlier foundation run did not include full MTEST, full emulator MOCTEST, Metro bundles, device acceptance or C7 rollback reconstruction. The candidate is unstaged and uncommitted. C6 remains the Git rollback boundary. Preserve the C7 working files before opening the C6 checkpoint separately.

## Shared entry before-audit

Projects, Delivery and Management use established spacing, neutral colors, line icons, concise labels, current typography and retained screens. Keep the existing layout and details, use records as the visual focus, and keep the existing sheet motion. Limit changes to the explicit shared entry, the active authorized records and their status. Review standard is Unslop by Damir Sokolovsky, CC BY 4.0.

Product — project governance and delivery with explicit sharing.
Character — calm, precise, dependable.
World — planning instruments and technical workbenches.
Moments — reviewing evidence and reading frozen sprint progress.
Signature — the selected accent and meaningful status colors.


## Integrated candidate verification in progress

The shared entry now uses the existing sheet, typed task session, account-scoped journal and writer lease. Switching projects releases the previous lease. If opening a session finishes after the screen unmounts, it releases that lease without subscribing. Delivery drafts retain the captured revision and generation of their linked sprint and release. Missing peer bases require reopening the draft after loading those records.

The focused demo emulator accepted the ordinal-map sprint transitions and rejected invalid progress history, premature concurrent starts and completed-history mutations. PMI approval, WBS parent counts, and private discussion preferences also passed focused execution. A subsequent attempt denied an otherwise valid release assignment because Rules reached the 1,000-expression limit. The revised direct diff and assertion predicates passed the focused coupled delivery workflow, including the three-document correction after verification and merge. Full emulator regression and cost runs remain required.

The budget file contains 280 definitions, including all 218 C6 definitions compared field for field against the C6 Git checkpoint. The latest completed offline run passed 450 samples, including 120 C7 samples. This run preceded the most recent Rules and screen corrections, so it is intermediate evidence. Archive: `qa-evidence/operation-cost/2026-12-29T22-24-34-684Z-26625-790160.zip`, SHA-256 `13a1431db0bee68ed7191a45ca1e406e8cb3541235ab1b9eea2487be97e5738e`. Emulator coverage of all 280 budgets and final frozen-source evidence remain required.

The first full emulator MOCTEST stopped at the existing C4 contention fixture. It expected membership revocation to restore the original root byte for byte. C7 now records the two ACL revisions and advances the invitation epoch on revocation. The fixture now asserts those two exact changes and compares every other field. Its assertions still require a byte-for-byte stable root across ordinary task mutations, and its cost ceilings are unchanged.

The focused screen harness passed reply drafting, verified project-member mention selection, listener denial, exact local draft retention and session cleanup. Focused local tests also verified supplemental export rejection of inconsistent WBS counts and preservation of timestamp precision. Headless Chromium opened guest Tasks and Canvas in an intermediate Web export. Interactive browser and device acceptance remain Not run.

The focused cost run exercised phase-linked evidence, sprint reassignment and the coupled task/sprint/release correction. The last candidate reached the approved PMI write denial fixture after passing those operations. The fixture had reused the owner's prior mutation ID and therefore stopped in exact-replay conflict detection rather than exercising Rules. It now uses a distinct mutation ID, with the same expected denial and operation ceilings. The final full cost result appears below.

## Focused full C7 scenario run

The disposable Spark emulator passed all 50 new emulator ceilings across 51 samples. Role grant and revocation were measured separately under their shared ceiling. This run exercised the 100-member sprint finish, the three-source Canvas frame, 1,000-row pagination and the full 1,000-row supplemental export. The final full regression run is tracked separately.

| Scenario | SDK reads | Committed writes | Deletes | Peak active listeners | p95 / p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| record-create | 0 | 1 | 0 | 0 | 1383.2 / 1383.2 |
| record-edit | 1 | 1 | 0 | 0 | 286.3 / 286.3 |
| record-replay | 1 | 0 | 0 | 0 | 255.2 / 255.2 |
| sprint-start | 2 | 2 | 0 | 0 | 93.1 / 93.1 |
| sprint-progress | 2 | 2 | 0 | 0 | 176.4 / 176.4 |
| task-sprint-release | 3 | 3 | 0 | 0 | 160.2 / 160.2 |
| release-status-invalidate | 2 | 2 | 0 | 0 | 146.4 / 146.4 |
| sprint-finish | 2 | 2 | 0 | 0 | 157.9 / 157.9 |
| sprint-finish-replay | 2 | 0 | 0 | 0 | 104.3 / 104.3 |
| canvas-live-governance-frame | 4 | 4 | 0 | 0 | 168.6 / 168.6 |
| page-1000 | 0 | 0 | 0 | 1 | 2840.7 / 2840.7 |
| export-1000 | 2004 | 0 | 0 | 0 | 4098.9 / 4098.9 |

Percentiles in the focused run describe the sampled emulator calls. The SDK meter records explicit operations and JSON payloads. Rules-dependent reads, wire bytes and billed production usage were outside that meter. The task and governance writes check the unchanged project root with before/after Rules access. The paired sprint and release updates also check the exact companion rows and transaction receipts. The focused ceilings remain unchanged.

## Build and offline evidence

Expo dependency verification passed. Metro produced Web JavaScript (4,824,930 bytes) and Android JavaScript with `--no-bytecode` (5,233,790 bytes). Headless Chromium skipped guest onboarding and opened Tasks and Canvas. The standard Android export on Termux reported `Unsupported host platform for Hermes compiler: android`. Signed Android builds, interactive browsers and Expo Go, Fast Refresh, OAuth consent, real email, App Check attestation and two-device interaction remain Not run.

Offline MOCTEST passed 450 samples. The archive is `qa-evidence/operation-cost/2026-12-30T01-54-56-231Z-32438-0fc1c8.zip`, SHA-256 `8b5d0469669bdba9be4d7eeca213b4e715dcc4d29020e79413690f71bf551d3b`. The build logs and focused cost sample report are in `qa-evidence/functional/2026-12-30-c7-builds/`. The focused cost log SHA-256 is `87885772a6c58a687e086752890f76d0b578580eb3094bafb0fb6e3a13ac584e`.

## Candidate source identity

- Primary inventory (741 files) `5332d77a50dc6405649323ddef7e3e721a63e42666f35cd55273006f1763ffd9`
- Expanded inventory (871 files) `c27fed7cc33aa2fcd4d42e32528260378ca76491c2c67159e6bed1d48494460f`
- Spark Rules SHA-256 `90f3efa030b0ac75bb4c080a3917a3b8071b2fc5b69390ad6f48f519cca383cf`
- Spark indexes SHA-256 `b6c078372e185eaadd53c5dc2309e5df8bf09aa60384a71d3ae5a7bff4848815`
- MOCTEST budget SHA-256 `214270faae19c6d37ea58f7ccc0ae2384f764585b5f043685ececcd5db2495b0`

The offline archive's two inventories matched the candidate file by file. Run `bash mtest.sh`, `bash moctest.sh` and `bash moctest.sh --emulator` from the repository on the same source to reproduce the full gates. Spark test writes use the disposable `demo-milvayo-spark` project on loopback.

Rules dependency estimates follow the named documents. An ordinary independent record change checks the project root before and after. A PMI field adds its named document header, and a linked Canvas object adds its named governance source before and after alongside the existing root and board checks. The sprint or release coupling checks the exact task and named proof rows in both states. Unchanged document paths may share evaluation cache entries. These dependencies are separate from SDK reads, listener deliveries and production charges.

The first full emulator rerun reached an existing Canvas creation path that exceeded the Rules expression ceiling. The candidate now uses the shorter live-link creation validator for both the existing task/project sources and the C7 governance sources. It retains geometry, identity, canonical source and lifecycle checks. A focused existing Canvas run and the full gate are required to verify the correction. The source hashes above identify the preceding candidate, whose offline archive remains available.

The focused emulator recheck passed both the existing Canvas scenarios and the 50 C7 emulator scenarios after the shared live-link correction. Its log is `qa-evidence/functional/2026-12-30-c7-builds/focused-canvas-and-governance-cost.log`.

The corrected candidate's offline MOCTEST passed 450 samples. Its archive is `qa-evidence/operation-cost/2026-12-30T02-03-45-897Z-9172-b6235f.zip`, SHA-256 `cf246388947195b3f810c437720db67941cc56b751fcab69f6d01b9fde869ad6`. Both inventories matched the repository file by file. Primary fingerprint `c911f10b417e623956c0765bdede1ccd0b029fe2c64b1d267f7424383ada2006`. Expanded fingerprint `f8c722537077004d11b909221e63f65240f454ad9b0ea6d9744a4a803cb19adb`. Spark Rules SHA-256 `a314b706f07e896dc97ec5893dec3d0173cfdc27dadbe65921c547907c92828e`. Index and budget file hashes remain the values above.

The next full MTEST run passed 1,501 application and 561 legacy emulator tests with zero failures in those suites. The Spark gate exposed two cases. Its C4 export/revocation fixture still expected the old ACL metadata, and a manager's C7 Canvas live-link creation reached the Rules expression ceiling. The test now asserts the exact two ACL revisions and one epoch increment without loosening the other root comparisons. The Canvas creation rule keeps the same role, content and before/after generation checks with shorter boolean and timestamp-independent predicates. The dedicated rerun passed all eight targeted C4/C7 tests, including manager creation and denial of missing and stale source references. Raw log `qa-evidence/functional/2026-12-30-c7-builds/manager-rules-regression.log`, SHA-256 `cdcb8f7a30181ba7e61ca6becfad5c4a3f1fed355ba359e18a8820216e4a22d8`.

The latest offline MOCTEST passed all 450 samples. Raw archive `qa-evidence/operation-cost/2026-12-30T02-18-16-159Z-17175-2ec954.zip`, SHA-256 `f22741005ae830ba71af18d462556a928179569636281384699d36208f325ae4`. Both inventories were independently recomputed and matched. Primary fingerprint `4b4135d58f1aa5b895f137ce26ae2e3823e2dbade64f3fda579afb2a170fd7f0`. Expanded fingerprint `74ae415a228c6061b70fa924c13f640abbda62a1e2941b426e4a7f1115779183`. Spark Rules SHA-256 `3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6`. The index and budget hashes are unchanged.

## Full cost gate

Full MOCTEST passed all 280 budgets on the latest source, with 2,117 emulator samples and 450 offline samples. All 218 C6 budgets matched the approved checkpoint field by field. The archive is `qa-evidence/operation-cost/2026-12-30T02-20-21-615Z-17899-74b41b.zip`, SHA-256 `4c1ee6e8d97ff5f8559c926b39b34f6ad622b7be32763a10d3a6a79d1de8d6c5`. The archive passed integrity verification. Its reported summaries and budget comparisons matched the raw SDK samples and recorded child process output. Both source inventories matched the offline archive and current repository.

| Scenario | Samples | SDK reads / committed writes / deletes | Peak listeners | JSON up / down bytes (max) | p95 / p99 ms |
| --- | ---: | --- | ---: | --- | --- |
| Ordinary record creation | 10 | 0 / 1 / 0 | 0 | 564 / 0 | 66.62 / 66.62 |
| Ordinary record edit | 10 | 1 / 1 / 0 | 0 | 403 / 656 | 1385.87 / 1385.87 |
| Exact record replay | 10 | 1 / 0 / 0 | 0 | 0 / 655 | 34.42 / 34.42 |
| Sprint start | 10 | 2 / 2 / 0 | 0 | 699 / 734 | 92.37 / 92.37 |
| Sprint progress | 10 | 2 / 2 / 0 | 0 | 1408 / 1610 | 58.53 / 58.53 |
| Sprint finish with 100 members | 10 | 2 / 2 / 0 | 0 | 3719 / 3910 | 67.18 / 67.18 |
| Exact sprint finish replay | 10 | 2 / 0 / 0 | 0 | 0 / 4070 | 34.30 / 34.30 |
| Task, sprint and release correction | 10 | 3 / 3 / 0 | 0 | 2120 / 2544 | 151.88 / 151.88 |
| Canvas frame with three governance sources | 10 | 4 / 4 / 0 | 0 | 2211 / 2342 | 73.16 / 73.16 |
| 1,000-row pagination | 1 | 0 / 0 / 0 | 1 | 0 / 585902 | 3268.25 / 3268.25 |
| 1,000-row verified export | 1 | 2004 / 0 / 0 | 0 | 0 / 1174672 | 12645.82 / 12645.82 |

Pagination delivered 1,000 documents across the scoped page callbacks. The zero SDK read count for this scenario reflects listener delivery. The 1,000-row latencies each describe one fixture run. Production bandwidth, billed reads and capacity remain outside this evidence.

## Full functional gate and rollback

MTEST passed on the same source as both full MOCTEST runs. Its raw archive is `qa-evidence/functional/2026-12-30T02-29-28-169Z-21072-cbff67.zip`, SHA-256 `b56ba67a3d314bd6aae51915c583c42cece20b97f411d527ef0efc38df7d8665`.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Application | 1,501 | 0 | 29 |
| Legacy emulator | 561 | 0 | 13 |
| Spark emulator | 25 | 0 | 0 |

The application skips include dedicated emulator suites. The legacy suite still excludes Spark-only and explicitly skipped tests. The three raw ZIPs passed archive integrity checks. An independent check compared both inventories file by file, recounted each functional suite from its raw log and recomputed every operation-cost ceiling from raw samples.

The forward and reverse patches and SHA-256 manifest are under `qa-evidence/functional/2026-12-30-c7-rollback/`. Cumulative reconstruction starts at approved C6 commit `6de02d4dd655f6b533181772cd635b22dae34d61`. The incremental patches use the recorded intermediate C7 candidate as their boundary. Forward and reverse checks use scratch copies and compare the reconstructed files and both source inventories. To inspect a rollback without changing the worktree, use `git apply --check` with the reverse patch against a copy of the candidate. Preserve any subsequent local edits separately before applying a reverse patch. C7 remains uncommitted and unstaged for independent review.

## Final integration corrections

- **F01 — Sprint control.** Opening the sprint workflow performs one named verification. The scoped session distinguishes an unverified control from verified absence and retains the control revision in the existing durable transition intent. Start and finish each read the sprint row and singleton in their transaction. The confirmed transaction receipt updates the locally known control, including on exact replay. A revision conflict retains the original intent and invalidates the basis until an explicit refresh. Account closure, project changes, lifecycle invalidation and loss of permission invalidate the basis.
- **F02 — Page and revision verification.** Task and governance pages each use a 100-record cursor. Switching pages detaches the preceding listener and disables edits until the new page is server-confirmed. Previous records appear as previously loaded, with an explicit lookup for edits or pending confirmations. Budget totals use the verified page and are labelled as a subtotal. Acknowledgements track canonical task and governance identities, including mutated peers in coupled writes. Server-confirmed snapshots or explicit lookups clear each barrier independently. Account or permission loss clears shared content. The account-scoped private draft remains available for explicit local recovery.
- **F03 — PMI field lifecycle.** Authorized managers and owners can archive a field or restore it from the archived-fields view. The canonical ID, original values and parent lifecycle fence are retained. A scalar field already present in the archive is restored rather than recreated. An off-page scalar can be verified by its canonical address before new creation is offered. Field archive and restore each update only the field record through the existing journal. The emulator adversarial coverage checks contributor denial, stale parent generation, and attempted duplication of an archived scalar. No Firestore rule or index change was required.

The screen audit kept existing card spacing, neutral colors, text actions, typography, layouts and motion. New copy identifies the current page, archived fields and pending revisions. Milvayo retains its precise and calm workbench direction, with task evidence and sprint progress as the main content and the selected accent for primary actions. Review standard is Unslop by Damir Sokolovsky, CC BY 4.0.

During focused verification the original 192 MiB Java heap was too small for the full Rules load on this Termux host. The emulator reruns used a 640 MiB heap. The screen harness also had to preserve Firebase timestamp fields without adding SDK JSON type tags. The simulated lost acknowledgement uncovered a missing journal refresh in the UI error path. The screen now makes an attempted edit available for immediate exact retry even when no listener event arrives. The first full application run also caught a dynamic import in the test harness that the repository import scanner could not resolve. Explicit test imports passed the scanner and the final run.

Rules dependencies were inspected separately. The explicit singleton lookup authorizes against the project root. The sprint transition Rules check the root fence and the paired sprint and singleton before/after proofs. PMI lifecycle additionally checks the named parent before and after the write. These are dependency paths in the Rules source. Actual evaluated access counts after caching, billed reads and wire usage were outside the meter. Listener events and delivered documents are SDK callback observations.

### Final frozen-source gates

- MTEST passed 1,510 application, 561 legacy emulator and 25 Spark emulator cases with zero failures. The runners recorded 29 application skips and 13 legacy skips, including dedicated emulator suites. Spark skipped 0. The suite counts include the overlap recorded by the test runners.
- Offline MOCTEST passed 450 samples. Full emulator MOCTEST passed 2,211 emulator samples and 450 offline samples across 293 budgets. All 280 previous definitions, including all 218 C6 definitions, matched field for field. Thirteen budgets were appended.
- Expo dependency checks, JS/JSX syntax and focused shared-screen harness passed. Web JavaScript was 4,832,107 bytes (SHA-256 `3381fdd226633887383b045aeab67fca74adbff02ff72b00c35bf06baf5b682d`). Android JavaScript export with `--no-bytecode` was 5,240,915 bytes (SHA-256 `7b4b032ac3efcb98ad1592758c3f41b7e74745f9aa9544d20ae607c1b2a44b20`). Headless Chromium completed guest onboarding and opened Tasks and Canvas.
- Android Hermes compilation, signed device builds, interactive browser/Expo Go, Fast Refresh, two-device collaboration, real OAuth consent, email delivery and App Check attestation were Not run for this candidate.

### Integrated operation measurements

SDK counters below are maxima from the frozen emulator run. Listener deliveries count callbacks and documents, including potential repeat deliveries. Payload columns are application JSON bytes. Latency percentiles are emulator observations.

| Screen action | Samples | SDK reads/writes/deletes | Transaction attempts/retries | Listener starts/peak | Listener events/docs | JSON up/down bytes | Median/p95/p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Project open from a selected entry | 10 | 1/0/0 | 0/0 | 1/1 | 1/1 | 0/827 | 85.5/1230.4/1230.4 |
| Explicit sprint control verification | 10 | 1/0/0 | 0/0 | 0/1 | 0/0 | 0/0 | 9.9/26.8/26.8 |
| Sprint start | 10 | 2/2/0 | 1/0 | 0/1 | 0/0 | 687/640 | 111.2/1450.0/1450.0 |
| Sprint finish | 10 | 2/2/0 | 1/0 | 0/1 | 0/0 | 805/1,022 | 114.8/2035.9/2035.9 |
| Exact finish replay | 10 | 2/0/0 | 1/0 | 0/1 | 1/1 | 0/2,028 | 84.4/1218.2/1218.2 |
| Stale control conflict | 10 | 2/0/0 | 1/0 | 0/1 | 0/0 | 0/798 | 21.2/94.0/94.0 |
| Ordinary governance edit | 1 | 1/1/0 | 1/0 | 0/1 | 0/0 | 365/580 | 291.2/291.2/291.2 |
| Task pagination, 1,000 records | 1 | 0/0/0 | 0/0 | 11/1 | 11/1000 | 0/131,792 | 8475.3/8475.3/8475.3 |
| Revision bookkeeping | 1 | 0/0/0 | 0/0 | 0/1 | 0/0 | 0/0 | 26.8/26.8/26.8 |
| Cached-page mutation prevention | 1 | 0/0/0 | 0/0 | 1/1 | 1/1 | 0/584 | 124.5/124.5/124.5 |
| PMI field archive | 10 | 1/1/0 | 1/0 | 0/1 | 0/0 | 516/573 | 86.8/1479.2/1479.2 |
| PMI field restore | 10 | 1/1/0 | 1/0 | 0/1 | 0/0 | 512/813 | 89.6/1533.5/1533.5 |
| PMI lifecycle exact replay | 10 | 1/0/0 | 1/0 | 0/1 | 1/2 | 0/2,090 | 72.0/1597.8/1597.8 |

A cold sprint transition on an already opened project used three explicit reads and two writes including control verification. Opening a selected project adds one measured root read, bringing that path to four reads and two writes. The separate project discovery fixture returned one document and used 1 SDK read. Real directory entry cost depends on the number of documents returned. Listener deliveries are reported separately. The 1,000-task scenario subscribed to ten full pages and an empty terminal page, with one active listener at peak. It made zero explicit SDK document operations. The stale PMI parent test retained the original field intent locally with zero SDK operations.

### Evidence and rollback

- Primary source fingerprint (742 files) `227164d532906148a6d4c4defeb7047d684ce512fbbe6541ccf450e1102f5597`.
- Expanded source fingerprint (872 files) `ea64c549fe143c605b887a02969fc5ad4bf10fac82d49dd4b38af7a147bb81d2`.
- Rules SHA-256 `3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6` and indexes SHA-256 `b6c078372e185eaadd53c5dc2309e5df8bf09aa60384a71d3ae5a7bff4848815` matched the previous C7 candidate.
- MOCTEST budget SHA-256 `8124f78495a1e11175949bd74dda68af924ce6a27a730c9034b9b68712f65d64`.
- Raw MTEST `qa-evidence/functional/2026-12-30T16-51-32-842Z-7012-daea83.zip` with SHA-256 `27180a1bcf24ddb736a61153282f868e73ef9f2eb3f6d6e773ec4b4eb9563ea8`.
- Raw offline MOCTEST `qa-evidence/operation-cost/2026-12-30T16-51-31-707Z-6974-7cf0d9.zip` with SHA-256 `e0a334403bcaa2ece1b35999806ade5ee7d71621e4a96fd4312c486a35cb4ec8`.
- Raw emulator MOCTEST `qa-evidence/operation-cost/2026-12-30T17-06-45-954Z-18207-48cf62.zip` with SHA-256 `278d273eafb5284b58a99283f0950846975cb6e45e7f6a2247f3ece65a29c154`.

Both inventories matched every file in all three raw archives. Functional case lines were independently recounted. The maximum for every metric and all latency percentiles were recomputed from raw samples. The emulator samples matched the raw child log.

The source archive and evidence manifest are in `qa-evidence/functional/2026-12-30-c7-final-review/`. The four rollback patches reconstruct the candidate from approved C6 and from the previously reviewed C7 source. The reverse patches were verified in scratch copies, including the previous C7 fingerprints and the full C6 Git tree. Use `git apply --check` on a scratch copy before applying either reverse patch. Preserve any later local edits separately. The branch remains at C6 with the corrected C7 candidate uncommitted and unstaged. Device acceptance and independent closure review remain open.

# Milvayo — checkpoint 892c191 source audit and lean completion plan

**Date:** 26 December 2026  
**Scope:** Independent, read-only inspection of the uploaded source archive. No source changes, pushes, live Firebase queries or deployment.  
**Recommended next checkpoint:** Finish C3 publication (Checkpoint A) before adding shared editing. Then implement C4–C9 in bounded increments.

## 1. Executive determination

The current implementation is a good bounded, immutable snapshot publisher, not a complete collaborative migration. The recent three-record atomic chunk is a worthwhile optimization. Keep it and the existing protocol-1 task transport, protocol-2 archive decoder, exact replay, ACL checks and rollback history.

The principal remaining problems are:

1. The manifest is still embedded in the project root and downloaded on every transaction; publication is capped at 100 records in the planner, reader AND Rules.
2. A lost private stage leaves no supported owner-side cancellation or recovery workflow by shared project ID. A terminal cancelled root and its retained local pointer also block starting again with the same ID.
3. Rules prove committed addresses and constrained types, not the full canonical archive checksum. A malicious authorized publisher can finalize a structurally permitted but unverifiable snapshot. The honest client rejects it; do not confuse client integrity verification with a server-certified archive.
4. The current preflight is not an exact Rules-compatible schema validation. Some otherwise losslessly normalized payloads or manifests can still fail after a private root is created.
5. The old and new shared models remain disconnected. Protocol 2 is read-only; creating protocol-1 shadow tasks would introduce duplication, cost, authority ambiguity and migration risk.
6. Historical rates embedded in protocol-1 time entries are readable by every active member; time rates are selected when the entry reaches the backend. Both require an explicit product decision.
7. Automation evidence is useful but incomplete: SDK counts are not billed reads, application JSON is not wire bytes, and the current raw evidence archives were not supplied. Device and production acceptance remain open.

**Do not add new infrastructure.** Use the existing Firestore project, Auth, AsyncStorage, local-writer leases, typed records, account scope and journal. Keep Spark, billing disabled, App Check enforcement off until explicitly approved, and no Functions, Storage, Cloud Run, RTDB collaboration mirror, TTL, scheduled jobs, global sequence, per-edit receipt or duplicate task collections. Existing legacy emulator dependencies remain until C9.

## 2. Source identity and evidence

| Check | Independent result |
|---|---|
| Input | Milvayo_SOURCE_20261226_233507_215984.zip |
| ZIP SHA-256 | e518ee1b33725e4f3c73adb176c82447ee019a75d2f212d0ea73edb4a1b32a9f |
| Embedded PACK_ZIP_MANIFEST.json | work, clean, head 892c191758f6fd669308a1d5dc609055a3e74610 |
| Included file check | All 2,067 listed sizes and SHA-256 values match extracted bytes |
| QA source fingerprint | 980804156aaad28673004490a16c90a34a0031cfddf35eb1fa7c2c6e1e79dfec independently regenerated using scripts/qa-runner-common.cjs |
| spark.firestore.rules SHA-256 | 00536aa690ed942bc99102294dd415ebb22cdb38fcd699eac3abe300514678fc |
| spark.firestore.indexes.json SHA-256 | 1beab222c0428823ef3bc5c83db4aed740549bcbc33371eb3758788585216549 |
| Version | 0.8.10 (package.json) |
| Git history and remote | Not independently inspected; archive declares Git head but is not a Git repository |
| Syntax | All inspected Spark, scripts and cloud-test CJS files passed node --check (syntax only) |
| Operation budget inventory | 70 current keys independently counted: 17 offline, 53 emulator; historical 67-key diff not independently available |
| Runtime | Node available; node_modules, Firebase CLI and SDK dependencies not installed. No fresh app/emulator tests run. |

The above hashes agree with docs/qa/spark-foundation/CHUNK-PUBLICATION-CHECKPOINT.md. That document reports 1,425 passed app tests, 525 legacy emulator passes, 8 Spark emulator passes, 170 offline and 530 emulator MOCTEST samples covering 70 budgets, and no regressions across 67 preceding budgets. Do not sum the functional counts as unique tests: the legacy suite repeats some application tests.

The exact raw archives referenced there are:
- functional/2026-12-26T23-11-39-737Z-5484-30d041.zip
- operation-cost/2026-12-26T23-11-46-313Z-5691-75faaf.zip
- operation-cost/2026-12-26T23-11-46-603Z-5692-f208d6.zip

These are not included in the source ZIP and exact-title saved-file search did not locate them. Thus their raw reports, sample rows and test logs are NOT independently verified. The document reports Web/Android bundling and guest-mode headless Chromium, not signed or real-device acceptance; note the existing tour SVG error and DevTools warning. The reported live deployment source/index hashes match the archive. The live ruleset, billing status, region, index readiness and App Check state themselves were not queried here.

Authoritative current source references: AGENTS.md; docs/Milvayo_Development_Roadmap.md (C1–C9 rows 67–75 and immediate package 297–302); docs/qa/spark-foundation/{CHUNK-PUBLICATION-CHECKPOINT,TYPED-PUBLICATION-CHECKPOINT,MIGRATION-STAGING-CHECKPOINT,SHARED-SCREENS-CHECKPOINT,LEGACY-ACTIONS}.md. ARCHITECTURE.md describes an older isolated pilot; don't interpret its historical “not wired” status as today's implementation.

## 3. Findings and exact corrective work

Severity is prioritization for the candidate, not a claim of an actively exploited vulnerability. Unless explicitly marked observed through hashes, findings are static deductions to be confirmed in hostile-client emulator tests.

| ID | Priority | Actual source location | Finding and required direction |
|---|---|---|---|
| A1 | P0 | publicationModel.cjs:10–11,55; publication.cjs:21–24,84–89; Rules:157–179,232,244–245 | Full manifest and repeated comparisons; three independent 100-record limits. Do not just raise the cap. Use a compact bounded proof and paginated export; keep old profile unchanged. |
| A2 | P0 | client.js:78–108; migrationStage.cjs:99–148; ProjectPublication.js:54–63; publication.cjs:112–127 | Resume/cancel require original stage; no owner-side remote cleanup by ID. Pointer is written after local chunks and retained after abort/publish. Make stage lifecycle recoverable, add owner recovery, preserve prior backups. |
| A3 | P0 | Rules:152–154,181–198,213–237; publication.cjs:78–109 | Owner can claim arbitrary valid-hex digest, duplicate order values, noncanonical dates/hierarchy within permitted Rules shape and finalize once address count is satisfied. Honest readers reject mismatches. Explicitly label provenance as importer-attested, not server-certified; harden cheap invariants and test adversarial snapshots. |
| A4 | P0 | publicationModel.cjs:25–64 vs Rules:157–166,201–237 | Preflight round-trip alone is not schema equivalence. Validate all IDs, sizes, enums, numeric types/ranges, UTF-8 byte bounds, date validity, order uniqueness and parent/board requirements **before** creating root. Return exact blocking field; no silent coercion or omission. |
| A5 | P0 | publication.cjs:37–49; client.js:84–105; Rules:157–166,267 | Protocol 2 reserves global root under original local project ID (including potentially predictable imported IDs); prior reservation cannot be overwritten or deleted. This presents collisions/availability issues, not a cross-owner overwrite. New protocol should reserve a cryptographically random cloud ID independently from original source ID, with durable mapping and explicit new attempt after terminal abort. |
| A6 | P1 | publication.cjs:16–28,55–74,99–109 | Reads full root once per chunk; repeat publish reads everything then discovers duplicate. Keep server readback; optimize only where exact proof survives. Investigate a bounded batch for a known, acknowledged next cursor with identity checks; fall back to transaction. |
| A7 | P1 | publication.cjs:112–127; Rules:189–192,248–253 | One-record abort repeats root read/write N times. Batch up to three named reverse deletes with coupled progress and prove no extra deletion. Existing one-step clients must still work. |
| A8 | P1 | transport.cjs:65–73; Rules:254–257 | Discovery reads all matching member roots and filters protocol 1 locally, wasting reads and potentially returning an empty page followed by more results. Avoid duplicative discovery; use explicitly supported protocol/lifecycle predicates or one unified typed listing, preserving authorized query semantics and cursors. |
| C4a | P0 before rich time | taskTime.cjs:32–59; Rules:117–127,306–310 | All active members can read historical rateCents. It is chosen at sync time; do not claim it is draft-time rate. Resolve privacy, currency and version policy before new accounting records. UI hiding is not protection. |
| C4b | P1 | taskSync.cjs:9–91; outbox.cjs:8–98; transport.cjs:35–59 | Existing scoped lease and serial queue are sound starting points. They handle only simple protocol-1 fields. Reuse rather than adding an independent shared task store, second listener or third queue. |
| QA1 | P0 | scripts/run-full-tests.cjs:16–29; scripts/moc-run.cjs:4–28; scripts/moc-scenarios.cjs:10–52 | Test runner checks exit and positive test count, but not expected Spark skip/pass floor. MOCTEST budget checks are max-based, correct for current ceilings, but empty query reads, rejected request attempts and server rules dependencies need separately labeled metering. |
| QA2 | P1 | scripts/qa-runner-common.cjs:fingerprint | Fingerprint covers explicit implementation paths but omits some legacy rules, indexes, Metro config, App.js, assets, docs and other test inputs. Preserve old fingerprint for continuity and add a separately versioned broader inventory; don't silently replace it. |
| S1 | P0 before production | client.js:66–70 and :78–83; Rules:7,258–266 | The application is demo-only, but deployed Rules themselves allow verified clients to create authorized roots. Client guard is not server-side rate limiting. Do not assume a production abuse brake or live feature availability. App Check isn't a substitute for authorization/quotas. |

### What must remain unchanged

- Strict verified Auth and project-scoped roles; no blanket authenticated writes.
- Current transaction semantics and exact replay comparison. A persisted attempted intent is not a fresh intent.
- Three-row upper bound unless worst-case Rules access proof and emulator evidence justify an alternative.
- Original archive, private stage, IDs, labels, historical records and guest/local workspaces.
- Existing protocol-1 supported workflows, protocol-2 readers and prior active/importing/aborting/aborted roots.
- All 70 baseline keys and ceilings; add new ones rather than loosening previous ones.

## 4. Finish Checkpoint A in three small patches

### A0 — Recovery and preflight first (no new cloud schema necessary)

**Files:** publicationModel.cjs, publication.cjs, client.js, migrationStage.cjs, ProjectPublication.js; related existing tests.

1. Make a pure typed validator called by both inspect and prepare. Match the currently enforced Rule bounds including maximum order, key prefixes, reserved IDs, board-default and settings, field allowlists, exact parent relationship, calendar validity, all fields present, and size/precision. Reject unsupported source fields before any remote call. Keep S.pack/unpack canonical equality and archive digest checks; do not replace them with a lossy mapper.
2. Compute the verified plan once per prepare, not repeatedly normalize/digest the same archive. Keep inspect a zero-Firestore operation; repeat preflight when the actual immutable source is selected. Report compatibility as a property of that specific snapshot, not a permanently valid button on a changed local project.
3. Write a versioned, scoped stage pointer with identity before starting chunk writes, then a confirmed locally-ready marker only after local exportVerified succeeds. Recover incomplete local staging if the original source exists. An orphaned partial local stage must be discoverable, resumable or explicitly user-removable; do not enumerate or clear other accounts' storage. Preserve backward reading of old pointer strings.
4. Provide owner-only remote recovery by cloud project ID: use root owner/migration identity from a fresh server read; allow inspection of importing/aborting/aborted states and bounded cancellation without the private stage. For existing protocol 2 the root contains manifest, so no staged archive is needed to remove accepted rows. Keep private records inaccessible to others.
5. Resume with exact original archive: import/re-attach and verify its digest/mapping first. Without original missing payloads, no “rebuild” from the partially committed records; offer export of the verifiable complete snapshot (if complete) or cancel. An interrupted or cancelled snapshot must never become visible to viewers.
6. Distinguish terminal cancelled, published, pending, uncertain and conflict states in UI. Retain local recovery data until explicit owner cleanup or safe export. Provide an explicit “start new shared copy” operation with a new cloud identity in the next protocol; do not reuse a terminal root or remove its tombstone. Existing v2 IDs remain untouched.
7. Keep the existing lease for the full publication operation where practical and assure release on close/error/account switch; avoid two independent sessions preparing the same attempt. Server append is still the authoritative guard on multi-device concurrency.

**Acceptance:** zero remote operations for invalid or unsupported preflight; account scope interruption at each await; restart between pointer/chunk writes; corrupt/missing chunk; owner remote abort without private stage; outsider denied; wrong stage digest refused; local workspace byte/canonical equality; no new listeners.

### A1 — Compact manifest: bounded next-proof instead of full root list

Use a new protocol version for new attempts only; keep v2 shape and decoder. Do not convert old roots in place. Prototype the following small extension in disposable emulator; treat it as a proposed schema, not already proven. If a simpler equally secure layout measures better, document the comparison and use it. Do not implement a collection of manifest documents merely to save root bytes; that adds at least one read/write per segment and would undo chunk savings.

**Recommended constant-size root:** protocol, cloud ID, original source project ID, owner/ACL, name, state, archive digest, total count, accepted count, immutable initial commitment, current commitment, last bounded proof. The last proof contains at most three keys, the offset and following commitment. Bound all field lengths. New import rows retain current typed payload and stable key, with a separate immutable import ordinal. Order *within each kind* remains distinct from import ordinal. Do not add per-row history, receipts, manifests or a second copy of data.

**Construction:**
- Build a deterministic topological row plan: settings first, default board next, boards before their tasks, parents before children. Use an explicit iterative traversal with cycle/missing-parent detection; avoid recursion depth proportional to worst-case source.
- Decide chunk boundaries before reservation (1–3 records, split before a same-chunk dependency). A full single-record v2 fallback is retained for older clients, not used to mutate v3.
- Construct reverse hash chain of exact ordered key segments, each binding offset, count, key list and next hash. Domain-separate by protocol, cloud ID, source ID/import identity and total, including explicit terminal marker. Encode a fixed, unambiguous ASCII grammar (IDs allowlisted) with one canonical hash representation; do not rely on Rules map serialization or JSON property order. Write deterministic JS/Rules golden vectors including edge IDs and terminal cases. Firebase Rules hashing.sha256 returns bytes; validate the chosen representation in the actual emulator.
- Initial root commits to the first hash and total; subsequent root updates disclose only the next bounded preimage. Rules recompute the prior commitment, verify offset matches previous next, count 1–3, exact keys and new commitment; accept the terminal marker only when next == total. Forbid both early end and further append after terminal.
- Couple advancement with named row creation: root update checks each named address absent before and present after (read after data where needed, not an additional redundant exists check). Each row creation independently checks the before/after root, exactly matching key/ordinal and payload type; no extra row, update or replacement. Duplicates across segments fail because accepted addresses already exist. Enforce settings/default board and type-specific order constraints cheaply, plus prior board/parent existence and no same-chunk dependencies. Keep immutable identity/ACL throughout staging. Cross-board parenting policy must match domain rules; do not invent one.
- Worst case budget: three root-level before/after named-address checks = 6; three row creates each old/new root + at most two references = 12; total 18 document-access calls conservatively before caching. Any extra reads must be counted; maximum 10 per individual operation and 20 per atomic multi-write request. Reduce chunk size if proof needs more. Do not increase to four on the basis of cached happy-path behavior.
- The commitment proves the declared **address sequence**, not that a malicious owner uploaded a canonical archive. Keep archive digest immutable and client canonical readback before honest publication and every fresh verified reopen/export. Do not claim server payload certification. If product requires fully trusted canonical payload validation against an untrusted importer, explicitly stop and resolve that trust-model requirement; arbitrary full-project validation is not available from simple Spark Rules. Do not introduce a fake “verified” flag or a paid backend to circumvent this.

**Recovery without source:** import ordinal is rule-bound to the accepted prefix. With a fresh owner read, page accepted rows by ordinal or document ID with deterministic ordering. For abort, use a bounded reverse ordinal page and record exact names in the cleanup checkpoint. Rules validate old row ordinal against the decreasing accepted prefix and post-delete absence, each delete bound to the same old/new root. This is why the ordinal is necessary; a bare rolling hash with no recoverable sequence is insufficient. Do not depend on an unbounded local list or on the original private stage. Evaluate a one-field ordinal index only if required for cleanup; keep large fields unindexed. No additional manifest collection.

**Paged verification:** use getDocsFromServer, ordered cursor, limit at most 100 (smaller if needed on phone). Store seen keys/ordinals or stream into existing local staging batches; enforce each ordinal exactly once, per-kind ordered IDs and total, reject extra/missing rows. Verify initial address commitment by replaying deterministic chunking and canonical digest; verify original project ID round-trip separately from cloud ID. Compare root lifecycle/identity and ACL at final publication; a cancel/ACL race must not yield a partial exported project. Immutable snapshots cannot change, so no global revision counter per row. Export/reopen remains zero listeners. Use page-size and byte ceilings; never use offset pagination.

**Larger fixtures:** 100, 500, 1,000 records plus at least one deep parent chain, broad multi-board and maximum-sized text fixture. Retain a documented tested cap (e.g. 1,000 initial pilot records), not an unbounded upload. Lift the old 100-record limit only for the new proven profile; larger local projects remain supported locally. Measure peak JS heap/AsyncStorage chunk bytes and failure recovery on Termux. If compact root exceeds a proposed 2 KiB JSON ceiling with ordinary IDs or 4 KiB with longest legal IDs + 32-member ACL, inspect before expanding schema. These are candidate targets, not Firebase document size limits.

### A2 — Reduce reads/writes without weakening proof

**First establish A0/A1 functionality.** Then evaluate two independent optimizations; do not make them prerequisites to safe compact publication.

1. **Known-cursor batched append:** existing transaction reads root on every append even when the just-acknowledged cursor is known. A new-protocol batch can set named rows and update root using an explicit identity/offset/preimage marker that Rules bind to current old state. Include immutable expected identity fields in the update so a different reservation cannot accidentally accept same-looking records. Only use after obtaining a fresh server-backed cursor (initial create acknowledgment or successful previous batch). Avoid invoking offline queued batches as if committed, no UI advancement until server success. If rejected/unknown, fetch root, verify immutable identity and exact accepted payload(s) in order, then resume at confirmed cursor. If mixed prefix or ambiguity, stop or reconcile verified prefix; never silently retry fresh intent. Preserve durable exact stage, generation checks, no background replays after account change. If identity binding or crash tests do not pass, keep the existing transaction. Do not alter v2 writer semantics.
2. **Bounded abort chunks:** for v2, root update checks 1–3 adjacent last keys disappear and each delete belongs to exactly that decrement; retain old one-row path. For v3 use immutable ordinal proof. Keep the delete witness small, and require the same identity and bounded count in both root and row Rules. Transition to aborting before any delete. Then reverse cleanup, rooted tombstone at zero; deny append/publish once aborting. Use fresh owner-read recovery if source unavailable. No blanket deletes, no recursive backend, no TTL. A remote abort can at most delete that project's accepted prefix.
3. **Duplicate finalization:** if already published, avoid redundant finalize transaction only after a fresh owner/identity/schema check confirms same fully verified immutable snapshot. Do not skip canonical verification to save reads. Reopen+export can be one explicit verify-and-download operation instead of two full reads; separate later exports must reauthorize. Avoid storing granted snapshots in reusable unrestricted local cache; revocation cannot retract previously exported data, and UI should make that distinction.
4. **Reduce discovery waste:** one bounded project listing with clear protocol/lifecycle categories; incorporate query predicates only after Rules/index and cost proof. Do not add a second concurrent root watcher. Current protocol-1 listing filters after reads; avoid an invisible published project or misleading empty result. Index only fields actually queried.

## 5. Cost model and acceptance budgets

Current success path for N rows and C chunks: root create 1 write; C checkpoint SDK reads + N row writes + C progress writes; final readback N+1 reads; finalization 1 read/1 write. Thus **reads = writes = N+C+2**, zero deletes/listeners/retries on the measured happy path. Reopen = N+1 SDK reads, zero writes. Query minimum reads, Rules, index scans, traffic, retries and Auth are separate.

Reported results from checkpoint (not fresh measurements):

| Fixture | Before R/W each | Current chunked R/W each | Checkpoint JSON download before → after |
|---|---:|---:|---:|
| 4 | 10 | 8 | 1,392 → 708 B |
| 18 | 38 | 27 | 9,926 → 3,902 B |
| 64 | 130 | 88 | 79,414 → 27,430 B |

64 rows: 32.3% fewer reads/writes and 65.5% lower checkpoint download payload. Do not call these real Spark billed savings. At 64 rows C=22, rule-call bound above still applies separately.

Proposed new-profile success ceilings on the benchmark's simple unrelated-task shapes (C includes dependency splits; N counts settings/boards/tasks):
| N | Expected C | Compact transactional SDK R/W each | Optional verified batch SDK reads / writes |
|---:|---:|---:|---:|
| 4 | 2 | 8 | 6 / 8 |
| 18 | 7 | 27 | 20 / 27 |
| 64 | 22 | 88 | 66 / 88 |
| 100 | 34 | 136 | 102 / 136 |
| 500 | 167 | 669 | 502 / 669 |
| 1,000 | 334 | 1,336 | 1,002 / 1,336 |

These are calculated goals, assuming root creation acknowledgment, C independent bounded chunks, all N rows returned, one initial root read + final transaction read, no retries or extra query pages charged at SDK layer. Derive actual C per fixture (the existing profile emits settings/default board first and later tasks reference that board; for 100/500/1000 shapes C=1+ceil((N−2)/3)). Never treat a dependency-heavy fixture as failing because its necessary C is larger. Report actual R/W/D and separate rule-access estimates. Keep paged readback root and row counts within N+2; if extra identity check necessary, disclose plus receive approval before changing budget. **Do not trade data integrity for a budget.**

- New compact checkpoint download target: <= 13,715 application JSON bytes at 64 rows (half current 27,430) as an ambitious prototype target; if proof fields make that unachievable, report actual constant root size and compare the 500/1,000 shapes. Do not claim a measured reduction or expand protocol simply to hit this target. Known-cursor batch should reduce hot-path root downloads to zero after known cursor.
- Abort N accepted rows, one step at a time: N record deletes + N root updates + 2 transition writes; transaction reads N+2 excluding explicit final status read. Three deletes per chunk: N deletes + ceil(N/3)+2 root writes/transaction reads. E.g., N=64, 24 reads/24 writes/64 deletes vs 66/66/64 (plus any explicit status check or v3 proof query reads). For v3 add paged ordinal discovery reads; never conceal them. Prefer v2 direct manifest addressing and v3 exact proof using known cursor if available.
- Normal task create/patch one SDK read + one write; exact replay one read/no write; no root write. Comment create/remove same bounds; time entry 2 reads/1 write, duplicate 1 read/0 writes. Keep these existing budgets; resist extra mirrored counters.
- Shared session existing ceilings: open-and-edit <=6 SDK reads +4 writes; pagination <=4 reads/0 writes; navigation/account-switch 0 reads/writes; reconnect <=2 reads/1 write; peak <=1 listener. These cover specific existing scenarios, not arbitrary feature workflows.
- New profile: <=1 active listener on focused shared working set; publication, export, local edits, idle/no-op gestures = 0 listeners/remote activity unless explicitly opening an authorized view. No extra get+listen on same page.

### Spark capacity and metering

Source cost.cjs models daily 50k reads/20k writes/20k deletes and 1 GiB storage/10 GiB monthly egress; official Firebase docs confirm limits and billing nuances. The 100k user objective describes distributed topology, NOT usage capacity at free tier. For example 1,000-row imports with 1,336 committed writes each would consume the day's entire 20k-write allowance after ~14 successful imports even with no other writes; actual total read allowance may be reached sooner due to dependent reads. Do not shard projects to evade quotas, turn on billing, or claim client throttle prevents malicious verified clients. Expose local budget warnings and pause/retry with bounded jitter on resource-exhausted/offline; retain pending work. Separate intentional publication from routine app use.

MOCTEST should keep original metrics and add:
- actual SDK transaction/batch attempts, committed writes/deletes, rejected attempts and duplicate replay, reads on each retry; query request count, returned docs and empty queries separately (empty query minimum charge is not a returned doc); conservative modeled dependent reads, separately for denied requests and listener reconnection. Do NOT infer billed operations from getDocs result count or full listener array length.
- JSON upload/download, page counts, compact root max bytes and total storage/index estimate. Use a monotonic per-operation meter across the complete begin→publish path, incl setup/recovery, not just the append loop. Preserve current scenario names in scripts/moc-baseline.json. Add new protocol, abort and verify/export scenarios rather than replacing old ones.
- zero remote calls for guest/local preflight and unsupported fields; same-machine paired comparison of v2/v3 on 4/18/64; larger fixtures 100/500/1,000; deterministic long IDs/multibyte and worst-case 3 rows with six separate parent/board references. Record actual C, max/p50/p95/p99 and peak heap. Include interrupted batch, partially committed replay, concurrent append/abort, quota/permission errors, revoke during paged export, and account switch.
- Firestore charges rule-dependent reads in relevant requests, even some denied requests, and empty queries have a minimum charge. Count access-call ceilings conservatively without caching assumptions; separately model likely billing based on distinct reads per request. Never claim that an emulator measures production invoices.

Official references checked during audit:
- https://firebase.google.com/docs/firestore/security/rules-conditions
- https://firebase.google.com/docs/firestore/quotas
- https://firebase.google.com/docs/firestore/pricing
- https://firebase.google.com/docs/reference/rules/rules.hashing
- https://firebase.google.com/docs/firestore/standard-edition

## 6. C4–C9: complete the actual product, then remove legacy code

### C4 — One authoritative editable model

After A, implement a narrow explicit compatible transition for new typed snapshots. Retain decoder and read/export path for v2; do not auto-upgrade, dual-write or mutate an immutable archive behind an old reader. New typed records become the source of truth. Consider v3 separation between import provenance (immutable original digest) and live revision (record-level state); original export uses retained private original, current export generates a fresh checksum. Do not present original digest as verification of edited data.

- Use the existing transport adapter plus taskSync/outbox lease. Map selected typed record to existing intent API, per-record revision, exact field base, actor bound by Auth, lastMutation exact acknowledgment. Avoid project root writes per edit. Support disjoint changes, block same-field conflict, uncertain acknowledgment after intervening edits -> review; no new receipt collection.
- For existing protocol-2 owners use an explicit opt-in new editable copy from verified export or separately versioned resumable upgrade only if backward read/export and rollback can be proven. Do not create shadow protocol-1 tasks for every typed task. Keep source IDs, parent links and source/cloud mapping. Distinguish "snapshot" vs "editable" on UI.
- Expand supported fields in small families, first title/description/status/priority, then dates/board/list/moves/estimates as Rule-enforceable. Test full TaskSheet, Board, Timeline, resources and cost reports. Reuse local domain models, don't implement a second scheduler. Arbitrary dependency cycle proof and unbounded multi-record invariants cannot be delegated to unchecked clients; leave those actions local until there is a bounded enforceable design and actual tests. UI should not claim parity prematurely.
- Mutable paged export: avoid project-wide revision hotspot. Use a documented stable-read strategy (capture bounded revision/key listing then revalidate if necessary; detect concurrent inserts/deletes/edits, fail and retry with explicit limits rather than returning inconsistent backup). Test worst-case read overhead separately. Do not pretend this supplies snapshot isolation if it does not. Prefer explicit owner paused editing/export if no safe cheap shared version exists; Rules must enforce any lock, not just the UI.

**Time/accounting decision before implementation:** retain integer hundredths of an hour and integer minor-unit rates with explicit currency/rounding, only store immutable rate version/source on time entry if all members are permitted to see rate. If rates private, split private rate/cost documents from public time facts; no public cost field that reveals rate. Authorize actor/manager/owner per agreed matrix and deny viewers from private records. Do not assume a private cost calculation can be safely performed by a client without rate access; if atomic creation by the logger is required, resolve policy or defer. Avoid duplicating time facts or project-wide aggregates. Existing v1 exposed rate data cannot retrospectively be made secret; preserve historical data and disclose compatibility implications. Decide whether historical rate is sync-time or approved explicit immutable version at draft time, how correction/reversal works, and named resources/delegation authorization. Do not add billing, FX integration, TTL or background processing. Separate page subtotals from complete totals; use authorized cached complete dataset only when verified complete.

### C5 — Linked lifecycle

Implement bounded tombstones/restore with valid active parent checks for new children; distinguish soft delete (one write) vs explicit physical deletion. Deny stale offline mutation of tombstoned task/project/board and orphaned new notes/time/Canvas. Do not cascade unbounded descendants client-side. Preserve historical references and recovery; keep local-only semantics for complex deletion until policy proven. No blanket access read after revocation. Test delete/edit races, restore collisions, retained prior histories and crash during bounded cleanup. Never delete live records during testing.

### C6 — Canvas

Use typed independent boards/objects/connectors/thread records under project authority. Preserve stable endpoints, geometry, layering and existing gesture logic. Render previews locally; persist only intentional committed gesture (one record write + necessary guarded relations), no frame or drag-loop traffic. Only active bounded board working set subscribed, not all projects/boards. Enforce endpoint existence and active state with bounded Rules checks; do not promise cross-board or arbitrary cascade semantics until proven. Add large object/connector and offline contention fixtures; verify import/export exact geometry and permissions.

### C7 — Governance and remaining workflows

Use docs/qa/spark-foundation/LEGACY-ACTIONS.md as the 73-action ledger. Group workflows by underlying canonical family, not 73 new transports. Project-level member administration and scoped private invitation remain existing starting point; preserve one-time claim coupling, expiration/epoch revocation, role matrix. Shared sprint history must freeze on completion exactly as src/domain/agile.cjs requires; no inferred historical status. Releases, testing/verifications, governance, messages/watch/notifications must remain explicit local-only until each shared invariant is enforceable and evidence-backed. No background fan-out on Spark, global feed/counter, duplicated organization ACL, mock shared data or paid automation.

### C8 — Acceptance before deployment/rollout

Follow AGENTS.md and preserve one cumulative changelog. Real testing is distinct from source and emulator validation. Owner uses Android Termux/Expo Go and browser; no desktop-only workflow:
- Run commands below, preserving existing running sessions/ports; never kill/reuse an occupied emulator.
- Two verified demo accounts on two devices/browser sessions; invitation acceptance, viewer grant/revoke with attempted fresh direct read, offline queue/ambiguous retry, app restart, partial migration resume/abort, export + restore preview, typed edits and concurrent same/disjoint fields, local guest work unchanged, downloaded file handling.
- Real registered Auth email/OAuth consent, native supported providers, signed Android build, attestation with enforcement off. Fix existing tour SVG console error in a separate minimal UI patch only after reproduction; Fast Refresh, Web and native acceptance. Document unsupported native provider behavior rather than fake OAuth results.
- No live stress test on Spark; if production smoke is separately approved, use small isolated non-user-data cohort and explicit zero-billing gate. No live Rules/index deploy from this plan.

### C9 — Retirement

No legacy action can be retired now. Recheck static and dynamic callers, aliases, route/feature flags, tests and scripts against the 73-action register. For each action record replacement accepted on device, local-only equivalent with user-approved product scope, or explicit approved retirement. Drain/export unresolved legacy journals without discarding intents. Test reversible downgrade and backup restore. Only then remove superseded handlers, unused dependencies, routes, legacy config and redundant tests with equivalent assertions. Do not remove local capabilities or historical evidence. No premature merge from work.

## 7. Execution and QA gates

Use user's existing Termux commands from project root (not in shared source copy):

```bash
cd ~/Milvayo
git status --short
git branch --show-current
git rev-parse HEAD
git log -8 --oneline
# If clean and correct work checkpoint, inspect notes and local dependency availability.
# Preserve all existing sessions; don't stop occupied ports.
bash mtest.sh
bash moctest.sh
bash moctest.sh --emulator
npx expo install --check
# Use existing JSX check and Web/Android Metro bundle QA.
# For focused iterations only:
bash mtest.sh --spark-only
```

MTEST runs app, legacy emulator and Spark emulator. Spark is isolated at Auth :9198 / Firestore :8189, project demo-milvayo-spark; legacy demos use their separate configured ports. Do not run against real project IDs. Verify all 8 prior Spark emulator cases actually ran, not skipped; app/legacy expected skip counts by phase, total nonzero pass, fail/cancelled/todo zero except documented legitimate non-applicable cases. Report actual suite inventory and new test names (monolithic test cases may need named subtests). Avoid hiding tests in unsupported environments. Full acceptance requires all three phases, offline MOCTEST and actual emulator MOCTEST, not only focused runs.

Preserve file path comments, package/lock/app version alignment if version changes, and existing Metro setup. New tests belong in existing app/domain/store/cloud/UI groups. Extend the existing rules-unit-testing emulator tests rather than inventing another harness. Read bundled Unslop before UI modifications and perform the before-audit required by AGENTS.md.

**Hard negative-test matrix:** wrong owner/unauthenticated/unverified; guessed/stolen project ID; changed digest/root ID/ACL; duplicate keys across chunks; malformed key, row order or proof; wrong next offset, early/end marker and chain mismatch; skipped or extra row; same-chunk missing and cross-project board/parent; arbitrary imported actor label used as access; accepted row update/delete; invalid dates/oversize payload; cancellation competing with append/publish; replay after partial/mixed acknowledgments; restart and lost stage; re-grant identity; revoked viewer fresh direct get/list; stale offline account; protocol 1/2 historical fixtures; unsupported rich archive. Tests must assert accepted state/data after every denied atomic request. Verify rollback keeps partial and published data usable.

**Evidence:** archive MTEST functional, offline MOCTEST, emulator MOCTEST output separately; each has identical source fingerprint computed after last code edit. Include raw samples and baseline comparison (all 70 keys retained). Report source/Rules/index hash, commit candidate, fixture size/actual chunks, SDK counts vs estimated dependent reads vs any separately verified live metrics, payload vs wire, peak listener/heap, Pass/Fail/Not run for device gates. Never fabricate a test result or delete a failing test to obtain green.

## 8. Rollback contract

- Preserve 892c191, 1945a0f and preceding milestones. Do not commit, push, merge or deploy automatically; request user approval per AGENTS.md.
- Keep protocol-2 app/rules compatibility. Revert to 1945a0f rules only paired with one-record writer if reverting current chunk code, as the chunk checkpoint itself documents. Current v2 stages/snapshots retain their existing shape.
- New v3 data cannot be assumed readable by old binary/rules. Keep new profile behind a default-disabled candidate flag; do not turn it on against a live project before verification. Provide a tested compatible recovery reader/export/abort path and additive rules version supporting old and new data. After v3 roots exist, rollback means disable new writes while retaining compatible read/abort/export support, not blindly reinstall rules that make new data inaccessible. Produce exact rollback patch and commands and test them with disposable fixtures.
- Preserve original local projects, AsyncStorage journals and private stages. Never clear app data, remove cloud tombstones, reset accounts, change billing/App Check or delete user data during rollback.
- If a new candidate cannot satisfy proof/cost/rollback, leave the flag off and report blocker; don't ship half-working migration.

## 9. Codex handoff prompt (copy entire block)

```text
Continue Milvayo on branch work from checkpoint 892c191 (full SHA
892c191758f6fd669308a1d5dc609055a3e74610) or a newer verified descendant.
Read AGENTS.md and this audit, the current roadmap, C3 chunk/publication/
migration QA, the 73-action legacy register, tests and actual source.
Confirm the source state before edits; newer evidence supersedes this audit.

Objective: complete Checkpoint A / C3 safely and leanly, not merely reduce
numbers or increase limits. Implement A0 recovery and strict preflight first.
Then prototype compact proof/ordinal publication as a backward-compatible,
new opt-in protocol with bounded chunks and paged verified export. Source
identity/remote attempt IDs must remain distinct, existing local IDs preserved.
Do not mutate existing protocol-2 docs or require original device to cancel.
Preserve verified source, account-scoped durable stage, editor lease, exact
payload retry, no partial publication, old protocol readers, original backups
and all rollback checkpoints. Use the existing Firebase Auth, Firestore,
AsyncStorage, typed codec, journal and UI; avoid extra collections/protocol
services unless the proof and cost comparison requires one. Existing three-row
bound is mandatory until worst-case Rules tests prove another bound.

For compact manifests, prove exact committed address progression and ordinal,
explicit terminal, no duplicate/extra/missing rows, prior dependencies,
recovery from interruption, owner-only bounded cleanup without private local
source, and exact canonical archive readback. Clarify that Rules prove
structural/address completeness; client checksum is not server certification.
Test malformed owner-authored snapshots. Do not remove verification for speed.
Retain safe tested maximum; add 100/500/1000-record and deep chain fixtures.
Try known-cursor atomic batch only if identity binding and exact replay after
lost acknowledgment are proven; otherwise keep transaction. Batch abort
up to three if safe. Do not add extra listeners or per-edit root writes.
Keep Spark billing disabled, no paid features, Functions, Storage, Cloud Run,
RTDB mirror, TTL, new dependencies, global counter, duplicate authoritative
records or fake results. Use only dedicated demo emulator endpoints.
Do not commit, push, deploy, merge, alter live Firebase state or enable App
Check enforcement. Ask before any such action.

Keep all 70 existing MOCTEST ceilings identical. Add scenarios, raw evidence
and end-to-end budgets per this report (distinguish SDK R/W/D from billed
reads, estimated Rules dependencies, JSON vs wire bytes, retry/denial,
listener count, local storage/heap). Verify MTEST app + legacy + Spark, both
MOCTEST modes, npx expo install --check, JSX, Web/Android bundle. If occupied
ports, missing tooling or device gates prevent execution, report Not run/
Blocked and preserve existing session; no fabricated pass. Test actual
hostile-client Rules, not just mocks, and record source fingerprint + rule
and index hashes. Provide exact rollback and export recovery for new data;
keep candidate off until gates pass.

After Checkpoint A passes and is reviewed, progress incrementally C4 unified
editable records through existing transport and scoped journal, no shadow
task collections; C5 bounded lifecycle; C6 Canvas; C7 governance; C8 actual
device and cost/security acceptance; C9 legacy retirement only after each
of 73 actions has accepted parity, approved local-only disposition or
approved retirement. Before expanding time/accounting, obtain owner decision
about historical rate visibility, currency, version/precision, sync-time vs
draft-time and delegated logging. Do not silently import/drop unsupported
fields or historical records. No root-wide revision hotspot per edit.
Maintain one changelog, update roadmap and QA as each bounded checkpoint
passes. Return concrete changed files, data model proof, measured budgets,
test and device status, risks, rollback and a concise next checkpoint.
Stop before deployment or destructive operations.
```

**Recommended stopping point for the very next Codex session:** A0 + a tested A1 protocol prototype and measured comparison. Only integrate a new candidate writer after proof and rollback acceptance; defer C4–C9 implementation rather than mixing into a large patch. The cost ceilings for new larger fixtures, compact root and optional batch are proposals subject to genuine measurement; the 70 existing ceilings are not negotiable in this plan.

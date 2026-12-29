# C6 shared Canvas verification

The development candidate is unstaged on `work` at C5 commit `968044e71c369fc5f92334926844ca02f4af2c22`. The original C6 baseline passed automated verification. The final corrections and their evidence are recorded below.

## Model and compatibility

- Canvas opens shared projects explicitly from the existing library. The editor reuses the local Canvas rendering and gesture paths. Shared commands persist through the account, project and board outbox. Camera position stays in scoped device storage.
- The project ACL governs one board header and one typed row collection per board. An ordinary content mutation addresses only its named rows. Board archive freezes content writes without cascading through rows. Endpoint and thread relationships use current lifecycle epochs. Owners and managers can archive or restore boards.
- The shared working set is bounded at 1,000 rows and 8 MiB. Pages contain at most 100 rows and the session watches one page at a time. Earlier pages remain cached. Malformed opaque payloads are withheld from the editor and prevent a complete verified view.
- Checked copies use an explicit new board ID and a private owner-only stage. The original file and attempt binding are durable before reservation. The Rules enforce exact new named rows and monotonic ordinals for an accepted chunk. The client verifies the original archive digest and a complete staged reread before publication. Firestore has no independent proof of historical provenance or of the client checksum.
- Verified export scans the current board twice, compares the observed rows and parent metadata, and includes exact stored lifecycle and timestamp fields. Archived data remains in the verified file. An active-copy import discloses retained history and gives its copied messages authenticated importer attribution with a separate provenance label.
- Existing local Canvas and its v1 backup format remain available. Local archive creation, camera position, guest editing and local backup stay local. Live sources outside the supported shared project/task profile require an explicit snapshot. No existing legacy action is retired.

## Security and cost evidence

A focused test passed four-row frame creation, one-row edits, exact replay, endpoint creation in the same transaction, orphan denial, a checked hidden import, cancellation, conflict recovery, and current role and task generation checks. The earlier MTEST failed C6 when the general create predicate exceeded the Rules engine's 1,000-expression limit. The revised create and update proofs distinguish record creation, ordinary mutation, frame commands and stage progress.

The frozen-source offline and emulator MOCTEST runs passed. Offline coverage produced 320 samples across 32 scenarios. The emulator run added 1,565 samples, including 564 Canvas samples. All 211 definitions passed. The 141 original definitions, version and status compare equal to the C5 baseline.

| Measured scenario | SDK reads | Committed writes | Deletes |
| --- | ---: | ---: | ---: |
| Ordinary move, resize or multi-field update | 1 | 1 | 0 |
| Exact replay or detected overlap | 1 | 0 | 0 |
| Four-row frame create, move, resize or archive | 4 | 4 | 0 |
| Detach one group member | 2 | 2 | 0 |
| Verified export, 1,000 rows | 2,004 | 0 | 0 |
| Publish, 12 rows | 29 | 18 | 0 |
| Publish, four-row group | 10 | 7 | 0 |
| Publish, 100 rows | 235 | 136 | 0 |
| Publish, 1,000 rows | 2,335 | 1,336 | 0 |

The cost runner asserts the exact write paths for ordinary row changes. It separates listener snapshots and changes from explicit reads. At 1,000 rows, the page scenario observed 2,000 listener documents across callbacks and a peak of one active listener. The application JSON proxy was 1,524,024 download bytes for those callbacks. The terminal empty page proved the working set was complete. Ordinary moves had a median of 37.1 ms and p95 of 123.4 ms over ten emulator samples. The single 1,000-row import took 30.6 seconds and the single 1,000-row verified export took 8.1 seconds. MOCTEST records p99 and JSON byte maxima for every scenario. The listener figures reflect SDK deliveries. Each ordinary server write can also depend on the project and board before and after, with additional reference paths for a connector, thread, source or frame. These are Rules dependency paths. They are separate from measured SDK counts and do not establish billed reads, network bytes or production capacity.

## Frozen source and raw QA archives

Full MTEST passed 1,488 application tests, 555 legacy emulator tests and 16 Spark emulator tests, with zero failures. The runner recorded 28 application skips and 12 legacy emulator skips. The Spark emulator phase had zero skips.

- MTEST `qa-evidence/functional/2026-12-29T00-24-31-854Z-15670-199106.zip`, SHA-256 `44c2feb0558d27b56d251c317acae7e77b39124062a93eb9681b14f6972e9add`

- Source fingerprint `42d583511b90346cd599bba731a5099f57af8041af44af711ffa2d2709ef592a`
- Expanded source fingerprint `4b4cf08e1652ffee5e13dc9b6662ad88fe2cbbcae6673535dabd9963da9d4eee`
- Rules SHA-256 `0c7bd2c40fd495754ce6e3be59a5dedc1a6cfe6850d141799e34d7b25ea91929`
- Indexes SHA-256 `e82e606e1262eebf5a3d34556ca5794a1a4b18e9103821f2cd09acb5aa021aa2`
- Budget file SHA-256 `5dde69fd4f117b3f90de0553cce34363cbfc31bf3bac4f0fa9c52dcbb70b9913`
- Offline MOCTEST `qa-evidence/operation-cost/2026-12-29T00-13-47-118Z-11689-f799b1.zip`, SHA-256 `9627be7f181e1634d3f10946038e8944fc21a6ed628362a4dde0268b1434bd38`
- Emulator MOCTEST `qa-evidence/operation-cost/2026-12-29T00-13-48-385Z-11700-53a740.zip`, SHA-256 `82951ca3c0d9648aa067a40acfa8749c627aad19e0534668030587350d3ee31d`

All three archives unpacked successfully. Functional totals were independently matched to the raw test logs. Their source inventories and both fingerprints were independently recomputed. Sample maxima and latency summaries were regenerated from the raw rows. Emulator samples also matched the raw SDK instrumentation log. The Auth and Firestore emulators ran on loopback ports 9198 and 8189 in `demo-milvayo-spark`.

## Files and Rules dependencies

| Area | Files |
| --- | --- |
| Shared records and recovery | `src/cloud/spark/canvasModel.cjs`, `canvasTransport.cjs`, `canvasStage.cjs`, `canvasSync.cjs`, `client.js`, `outbox.cjs` |
| Existing Canvas and archive entry | `src/screens/canvas/CanvasEditor.js`, `CanvasLibrary.js`, `CanvasExports.js`, `SharedCanvas.js`, `src/canvas/importBoardFile.js`, `src/domain/canvas.cjs`, `src/app/ModernApp.js` |
| Rules and indexes | `spark.firestore.rules`, `spark.firestore.indexes.json` |
| Cost and source evidence | `scripts/moc-canvas.cjs`, `moc-scenarios.cjs`, `moc-run.cjs`, `moc-baseline.json`, `qa-runner-common.cjs` |
| Model, emulator and screen tests | `tests/cloud/spark-canvas-model.test.cjs`, `spark-canvas.emulator.test.cjs`, `tests/ui/spark-canvas.test.cjs`, `canvas-library.test.cjs` |

An ordinary standalone object write depends on the project and board before and after, for four logical access paths. A connector adds the prior and subsequent endpoint paths, for up to four additional dependencies. A reply checks its thread and its anchor where present. The frame proof checks the named members in the same commit. The member checks use the paired frame write for authorization. Stage appends depend on their coupled header transition and explicitly named row creates. These counts describe the checks in the Rules. Access caching and actual billable reads were not measured.

## Build, device and rollback

Web and headless guest navigation to Tasks and Canvas passed. Android JavaScript export passed with `--no-bytecode`. The native Android host cannot run Metro's prescribed Hermes compiler, so Android Hermes bytecode export is blocked in this environment. Interactive browser, Expo Go, Fast Refresh, two-device collaboration and native file-picker acceptance are Not run.

To accept on devices, open the demo emulators with two verified accounts. In the existing Canvas library, select the shared project, move a grouped frame, post and resolve a thread, take one client offline, and check retry and conflict review after reconnecting. Revoke the account while the board is open and check that its shared content closes. Verify backup download, re-attachment from the exact file, and source-free cancellation. Keep live Firebase configuration unchanged during this acceptance.

C5 is the rollback boundary. Preserve uncommitted work before applying any reverse patch, or open C5 separately. No cloud migration or live configuration change was made.

The [C6 rollback package](../../../qa-evidence/functional/C6-canvas-local.zip) contains the cumulative forward and reverse patches and their SHA-256 manifest. Both directions were verified against C5 and the working candidate in a scratch checkout. The two prior C5 rollback archives were also checked and reconstructed.

## Final corrections

The frame join, detach and transform proofs still pair each member write with its atomic frame write. A live task member also requires its exact task and captured epoch. A live project member must name its own project. Task paths derive from the authenticated project and canonical task ID. The emulator exercised a frame with three distinct task sources through join, move, resize, detach, rejoin and archive. It rejected a direct SDK batch missing one task reference and rejected each obsolete task epoch after archive and restore. These successful atomic commands exercise the emulator's expression and access budgets. The extra Rules dependencies are each live task's before and after state. They are separate from SDK reads. The tests did not measure billed reads or cache effectiveness inside Rules. The documented limits are 1,000 expressions, 10 document accesses per operation and 20 per atomic request. [Firestore Security Rules limits](https://firebase.google.com/docs/firestore/security/rules-structure#security_rule_limits)

Text, labels, comments, replies, board titles and gesture commands retain a scoped editing basis. Each basis contains the relevant rows, original field values and source epochs. Staleness known from the verified working set moves the original intent into local review without contacting Firestore. The editor clears shared content on listener failure and keeps its current account's unsaved draft available to copy, save for review or discard. It uses the same dismissal guard for the error screen and the editor. A successful save for review waits for the scoped journal. Authorization changes close the old account's editor.

Header operations use the existing board-scoped writer lease and outbox. Creation reserves an ID locally before the first transmission. An uncertain retry reads that exact document, acknowledges a matching creation, resends the same payload when absent and eligible, or keeps a conflicting result for review. The owner and authorized editors can read an absent named board to recover an attempt. Existing published and hidden-board authorization remains in effect. Rename, archive and restore use one header transaction. Ordinary content edits update only their named rows. The Web and native surfaces keep the final gesture preview while its exact local receipt is pending. The existing optimistic projection and verified listener revisions reconcile acceptance. Storage failure rolls the preview back while retaining the intent.

The correction uses the existing editor panels and recovery controls. The before-audit kept existing spacing, neutral colors, icons, typography, layout, visual detail and motion. Copy changes identify the failed access and available draft actions. Product direction remains a project collaboration workspace, with a calm and precise character, a technical workbench setting, the Canvas as the content focus and the existing accent for selection.

The incremental source patch covers `spark.firestore.rules`, the Canvas model, transport and session, the Spark client directory adapter, `SharedCanvas.js`, `CanvasEditor.js`, `CanvasCommentBubble.js`, both Canvas surfaces and the gesture ledger. The regression changes use the existing Canvas screen and gesture harnesses, the Spark Canvas emulator test and the MOCTEST runner and budget fixture.

The historical evidence above predates these corrections. The incremental rollback boundary is the original `C6-canvas-local.zip`. The cumulative boundary remains C5 at `968044e71c369fc5f92334926844ca02f4af2c22`.

### Corrected candidate operation costs

Offline MOCTEST passed 330 samples across 33 scenarios. Emulator MOCTEST passed the same offline coverage plus 1,625 emulator samples. All 218 budgets passed. The 211 previous definitions, version and status match the initial C6 budget file field for field. Its SHA-256 was `5dde69fd4f117b3f90de0553cce34363cbfc31bf3bac4f0fa9c52dcbb70b9913`.

| Scenario | SDK reads | Committed writes | Deletes | Transactions | Retries | JSON up/down bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary move | 1 | 1 | 0 | 1 | 0 | 496 / 765 |
| Exact row replay or overlap | 1 | 0 | 0 | 1 | 0 | 0 / 757 |
| Three linked children, frame join | 4 | 4 | 0 | 1 | 0 | 2,567 / 2,556 |
| Three linked children, frame transform | 4 | 4 | 0 | 1 | 0 | 2,388 / 3,463 |
| Linked member detach | 2 | 2 | 0 | 1 | 0 | 1,133 / 1,692 |
| Initial board creation | 0 | 1 | 0 | 0 | 0 | 434 / 0 |
| Exact board creation replay | 1 | 0 | 0 | 0 | 0 | 0 / 526 |
| Board rename | 1 | 1 | 0 | 1 | 0 | 277 / 526 |
| Header exact replay or conflict | 1 | 0 | 0 | 1 | 0 | 0 / 525 |
| Archive or restore with 1,000 rows | 1 | 1 | 0 | 1 | 0 | 401 / 742 |
| Gesture preview, local enqueue, header restart, known stale draft and dismissal | 0 | 0 | 0 | 0 | 0 | 0 / 0 |

These figures are maxima over ten samples per listed scenario. None of the isolated mutation scenarios started a listener. Verified listener confirmation delivered one callback with 13 document snapshots and one change, with zero explicit SDK reads. The measured reconnect used two SDK reads and two callbacks containing 26 document snapshots, with a peak of one active listener. No document mutations occurred on either path. Linked frame join and transform p95 were 192.43 ms and 100.17 ms on the emulator. The SDK meter records JSON payload size and listeners separately from Rules dependency accesses. Billing, wire bytes and production latency were outside the gate.

### Corrected source and build evidence

- Primary source fingerprint `f90256601344ca051cbc2ac4be734d8118c6f87ba215932339bd3a7001ec3991`
- Expanded source fingerprint `282dd97c74dcaf21693faa58ca4a2d421aab96487edb39c31d20b8c880bf5651`
- Rules SHA-256 `3938346bee0f83fac146a7c176e45e471b8cd54b76daed7e4504b07192d2fd54`
- Indexes SHA-256 `e82e606e1262eebf5a3d34556ca5794a1a4b18e9103821f2cd09acb5aa021aa2`, unchanged from the C6 candidate
- Budget file SHA-256 `767f07c6e0a6308eeba70b10530ccdcc834c2b57dee1675893164b8ecac5ce61`
- Offline MOCTEST `qa-evidence/operation-cost/2026-12-29T12-43-43-786Z-18237-c98b26.zip`, SHA-256 `1e562a9a2c315fc4602d99fc48ea4009597efca19dff4e5f1e36001cbe89cdb2`
- Emulator MOCTEST `qa-evidence/operation-cost/2026-12-29T12-46-54-765Z-23439-8476f6.zip`, SHA-256 `6818404bc808fe5520e514fac86605d687ce3f02b8342ee2ae9691e94fcd7641`

The offline Expo dependency check and JavaScript/JSX parsing passed. Metro exported Web JavaScript (4,763,734 bytes) and Android JavaScript with `--no-bytecode` (5,173,154 bytes). Headless Chromium passed onboarding and opened guest Tasks and Canvas. The standard Android export reported `Unsupported host platform for Hermes compiler: android` on Termux. Interactive browser and Expo Go flows, Fast Refresh, signed Android/device acceptance, two-device collaboration and native file handling are Not run.

Full MTEST on the same frozen source passed 1,494 application, 555 legacy emulator and 18 Spark emulator tests. There were zero failures, 28 application skips and 12 legacy skips. Spark recorded zero skips. The functional archive is `qa-evidence/functional/2026-12-29T12-56-09-639Z-29442-387cf4.zip`, SHA-256 `50db04198fed480fcb429632daadb7b4ba401d7b5aa7951331f6065cfa1fe9df`.

All three corrected archives passed ZIP validation. Both inventories matched all frozen source bytes. Functional counts were recomputed from the raw logs, and cost summaries and ceilings were recomputed from the raw samples. The emulator samples also matched the SDK instrumentation log. The QA report, roadmap and changelog are outside the runner inventories.

The [final corrections rollback package](../../../qa-evidence/functional/C6-final-corrections-local.zip) includes verified cumulative and incremental forward and reverse patches. In a scratch checkout, the incremental reverse restores the original C6 candidate and the cumulative reverse restores C5. The corresponding forward patches reproduce the corrected working tree byte for byte. Keep the original C6 rollback ZIP and all raw QA archives for review. The corrected candidate remains uncommitted and unstaged on `work`.

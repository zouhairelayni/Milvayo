# C10 controlled testing · authentication only

## F05–F09 · Hosted authentication gateway

The owner replaced hosted guest access with mandatory verified Firebase sign-in. This supersedes earlier hosted guest acceptance and deferred Auth activation. Local-only and explicit emulator development profiles retain guest access. The original Web Google sign-in was owner-reported successful before this correction. Provider mocks and emulator identities do not establish device acceptance.

### Interface and access

Before review, the workspace fold mixed sign-in with navigation. Spacing extended below short viewports, the form competed with workspace colors and controls, password visibility was missing, local continuation was ambiguous, and the screen lacked an independent heading. The reference was RIVNA AuthView's compact grouping and keyboard-aware structure. Applied Damir Sokolovsky’s Unslop review standard (CC BY 4.0).

- Product — precise independent project workspace.
- Character — calm and dependable.
- World — a quiet workbench.
- Moment — verify identity before mounting workspace content.
- Signature — the Milvayo board mark, coral theme and existing type.

Safe-area scroll layout, existing buttons and theme colors, labelled eye controls and a bounded column support narrow and wide screens. The form has no workspace chrome or extra motion. Settings keeps security and logout. The live build excludes the legacy connection panel and refuses legacy session connections. Development identifiers still exist in profile validation and compatibility code. No credential, local database or journal migration is required. Device-local projects remain device-local and are not assigned to the first account to sign in.

Auth restoration precedes the store. Offline recovery from a network error is limited to the restored verified Firebase user or an already verified session. It cannot issue a verified collaboration scope. Other restoration failures keep the workspace closed. A changed UID remounts the workspace. Auth sessions never request project publication.

Google-only users with verified email can skip password creation or open it from security settings. Firebase linking checks the original UID, email, provider and generation, requires a recent login, and uses Google reauthentication when needed. A successful link requires reload, forced token refresh and both provider entries. No application password or credential storage was introduced.

### Regression findings

The initial session guard assumed a process global in the legacy VM. The store now supplies the hosted flag. Chromium initially reused old guest HTML while installing a new cache. The worker now reloads the HTML during install. The previous cache was replaced in an upgrade from the actual 250-file guest artifact. Existing open tabs need a reload after update.

Firebase Tools 15.38.1 rejects Google-first password linking on the same email. Its emulator checks email uniqueness before resolving the linking ID token. Tested refusal and unchanged UID. The emulator also verified both login methods resolve to one UID when linked in the reverse order. The controller success test uses a provider double. Genuine Google-first linking remains an explicit acceptance requirement. No alternate account creation or reset fallback was introduced.

Local Chromium verified 320px and desktop layouts, password visibility, recovery navigation, browser back, deep link with history and local preferences, no workspace flash, service worker replacement and signed-out offline reload. Local-only and demo guest tests exercised Tasks, Canvas and offline reload. Expo Go, Fast Refresh, device keyboard, signed runtime, installation, hosted provider linking and genuine attestation on the corrected build remain untested.

### Controlled deployment and rollback

Deploy only Hosting for milvayo. Hold Firestore at deny-all ruleset 1dec6914-462e-40ce-827d-3c7308679789. No collaboration window is open. The previous Hosting version 1016a17076c76217 permits guest access. Disable the test site if the new gateway fails and keep denial active. Do not silently re-enable hosted guest access. Apply the verified reverse patch from this correction in a clean checkout for source rollback. Protect device-local work before clearing client data. The earlier APK permits hosted guest access and must not be used for this acceptance.

### Frozen verification

- Focused tests passed 202 with 18 emulator exclusions. MTEST passed 1,538 application cases with 34 emulator exclusions, 575 legacy cases with 18 Spark exclusions, and all 33 dedicated Spark cases. No failures. The initial password assertion was updated to require autocorrect and spelling protection for revealed passwords too.
- All 11 gateway scenarios ran ten times each with zero instrumented Firestore reads, writes, deletes, transactions and listeners. The controller doubles counted one Google adapter call, three Auth calls for successful linking including reload and forced token refresh, one for rejected linking and one for logout. The other paths made no provider calls in the fixture. App Check requests, wire traffic and production billing were not measured by this harness.
- Expo dependencies, native module discovery, 735 JS/JSX/CJS parses, Web and Android Metro exports, signed-out Chromium checks and local and emulator guest navigation passed. Only the test assertion changed after bundle export, confirmed by inventory diff. Android compilation is an independent GitHub Actions step.
- Original 301-definition SHA-256 `273fed3366d1d2d307f1603e181ecabef846c06a551fcb56026a5217d021500b`. Canonical Rules and indexes unchanged. Web ZIP SHA-256 `28210a1532b6512a39c57f4a9f028c0f129796e8f1da06d4bcadfa12c498577f`.
- Source fingerprint `e6b3bf9c584a36e39719c311d3f7ba13d05ac3879c8bbb4597d1de71140200e7`
- Source fingerprint `79e41aa383451a73bb957ca02f73f9eb960b7d662a2e039e8b7ac4a69fde8271`
- mtest evidence `qa-evidence/functional/2026-12-31T16-02-01-243Z-18971-7ae72a.zip` SHA-256 `d75eb763269ff543c7275a6d01ea08fbc69f2d7f4671046e99f0b0bdc60caf06`
- offline evidence `qa-evidence/operation-cost/2026-12-31T16-01-58-710Z-18958-842352.zip` SHA-256 `8daa22675b3c5370540fe77863d71f0bc52259c2c86b838cf24db54544761fef`
- emulator evidence `qa-evidence/operation-cost/2026-12-31T16-20-06-312Z-5963-834a5b.zip` SHA-256 `1644a4cc13cb79f16396147da593cd6f253329bc54b69ecba3be71d5d499b3e7`

## C10 contained authentication pilot · 31 December 2026

Owner confirmed isolation and accepted missing aggregate telemetry for containment and authentication. Console reported No Data. Unavailable usage remains unknown. Android Play Integrity registered. Firestore deny-all active, anonymous synthetic lookup denied. Hosted Web guest Tasks, Canvas, service worker control and offline reload passed in headless Chromium. Physical sign-in, attestation and account isolation pending. Collaboration remains closed. This entry supersedes earlier holds for containment and Hosting.

Android v1 readback after scoped v1beta PATCH confirmed allowUnrecognizedVersion true, requireLicensed false (default omitted under accountDetails), MEETS_DEVICE_INTEGRITY and 3,600-second TTL. The original signing SHA-256 and Web site key binding matched. Billing and enforcement remain disabled.

Firestore cloud.firestore switched from 3c5e543e-6644-402f-9433-b5fe3bd51192 to 1dec6914-462e-40ce-827d-3c7308679789 at 15:23:13 UTC. Single deployed source SHA-256 `0ac74054628e6fd0739dab385c6745cd905eb242c371723bb09a5e00acf9b8d0` matched before and after Hosting. One anonymous GET at a fresh random project path returned 403 PERMISSION_DENIED. Reserve one read conservatively for this probe. No application writes or deletes.

Hosting release 1798730622354000 omitted 19 bundled TTFs through the node_modules ignore glob. Corrected the temporary deployment filter. Active release 1798730654932000, version 1016a17076c76217, matches all 250 ZIP files plus two Firebase-managed initialization endpoints. Archive SHA-256 `e77e5cae3c108a97979e4108db6b69e1691e6005114e5146b61efb1593b492d1`. Browser transfer observation 996,270 bytes from the guest harness excludes unobserved traffic and is not a billing measurement. Reserve 12 MiB of the 50 MiB cap for this check.

Rollback evidence in qa-evidence/functional/C10-live-0fa406e. Keep denial active. If restoration is needed, verify deny.rules against the digest and deploy only firestore:rules with deny.json targeting milvayo, then verify the active source and refusal. No prior working site existed. Disable Hosting on milvayo if unsafe and clear installed clients' cached site data only after protecting private local work. Never restore the incomplete release or historically permissive Rules. Keep enforcement off. Do not generate the cohort window until authentication and security pass.

## C10 signed build · 31 December 2026

Published the Kotlin coroutine correction on work at `0fa406e6f55e8d10cfd916ada28d9660cea8c538`. [Run 52986836610](https://github.com/zouhairelayni/Milvayo/actions/runs/52986836610) passed. Signed ARM64 live-test APK 0.8.10 (100) verified. All 301 budget definitions and canonical Rules and indexes match the reviewed source. Deployment and device acceptance await quota confirmation.

APK SHA-256 `625bf00c229322b53bcb0f63e5f62f64492077933d59b3e5c22a0edd4e4d90e1`. Package com.milvayo.projects. The workflow inspected the merged manifest for cleartext denial and absence of a network override. Local apksigner confirmed SHA-1 `834d081437adba0f17738ecf8c6e06b208255526` and SHA-256 `23f819ea5ceaee57d1c2274099386ce2fc3531b05eeafea6cab5ea996edbb0f4`. Verified ZIP integrity, ARM64-only libraries, both Expo registration names, Credential Manager, Play Integrity and packaged Hermes magic and hosted configuration. Physical login and attestation remain untested. The only source change since Web export was Android Kotlin. The reviewed Web ZIP and deny-all hashes still match. See [quota evidence](C10-QUOTAS.md). Earlier build results follow for history.

## C10 Android build and Web App Check · 31 December 2026

Published Gradle module version 1.0.0 at `47ad1d2dcbee9fc34f9c1f684f34be0da8deaeef`. [Run 52983290760](https://github.com/zouhairelayni/Milvayo/actions/runs/52983290760) passed autolinking and failed Kotlin compilation at the Google credential clearing coroutine. Local explicit zero-argument fix pending signed build. All 15 focused JS tests passed. No APK produced.

Enabled reCAPTCHA Enterprise and verified one score key bound to the existing Web app for milvayo.web.app and milvayo.firebaseapp.com. Billing disabled and Auth and Firestore enforcement off. Owner confirmed isolation. Quota evidence pending. No deployment, enrollment or interactive acceptance.

Updated Web ZIP SHA-256 `e77e5cae3c108a97979e4108db6b69e1691e6005114e5146b61efb1593b492d1`. Public configuration and site key verified in bundle. Guest Tasks, Canvas and service worker offline reload passed locally with 4,848,015 bytes local transfer. Genuine attestation remains untested. Monitoring returned administrative database metrics only. Missing document, Hosting and assessment series do not establish usage. Prepared isolated Hosting and deny-all selectors. Keep Firestore denied on rollback and disable the test site if no previous Hosting release exists. Earlier status follows for history.

## Publication and live preflight · 31 December 2026

The owner approved F01–F04 and controlled authentication. Published work at `2576e3c2b073faac44daa141c4c28dcf01f399f5` after matching both inventories, raw archives, three bidirectional patch pairs, ancestry and all 301 budgets. This update supersedes earlier approval status below.

Verified historical v0.5.59 via apksigner and registered both missing certificate hashes for com.milvayo.projects. Firebase listed both and returned the matching Android OAuth SHA-1 binding and existing Web audience. Email/password, Apple and Google enabled. Authorized domains are localhost, milvayo.firebaseapp.com and milvayo.web.app. Consent and actual redirects remain unverified. Billing disabled. Auth and Firestore App Check unenforced.

Configured the two public client API key variables for the reviewed workflow. [Run 52981777087](https://github.com/zouhairelayni/Milvayo/actions/runs/52981777087) passed signing key setup but failed Expo autolinking due to unspecified Gradle project.version. No APK or packaged Hermes evidence. Local fix matches module package 1.0.0. All 15 focused auth tests passed. Native compilation pending.

Hosted-profile Web ZIP SHA-256 `30c4d3211961583cc82bc897af2025d7a299cadb2ea5b8b356ebfdaf785ea833`. Confirmed compiled public config, guest Tasks and Canvas, service worker cache and offline reload locally. Local transfer 4,847,663 bytes. Web attestation requires a verified site key. Enterprise key lookup returned 403 with API disabled or unused. Rebuild with the verified site key before deployment.

Monitoring returned no 24-hour usage series for Firestore operations or Hosting transfer. No evidence of quota headroom or tenant isolation. Emergency Rules digest matches the packet. Existing hosted Rules remain active. No enrollment, deployment or collaboration. Require isolation and aggregate quota confirmation before containment. Keep safe denial as the rollback target.

C9 was published as `94a868275416269a85058c8abadb7628b270846b` on work. Nine approved paths matched the evidence and staged inventories. Both patch directions, the three ZIPs, budget digest and 17 predecessors plus both C8 commits were checked. The independent retention change belongs only to C10. No C10 commit, dispatch or deployment has been approved.

## Read-only inventory and stop conditions

30 December 2026 UTC. Explicit milvayo selector, Firebase CLI 15.38.1 and read-only management APIs. Billing false, one database, default Standard us-east1 free tier. One active Web app and one active Android app, package com.milvayo.projects. Email, Google and Apple enabled. Default firebaseapp.com and web.app project domains authorized. OAuth provider redirect configuration and consent remain unverified. Firestore and Auth App Check unenforced. Provider configuration resources returned. The Android certificate listing returned no registered pin. Play Integrity reported NO_INTEGRITY as the minimum device recognition level. Review the signing certificate and required off-Play device integrity policy with the owner before any settings change. Genuine attestation untested.

Active Rules release cloud.firestore points to ruleset `3c5e543e-6644-402f-9433-b5fe3bd51192`, source SHA-256 `00536aa690ed942bc99102294dd415ebb22cdb38fcd699eac3abe300514678fc`. One ready index, 24 field overrides. The default Hosting release list returned zero entries. No rollback version was established. Restricted snapshots and checksums are outside Git in the operator's private home under .local/share/milvayo. Recheck before any live action. The old Rules permit verified accounts to create projects. Do not restore them blindly or enroll under them without prior containment review. No user records were inspected.

## Local profile and tests

Auth-only remains separate. Explicit live opt-in validates the exact project, registered Web app, default auth domain, proposed HTTPS invitation base and key syntax. Actual key ownership still requires operator verification. Hosted guest entry waits for deliberate activation. Firestore requires the bound app and account scope. Hosted discovery is by approved project ID to avoid unconstrained listing. Enter the agreed ID before creating a protocol-1 record. The supported editable copy retains its original ID. No private cohort IDs belong in a bundle. Keep protocol 3 demo-only.

The overlay generator pins the canonical Rules digest and guards all 50 positive allows. It accepts two exact users and two projects for at most 24 hours. It emits no deployed configuration. Synthetic emulator fixtures verified authorized creation, viewer access, cross-cohort, unverified and signed-out denials, wrong project, forged role, atomic refusal, server expiry and emergency denial. Additional isolated fixtures reused the live-linked frame and sprint subtests. Some denied requests emitted expression-limit diagnostics. Successful positive controls do not establish all denial reasons. Rerun with the exact private overlay before approving deployment. Existing canonical suites cover lifecycle, invalid publication and protocol-3 restrictions separately.

The unchanged invalid-config budget now also exercises mixed live config, mismatched target and attempted compact publication through the SDK meter. Focused Node tests passed 186 with 14 environment skips. Initial source assertion expected a literal demo comparison. Replaced it with a behavioral rejection of both unbound milvayo and unrelated accounts and checked the target-aware launcher. No cost definitions changed.

Offline Expo compatibility, 732 syntax checks, workflow YAML and shell syntax passed. Demo, default and deliberately incomplete opt-in profiles exported Web and Android JS. Chromium guest Tasks, Canvas and offline reload passed, including demo worker replacement and cleanup. No usable live key was used in those exports. The demo bundle contains hosted validation literals. No claim of live artifact or packaged bytecode verification. The separate retention edit preserves verification evidence for 30 days and APK for one day. The manual live workflow requires work, no demo, both approved public key variables and HTTPS. Repository variables were not found in the listing. Signing secrets remain untouched.

## Consolidated approval packet · incomplete, do not execute

1. Independent C10 source review and publication approval are required first. Check free Actions allowance, key bindings, Web site key, authorized invite destination and provider settings. Obtain a matching signed build and Web export, verify SHA, ABI, package/version, Hermes magic, TLS policy and certificate against the C10 specification. Never dispatch from C9 for this purpose.
2. Owner must confirm no existing real users or data would be affected and provide current aggregate headroom for Firestore, Auth/email, Hosting and attestation. No tenant emptiness inference from management metadata. If synthetic accounts do not exist, request separately authorized containment and enrollment only. Emergency deny-all SHA-256 `0ac74054628e6fd0739dab385c6745cd905eb242c371723bb09a5e00acf9b8d0` passed emulator read/write denial. No containment is authorized.
3. Bind private aliases A/B to two verified synthetic accounts and reserve only two random IDs for one protocol-1 project and one supported editable copy. Agree on UTC expiry. Generate exact overlay, verify SHA and controls and review non-destructive index delta. No overlay hash or deployment command is approved yet. Use the explicit selectors and rollback procedure in the C10 contract only after exact approval. No Hosting unless approved separately with rollback.
4. Proposed ceilings are 200 conservative reads including Rules, listener, retries and rejection overhead, 40 attempted writes including at most 40 committed writes, zero deletes, 1 MiB estimated database transfer and 50 MiB Hosting. Require 20% headroom. Two accounts, one verification each and one reset total. OAuth consent and provider changes require express scope. Stop before a limit or unknown usage. See [Firestore quotas](https://firebase.google.com/docs/firestore/quotas), [pricing](https://firebase.google.com/docs/firestore/pricing) and [Hosting usage](https://firebase.google.com/docs/hosting/usage-quotas-pricing). These limits are proposals, not measured production consumption.
5. On uncertainty stop clients, close listeners and preserve journals. Expiry applies to newly evaluated requests. Execute only specifically authorized containment, recheck released source and billing, never delete historical data. No public release. The [ledger](C10-LEDGER.md) remains open.

## Final local freeze · 31 December 2026

The first full application run reported six missing auth-client mocks in the guest harnesses. Added guest capability to both harnesses, retained assertions and passed all ten affected file tests. A subsequent overlapping emulator hub attempt blocked the cloud gates. The following fresh sequential run supersedes those attempts.

| Gate | Pass | Fail | Skip |
|---|---:|---:|---:|
| Application | 1,520 | 0 | 30 |
| Legacy emulator | 568 | 0 | 14 |
| Spark emulator | 27 | 0 | 0 |

Suites overlap. Skips are emulator guards. All 301 budgets passed, with 490 offline and 2,251 emulator samples. Recounted logs, sample maxima and latency percentiles and matched both inventories in all three ZIPs. SDK reads/writes/deletes peaked at 1/1/0 for typed edits and governance record edits, 1/0/0 for typed replay, 4/4/0 for live-linked frames and 2/2/0 for sprint start. Paused and invalid-profile intervals stayed at 0/0/0. Peak one listener. Listener delivery, Rules dependencies and billed usage are distinct.

The review archive qa-evidence/functional/C10-local.zip includes raw reports and cumulative patches. In a scratch copy at C9 check then apply C10-forward.patch. Reverse the exact candidate using C10-reverse.patch. The separate first/ patch pair covers the two guest harness corrections. Do not discard other working changes. Reversing all C10 changes also reverses the separately reviewed retention edit. Keep the independent edit if reverting only client changes. The verbatim owner specification has one pre-existing trailing space on line 101. Other changed files passed whitespace and credential checks.

| Item | SHA-256 |
|---|---|
| Primary | `fe010d37856723f900e92cf113a1cb8fe5d0dc6e10a80250ae15c85277e69063` |
| Expanded | `384b22489c19304fc62fd1e8bb7837796c796ff771fc3fb06a0a8b88c1704185` |
| Budget | `273fed3366d1d2d307f1603e181ecabef846c06a551fcb56026a5217d021500b` |
| Rules | `3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6` |
| Indexes | `b6c078372e185eaadd53c5dc2309e5df8bf09aa60384a71d3ae5a7bff4848815` |
| qa-evidence/functional/2026-12-31T00-07-00-929Z-21019-5fb71e.zip | `17d8a6febe992e735a2fb0745ecbf85a3761adaa1aaccc352a5308b79211faf3` |
| qa-evidence/operation-cost/2026-12-30T23-56-59-203Z-15454-75b232.zip | `c428d687e885855f123f19ace6b382ef5b55ebcd275ec3026e94e9cac9ed7528` |
| qa-evidence/operation-cost/2026-12-31T00-22-40-625Z-27039-4643dd.zip | `f36ff39d056f00bfd704b4d5f050c17754ebaab47f8bf00cfacfc017b5e21967` |

## Corrected C10 · F01–F04 · 31 December 2026

The earlier freeze above remains historical evidence. The owner addendum makes signed Android Google authentication mandatory. Native Apple and iOS acceptance are outside C10. Local tests use synthetic identities. This candidate remains uncommitted.

**Discovery and Rules.** The bound target drives the ID field. Invalid IDs fail before creating Firestore references. Both pickers retain the returned record, clear stale results and keep cursor paging in demo mode. Governance still filters on editVersion 1. Directory cost samples alternate demo and named queries using the same metered emulator SDK. The named-query helper binds a synthetic target and redirects the collection to an authenticated emulator connection. The generated overlay also runs the original linked-frame and sprint test bodies, including direct malicious writes. The emergency fixture denies reads and writes. Rules and indexes are unchanged. Some rejected emulator writes log evaluation limits. All authorized controls must succeed independently. Emulator refusal alone cannot establish production safety.

**Accounts.** Android and Web reuse the named Firebase Auth app, existing persistence and controller. Android uses AndroidX Credentials and the Play Services adapter 1.5.0 with googleid 1.1.1. The local Expo module uses the current activity, a fresh random nonce and only the ID-token credential type. The Web audience was matched to the configured Google provider and the registered Android app. Firebase validates the credential. The controller checks the current user, token subject, audience and verified claim. Only explicit verification forces token refresh. Logout invalidates scopes first and attempts Credential Manager state clearing. No provider auto-link, Firestore profile, new journal or discovery on authentication. Expo Go lacks the module. Provider UI tests use doubles. The Auth emulator covers email, simulated Google and simulated Apple. No real provider flow or email delivery was exercised.

**Review standard.** The Unslop review by Damir Sokolovsky (CC BY 4.0) retained spacing, neutral colors and icons. Copy now distinguishes sign-in, verification and local access. Existing type, layout, input details, visuals and motion stay intact. The workspace remains precise, calm and task-focused with the existing workbench layout and selected accent.

### Read-only preflight refresh and owner approval packet

The exact milvayo project still reports billing disabled, Standard free us-east1, one ready index and 24 overrides. The active Rules identity and SHA match the previous inventory. Active Firebase apps are Web 1:743625866918:web:7cb9defb6c2a3106aa3e67 and Android 1:743625866918:android:269eb55839d83095aa3e67 for com.milvayo.projects. Email/password, Google and Apple are enabled. Authorized domains are localhost, milvayo.firebaseapp.com and milvayo.web.app. The SHA-256 of the verified public Web OAuth ID is 9ab4788d2249ea0ec85cc76dfa41360586287e438997333266e196e050988793. Firebase Android configuration lists zero Android OAuth clients and the certificate endpoint returned no pins.

The historical signed APK from GitHub Actions run 50097089398 passed checksum and apksigner verification. APK SHA-256 5db1230bf9130175d84c2d1cdf9b87d426c6c43e19286407d67caeafd5888133. Certificate SHA-1 834d081437adba0f17738ecf8c6e06b208255526 and SHA-256 23f819ea5ceaee57d1c2274099386ce2fc3531b05eeafea6cab5ea996edbb0f4. This is historical identity evidence only.

1. First review the source and authorize publication separately. Confirm free CI availability and public Firebase key bindings before dispatch. Match the resulting artifact to the reviewed commit and both original certificate hashes. Verify actual Hermes, modules, ARM64 ABI, package, version and merged network security.
2. After that build, separately authorize registering those exact SHA-1 and SHA-256 pins for that Android app and provisioning or confirming its Google Android OAuth package/SHA-1 binding. Re-fetch the Android configuration. Confirm consent screen test users, authorized origins and https://milvayo.firebaseapp.com/__/auth/handler for Web Google and Apple. Consent and redirects remain unverified. No provider activation requested.
3. Confirm reCAPTCHA Enterprise key and site binding, Play Integrity certificate and off-Play policy. Play Integrity reports NO_INTEGRITY minimum. Auth and Firestore enforcement remain off. No setting changes authorized. Reconcile current usage and headroom in the owner console before testing. The earlier budget estimates do not establish available quota.
4. Confirm absence of unrelated traffic and approve safe deny-all containment before enrollment. Verify synthetic authentication, attestation and guest/unauthorized denial first. Then request a separate hashed, UID/project-bound, expiring collaboration approval using the earlier quota packet. Stop at any unexpected access or uncertainty and restore approved safe containment. Do not revert to the permissive historical release automatically.

### Final F01–F04 frozen-source verification

MTEST passed 1,531 application, 572 legacy emulator and 32 Spark emulator tests with zero failures. The application run skipped 33 emulator-gated cases. The legacy run skipped 17 cases. The Spark run skipped none. The focused suite passed 197 tests with 17 emulator-gated skips. Counts overlap across suites.

Offline MOCTEST passed 490 samples. Emulator MOCTEST repeated the offline coverage and passed 2,251 emulator samples. All 301 budget definitions and metadata match C9 byte-for-byte. Invalid IDs, invalid profile, paused sync and Auth-only flows measured zero Firestore reads, writes and deletes. Named directory lookup measured one SDK query returning one project document, with no writes or deletes. Typed edit, exact replay, linked Canvas frame and sprint transitions measured 1/1/0, 1/0/0, 4/4/0 and 2/2/0 SDK reads/writes/deletes respectively. Peak active listeners was one. The Auth doubles measured three calls for signup with profile and verification delivery, two for explicit reload and token refresh, and one each for login, logout and reset. These counts do not establish billed operations, Rules dependencies or live quota headroom.

Expo dependency validation used the local offline metadata. All 734 syntax checks passed. Web and Android JavaScript exports, Expo module resolution, workflow parsing, headless guest Tasks and Canvas, offline reload, worker replacement and cache cleanup passed. Termux lacked the SDK and Gradle toolchain for Android native compilation. Matching signed APK, packaged Hermes, interactive Android, Web/PWA installation, real email and provider sign-in, App Check attestation and live collaboration remain **Not run**.

| Frozen evidence | SHA-256 |
|---|---|
| Primary source inventory | `8755a81ccb1df656764dd9ad98c3463bfeff8f4edf68dd856825b9cb187ce736` |
| Expanded source inventory | `0ed69c1e037c7be9e1b20a2688da7bc2dc1d2423a83e48254367c990947c04c7` |
| budgetHash | `273fed3366d1d2d307f1603e181ecabef846c06a551fcb56026a5217d021500b` |
| rules | `3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6` |
| indexes | `b6c078372e185eaadd53c5dc2309e5df8bf09aa60384a71d3ae5a7bff4848815` |
| qa-evidence/functional/2026-12-31T01-41-04-869Z-22357-97d576.zip | `23cb2fce30671f487c7e4f81bb5e4425236bad62cdfe3cfae294ce0155c4ef2f` |
| qa-evidence/operation-cost/2026-12-31T01-32-52-378Z-20093-0f693f.zip | `b8674ed574a3915d638db391c2de342b054a68a318dd5708f4dead6634d80ef3` |
| qa-evidence/operation-cost/2026-12-31T01-57-58-084Z-28570-73b060.zip | `e3f5bcf342ded2fc3178376a25f8ed411694e00e6675d643a95fa19c7711d304` |

Both source inventories match each raw archive. The verifier independently checked archive integrity, suite counts, cost sample maxima and latency percentiles. The source archive contains the complete project tree. The QA archive includes all three raw runs, inventories, checksums and the cumulative C9 and incremental C10 patch pairs. Scratch reconstruction verified both directions against the original trees. Use the matching reverse patch only on its exact candidate and preserve independent local edits. C9 and its rollback ancestors remain intact. The verbatim owner specification retains its historical trailing space. All other changed paths passed whitespace and credential checks.

## C10 F10–F11 · Android integrity and account screens

Owner acceptance on 0c224286 covers real Web email registration, verification, recovery, Google sign-in, Google-first password creation and subsequent sign-in through both providers. These observations are separate from automation.

For com.milvayo.projects, the signed APK and Firebase Android app 1:743625866918:android:269eb55839d83095aa3e67 agree on SHA-256 23f819ea5ceaee57d1c2274099386ce2fc3531b05eeafea6cab5ea996edbb0f4. Service Usage showed playintegrity.googleapis.com disabled. Enabled it only in milvayo and confirmed ENABLED. App Check v1 and v1beta GET and batchGet returned 3600s, unrecognized versions allowed, licensing optional (omitted false), MEETS_DEVICE_INTEGRITY. No provider field required correction. No Web or enforcement change. Billing disabled. Deny-all remains active.

The disabled API was a concrete prerequisite failure. It does not establish why Console displayed Register. Verify Play Console → Milvayo → Test and release → App integrity → Play Integrity API → linked project 743625866918. Do not replace an existing different link without review. Console registration status, genuine device attestation, offline authenticated restoration, Apple and full two-account isolation remain open. No collaboration authorization.

Account screens use a centered 420-wide column, 48-point fields, inset password visibility, coral actions and provider marks. Comparison captures use isolated RIVNA AuthView with backend calls stubbed and the hosted-profile Milvayo export. Roll back UI by restoring the prior Hosting version 8eb644e9cb1a7ab6 and matching signed 0c224286 build. Retain deny-all. No data migration.

Final automated verification passed 1,538 application, 575 legacy and 33 Spark tests with 52 skips. The first Spark run exhausted the default heap. Full rerun used 768 MiB. All 312 unchanged budgets passed across 600 offline and 2,251 emulator samples. Chromium passed cache replacement, responsive gateway and offline signed-out reload. Fingerprints cced4f567372e953c087a1c5fe43c62070ac8a4fa29a9be35dd85e4cd4023602 and c611d3ca1b2f9f2c632bf76ae255ecf9d2537b233525b91fcc9224586b377d77.

## F12–F14 · Isolation, linking and shared delivery

F10 registration confirmed by the owner. For prior device results and outstanding steps see C10-LEDGER.md. No registration, attestation provider, enforcement, billing, index or Rules change.

**Persistence** The authenticated gate supplies the configured project and verified UID, with independent guest profiles for development. Each StoreProvider captures a frozen adapter. The encoded prefix applies to the local index, workspace values, snapshots, drafts, backup jobs, protection preference and recovery lease. Native retained ciphertext filenames include a SHA-256 namespace. The application releases the scoped writer after flushing the old writer. Firebase Auth persistence remains SDK-managed. Existing Spark project and Canvas journals, viewport, publication staging and leases retain their existing project/UID keys. Device appearance, display mode and performance diagnostics remain device-wide. User-selected external files are outside application storage. This provides application-level separation, not device encryption.

Unowned keys and retained legacy backup references are quarantined. No UID can browse them or claim them on login. Recovery requires an owner-supplied workspace backup. Verify the staged digest and read back the separate copy before adding it to the index. A stable ID prevents duplicate imports and protects subsequent edits. Interrupted copies use existing orphan reconciliation. The digest detects corruption, not historical ownership. The original file, unscoped data and current workspace remain untouched.

**Security** Explicit Google and Apple consent uses providerData and the existing UID. Check recent authentication and reauthenticate with an existing provider if needed. Check the generation across asynchronous boundaries, reload and refresh the token. A conflict stops linking. Android uses Credential Manager for Google, Apple linking is Web only. Provider doubles test behavior, not genuine consent.

**Synchronization** The shared task page displays journal and revision status. Local tasks are independent. Reopen the same explicitly published editable project with the original verified account and use Sync queued edits for pending work. An uncertain transmission requires a deliberate retry, one head at a time. No automatic upload or background listener. Emulator coverage does not authorize live access.

**Budget inventory** The 301 baseline definitions retain SHA-256 273fed3366d1d2d307f1603e181ecabef846c06a551fcb56026a5217d021500b. Eleven prior gateway definitions match 61095e24. Eight additional gateway scenarios cover fresh-local, restore-local, switch-local, quarantine, recover-copy, connect-google, connect-apple and connect-collision. Offline measurements passed with zero Firestore operations, listener starts or transactions for each. Successful connection doubles count three calls (provider operation, reload, forced token refresh), collision one and local operations none. Cached token-result lookups are excluded. These are SDK double counts, not measured Auth traffic or App Check exchanges. Rules accesses and billed usage cannot be inferred from explicit SDK reads alone.

**Regression** 71 focused tests passed, including actual gate and store callbacks with Android and Web harnesses, deferred Canvas persistence, project/task data and draft recovery. The initial application run exposed cold-start harness and first-use environment assumptions and a prior test requiring a global backup singleton. Updated the test to require one controller per mounted store that survives screen changes. Online Expo dependency validation, parsing 735 JS-family files and Chromium signed-out cache replacement, narrow layout, protected history and offline reload passed. Fast Refresh, signed-in browser and physical acceptance on this build remain Not run.

**Rollback** Baseline 61095e24b6925692beab299ed8bcefe45f8fb3e1, previous Hosting version f17c85ee76cb1130. Retain deny-all. On an isolation failure take the client offline, preserve per-account backups and journals, and reconstruct the prior source only in isolation using the reverse patch. Never expose an unscoped build to multiple users. Restore a corrected isolated client before ordinary use. No rollback clears device storage.

**Frozen verification** MTEST application 1,542 passed and 34 skipped, legacy emulator 576 passed and 18 skipped, Spark 33 passed. Zero failures. Suite-specific emulator skips overlap with the dedicated runs. MOCTEST passed all 320 budgets with 680 offline samples (240 Auth doubles) and 2,251 emulator samples. Typed edit 1/1/0, exact replay and conflict 1/0/0, paused and offline enqueue 0/0/0 SDK reads/writes/deletes. Peak one listener. Typed reconnect delivered up to four callbacks and four documents separately from explicit SDK reads. Recomputed counts and maxima agree with the reports.

- Source inventory SHA-256 960bea960501a00b5662a6cfe4c973a179544c032fa5689af31d892156cb7415
- Extended inventory SHA-256 9481f5491964e2b81b301a878c81ec0076e4576b9b6490eaa04b13d3091fb92a
- MTEST ZIP SHA-256 4e7b5a86b3cb3381a1e8e1e83b409f22b78b7e4335b181f12d0b39b2c60b7a26
- Offline ZIP SHA-256 5f5fcc22cbb8e6ec1a5fac94b0784aa5164ed64a50b0f207773234e2e08d0556
- Emulator cost ZIP SHA-256 4bbbe2334c5a97042060d1ac46d246888713a9bf079fbbbf1138b925dfea84f1

### F15–F16 · Restricted shared project recovery

Milvayo 0.8.10 remains under containment. The approved UI, account isolation, authentication and local retention results are in C10-LEDGER.md. Ordinary Tasks and Workspace edits still use the local store. Reopening a shared project is an explicit cloud action. The last shared task ID shortcut uses the existing Firebase project and verified UID scope and grants no authority. A clean installation requires the approved ID. Directory selection reuses the named membership query result. The direct Open action verifies the named root. A single bounded page listener confirms the visible data. No root mutation, new listener or startup discovery was added.

On a previously confirmed open page, a cache transition suspends automatic task transmission. The prior confirmed page remains the editing basis. A server snapshot without pending writes permits pending creates and patches from this account and project to resume in queue order. Pending entries survive application restart through the existing journal. Reopen the project online to resume. A previous attempt may already have committed and always requires deliberate Retry. Review, authorization loss and stale generations stop progress. A disconnect before cache notification can still produce an uncertain attempt. Live approval does not extend to blind replay of other operation types. There is no offline cold-start copy of the shared page. The shortcut does not restore erased unsent work.

**Minimum extension for ordinary workspace parity.** Device-local workspaces stay outside discovery. An owner must explicitly bind an eligible workspace to stable project IDs after preflight. Reuse the authenticated owner UID and project roles for private cloud and collaborative access. The project root currently has no verified workspace grouping. A multi-project cloud workspace requires a versioned workspace ID association on each opted-in project, protected against reassignment by Rules. Use a bounded membership-filtered directory restricted to permitted IDs during testing, then hydrate only the selected page. Route supported ordinary task actions through the existing task session while bound. Protocol 1 supports independent new tasks. Protocol 2 supports edits to existing imported records and lacks a safe typed create contract for new rows and consistent export membership. That requires a reviewed record-create and export contract before parity. Do not fork the same project into two authoritative copies. No ordinary workspace has been silently bound. Each additional discovery page consumes query results and possible authorization reads. Every active view must release its page listener before the next attaches. A cold offline cloud view needs scoped verified cache retention and explicit stale presentation.

**Supplemental emulator measurements.** The existing SDK meter wrapped the hosted transport on disposable demo-milvayo-f16 under the synthetic restricted overlay. Creating a project cost 0/1/0, granting contributor 1/1/0, creating a task 1/1/0, exact replay 1/0/0 (SDK reads/committed writes/deletes). Each of two fresh clients performed one bounded lookup returning one project at 1/0/0. Hydration added zero explicit gets and one listener callback containing one document per client, peak one. These are separate from dependent Rules reads, billing, Auth and attestation. The first standalone Rules load exhausted a 320 MiB heap. The 768 MiB rerun completed. No new budgets were necessary for the existing operations.

**Approval packet blocked.** The active source matched deny-all 0ac74054628e6fd0739dab385c6745cd905eb242c371723bb09a5e00acf9b8d0 at ruleset 1dec6914-462e-40ce-827d-3c7308679789. Re-read before activation and restore this exact source with project milvayo and selector firestore:rules on completion or anomaly. Recheck source digest and denial. No indexes, data deletion or billing changes. The canonical source is not a rollback deployment. Keep cohort identifiers and generated diff private. Two verified test UIDs and the original ID of the eligible editable fixture are missing. Reserve a separate protocol-1 UUID privately. Generate a short UTC window only after attestation and quota checks, rerun exact overlay tests and obtain explicit approval. The 50 positive permissions must retain their original predicates. Synthetic evidence cannot approve real access. Monitoring time-series reads returned 403. Current usage and headroom remain unknown. Keep 20% reserve and the C10 caps of 200 estimated reads including listeners and dependencies, 40 write attempts, zero deletes, 1 MiB Firestore and 50 MiB Hosting. No live data tests were made.

**Automated release evidence · 2027-01-01.** Full MTEST passed 1,543 application cases before the Apple UI change, 576 legacy and 34 Spark emulator cases. After the owner deferred Apple, the final application rerun passed 1,544 including the production visibility check. The suites skipped 35, 19 and zero respectively, including environment-specific tests exercised by separate suites. No failures. The full runner fingerprints at completion, so use the final application archive for UI coverage. Focused screens passed 39. Expo compatibility, production Web and Android JS exports, Chromium cache replacement, signed-out responsive navigation and offline auth reload passed. Physical and live delivery checks remain open.

MOCTEST passed 680 offline and 2,251 emulator samples. All 320 original budgets and metadata were unchanged. SDK typed edit 1/1/0, replay and conflict 1/0/0. Raw archives were checked against both inventories and sample maxima. To roll back, restore the original published f9bc3021 artifacts without clearing application data. Preserve containment independently. Local forward/reverse patches reconstruct both the prior published tree and cumulative C9 boundary.

- mtest 1343c9a7c475ea7f9ad0ca63894ffc9ef0422c02cb4b4e665d9572b1b31097f9
- final-app da86ac766fd2276168c0d9adc24b27cf33372725442b67bd3e8b1a57da77b5a8
- offline 9a11fcbc5a9db9e702f085256365321b0b0408d18cd590401f3044178688d438
- emulator ee6a02f528a0efa460da111ad3ea0c2b7f63efedddb4e7921dcdcd3679b9699a
- Source v1 5fd61ba1c5f1a5b5b1401b5ef213c6b3bd387fea052108e442b71c0ab706abb9
- Source v2 acc7cbbb6d39a3a7472adc9a246ef268429a1344aac8b143d2ea852e3dbfbaaa

### C10 · Private account task workspace

The controlled profile uses one protocol-1 project as the workspace and its project. Its stable ID is derived from the Firebase project, version and authenticated UID. This address is not a secret and does not grant authority. The independently generated Rules constrain the owner, both project IDs, expiry, protocols and roles. The second project is a separate protocol-2 editable fixture with settings, main board and one disposable task. No duplicate collection, sync worker or workspace document. The allowlist and fixture are kept outside Git.

Only an explicit cloud selection changes the UID-scoped workspace preference. A local workspace or quarantine is never a publication source. Warm startup uses a scoped ID and display name to attach the existing bounded listener. A server-confirmed page is required before editing or draining the pending journal. Cold discovery uses a named membership query. Missing private projects can produce a denied query. The explicit create action cannot replace a root. A local draft after disconnect can be saved against an already verified page. A cold offline start does not expose cached cloud tasks. Reconnect may require restoring a verified Firebase session. Device-only work remains independently accessible.

This one-project pilot does not upload a workspace tree, or support arbitrary multi-project groups. Protocol 1 supports task creation, title and priority. Editable imported records keep protocol 2 semantics. Additional families are excluded from this overlay. Do not use the general publication profile for private edits.

**Private test packet.** The two designated accounts were enabled and verified at read-only lookup. Exact IDs, generated source, both diffs, fixture, rollback configuration and checksums are in the private Termux review directory outside the repository. Proposed source SHA-256 e3e2d2b1670ad3cc3496f8edb9da4113ef2d2997ae13f2424f66de7df99ee555, from separately authorized activation until 2027-01-01T21:50:48.024Z. If expired regenerate, retest and request new approval. Target milvayo default database only, selector firestore:rules. Same deny-all rollback SHA-256 0ac74054628e6fd0739dab385c6745cd905eb242c371723bb09a5e00acf9b8d0. Billing was disabled and Firestore App Check unenforced at preflight. The owner accepted bounded unknown headroom, not a measurement. No quota increase. Caps 200 estimated reads including dependent accesses and listeners, 40 attempted writes, zero deletes, 1 MiB Firestore and 50 MiB Hosting. No client or Rules claim of a hard budget counter.

The exact prospective bytes were exercised against a disposable emulator with synthetic authenticated contexts for the designated UIDs. The first test incorrectly expected an empty query for a nonexistent named project. The canonical membership predicate denied it. The correction preserves that denial. Fresh discovery, private ACL refusal, rejected anonymous/unverified/outsider access, distinct owner and contributor roles, revocation, restoration, publication, duplicate and conflict controls passed. SDK measurements below exclude Rules-dependent reads, actual wire bytes, provider exchanges and billing.

| Operation | Reads | Writes | Deletes | Additional evidence |
|---|---:|---:|---:|---|
| Absent named lookup | 0 returned | 0 | 0 | One denied query, billing unknown |
| Create personal root | 0 | 1 | 0 | No local workspace data |
| Clean discovery | 1 | 0 | 0 | One query, one root |
| Hydrate one task | 0 explicit | 0 | 0 | One listener, one callback, one document |
| Create or edit task | 1 | 1 | 0 | One transaction each |
| Exact create or edit replay | 1 | 0 | 0 | Stable operation identity |
| Overlap | 1 | 0 | 0 | Conflict |
| Three-record editable fixture publication | 7 | 7 | 0 | Excludes grant and revocation |
| Contributor typed edit | 1 | 1 | 0 | One transaction |

The supplemental meter checks reuse existing MOCTEST instrumentation. They are separate from the 320 preserved budget definitions. The live result remains unverified. See C10-LEDGER.md for device gates.

#### F17 automated gate · 0.8.10

Clean MTEST passed 1,545 application, 576 legacy emulator and 35 Spark emulator tests, with zero failures and 36/20/0 skips respectively. Suite counts overlap and dedicated emulator cases are skipped outside their runners. The first run failed a path header check on an ignored F16 evidence helper. The helper was preserved byte-for-byte with a text suffix, the failed archive retained, and all six structure checks passed. No test or budget was weakened. Focused account and screen checks passed 43. Both MOCTEST modes passed, 680 offline and 2,251 emulator samples, 320/320 unchanged budgets. Expo validation, syntax, Android JS export and Chromium cache upgrade, signed-out navigation and offline reload passed. Physical and attestation tests are pending. To reverse the client change, use the prior 37a1cb42 builds with the same account storage, retaining all private data and journals. Restore database containment independently. Incremental and cumulative reconstruction evidence stays outside Git.

- Source fingerprint 1ab5c26193ae6a435a5637c21aa8233d199604d01a482b964abb9b133f242ff8
- Expanded fingerprint d68e7b545ce588519cbadd15ab26a72f2cd601b9918f89ce27ec3561041a25a0
- Initial failed MTEST SHA-256 152984e2ef21f37057fa699fed91d6bcadf9057ad1455f92d0ba19546bd65958
- Final MTEST SHA-256 9705a9d9ab4c4a67ccede685a0d47bfc2d1e122a474885164eda091cc6f7ced5
- Offline MOCTEST SHA-256 fc79e09d4f20170c229c1f3cf0fba4ef4481be25282bdf0de25720acee7edc75
- Emulator MOCTEST SHA-256 5719c86a318fcb1c1d153f49409d2e8ab85c3d9b0f8d6f38efe1de661e53cd74
- Web archive SHA-256 1b0cc342d84393ed2b21d12cb6081eb41e47949533c6197b7c925ff3b3372317

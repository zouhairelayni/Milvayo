# C10 operator ledger

## C10 F05–F09 · Authenticated hosted applications

Signed Android and hosted Web/PWA require a restored verified Firebase identity. A full-screen gateway replaces the hosted guest entry. Google-only users may add a password to the same UID during onboarding or in Settings. The legacy emulator panel is limited to development. A PWA update reloads the entry HTML to avoid retaining the old guest shell. Earlier guest and configuration entries are historical.

Frozen regressions passed 1,538 application, 575 legacy and 33 Spark cases. MOCTEST passed 600 offline and 2,251 emulator samples across 301 preserved and 11 additional budgets. Real Google-first linking, account switching, device acceptance, attestation and collaboration remain release gates. See the C10 acceptance ledger for the controlled scope.

In Settings → Milvayo account, test Add password after skipping Google onboarding. Compare Firebase UID privately after signing in again with Google and email. Stop on a mismatch or collision. Test cancellation, disabled sessions, offline restoration, logout and account switching. Confirm no old shared drafts appear. Record verified App Check activity separately on each device. Leave Firestore denied pending exact cohort approval.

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

**Publication update** · `2576e3c2b073faac44daa141c4c28dcf01f399f5`. Both signing fingerprints and Android OAuth binding verified. Run 52981777087 failed during Gradle configuration. Web guest offline reload passed locally. Live acceptance remains blocked by isolation and usage confirmation, attestation configuration and signed build. See [publication evidence](LIVE-ACCEPTANCE-C10.md).

Physical checks remain pending. Do not record credentials, private IDs, URLs containing tokens or email addresses. Record UTC window, artifact hashes, alias, approval reference and remaining budget before each run.

| Check | Evidence required | Actual |
|---|---|---|
| L01 | Verified offline restart, backup, installed PWA update and privacy | Headless signed-out update and development guest passed, physical checks pending |
| L02 | Controlled inbox, reset, session recovery and approved OAuth | Owner reported prior Web Google success. Corrected build pending |
| L03 | Genuine Web and Android attestation, enforcement off | Not run |
| L04 | A/B invitation, recipient and project restrictions | Not run |
| L05 | Task, conflict, exact replay and comments | Not run |
| L06 | Lifecycle, stale intent and listener confirmation | Not run |
| L07 | Canvas gesture, linked records and export | Not run |
| L08 | Governance, sprint and discussion | Not run |
| L09 | Supported publication, interruption and verified export | Not run |
| L10 | Offline restart, second save and explicit retry | Not run |
| L11 | Revocation, idle delivery behavior and denial | Not run |
| L12 | Aggregate usage, billing, expiry and containment | Denial verified, billing off, usage incomplete, no cohort |

For each operation record SDK reads, attempted and committed writes, deletes, retries, listener deliveries, estimated dependent reads and bytes separately from delayed provider totals. No live totals measured. D01–D12 remain open under the C8 register. D13 needs owner disposition on unsupported native OAuth and iOS.

## Local correction evidence · 31 December 2026

These checks leave L01–L12 open. Hosted enrollment, signed installation and shared writes require separate approvals.

- F01. Canvas, Projects, Delivery and Discussion require an approved ID on the live target. Recheck account switch, invalid input, one returned authorized project and no other discovery on the eventual signed client.
- F02. Disposable Rules tests cover the exact query, independent cohort, membership, verification and project limits, expiry, emergency refusal, linked frames, sprint transitions and premature publication. Re-test the exact privately generated overlay before approval.
- F03. Test registration with a fresh controlled inbox, duplicate and weak credentials, wrong password, unverified denial, explicit resend, inbox link, refresh and reset. Verify old password rejection and restore the new session after a restart. Confirm no automatic project query or upload.
- F04. On the signed ARM64 APK check native Google cancel, account selection, initial creation, return sign-in and Firebase verification. Sign out during a pending edit, restart and switch identities. Confirm the old listener closes, no prior journal appears and a pending edit requires its original account. Repeat with Web Google and Apple, including popup cancellation and an existing-provider conflict. Never link by matching email. Confirm Expo Go shows an unavailable option. Native Apple and iOS are outside mandatory C10.
- Before L04, complete L02–L03 and guest/non-cohort refusal under approved containment. Use fresh owner-approved aliases and a short expiry. End with safe containment, measured usage and a separately verified release identity.

### F10–F11
Owner passed Web email signup, verification, recovery, Google, password linking and both subsequent login methods on 0c224286. Play Integrity API enabled and Android certificate matched. Play Console linkage and real attestation still require confirmation. Apple, signed-in offline restart and two-account isolation pending. Keep deny-all.

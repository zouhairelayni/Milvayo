# C8 representative acceptance

### C8 closed under revised local acceptance

The owner approved `fea6bd5d86731e503578a628eb0a709f3b43e8b0` after Android Expo Go testing and independent review of F01 explicit retry and F02 safe error reporting. Both findings are closed. Rechecking the frozen inventories and three raw archives confirmed 1,516 app, 564 legacy and 25 Spark passes with zero failures and all 301 unchanged budgets passing across 490 offline and 2,251 emulator samples. See SECURITY-ACCEPTANCE-C8.md for the recorded hashes. This decision supersedes earlier pending status below.

The owner canceled queued workflow 52833216553 before compilation. No build failed. C10 retains signed APK and packaged Hermes verification, interactive shared workflows, Web/PWA installation, hosted authentication and App Check attestation.

The owner reported Expo Go testing overall. Individual observations were not supplied for guest startup, offline work, local projects, Tasks, Canvas, governance, persistence across restart, import/export, file handling, native gestures, keyboard, navigation or hardware back. Each remains individually unverified. D01–D13 below remain the original register for follow-up. No additional signed run or interactive emulator session is required for C8.

30 December 2026. Use synthetic owner A and member B on demo-milvayo-spark only. Record runtime, APK certificate, browser version, artifact SHA, time, role and redacted observations for every manual result. Preserve installed data and use a separate test profile. Confirm loopback routing before opening the app. Test each row on signed Android and an isolated Web profile. Mark same-device sessions separately from two physical devices.

| ID | Steps | Expected | Manual status and observation |
|---|---|---|---|
| D01 | Launch guest, airplane mode, create/edit local project, Tasks/Canvas/Delivery, kill/reopen, local export/import | no Auth/Firestore network; local data intact | NOT RUN on device |
| D02 | Emulator email create, verification link, sign in/out, restart, password reset via emulator link | verified scope only, no real email, session persists/revokes correctly | NOT RUN on device |
| D03 | Owner/test member invite accepted; role change contributor/commenter/viewer, revoke while sheet open, direct unauthorized revisit | exact permission transitions, no shared content after loss, private draft retained | NOT RUN on device |
| D04 | Two accounts select same shared typed project; title/description/status/priority, comments and supported time; offline edit/reconnect, exact duplicate, same record conflict | baseline operation model, no silent overwrite, review with original basis, correct roles | NOT RUN on device |
| D05 | Tasks/Project archive and restore, stale draft copy/discard/save and failed local save, dismiss/back/account switch | no unauthorized write, verified revision gate, scope preserved | NOT RUN on device |
| D06 | Canvas note/connector/frame with linked tasks/governance; Web/native gesture commit, cancel gesture, lifecycle/restore, listener failure, export | preview zero cloud, durable accept before UI, historical reference safe | NOT RUN on device |
| D07 | Governance risk/WBS/PMI archive/restore, approved header, release evidence/sprint start/progress/finish/replay, task pagination >100 | current verified bases only, frozen ordered history, same cost contracts, pending peer revisions | NOT RUN on device |
| D08 | Discussion mention/reply/watch/read and role denial; revoked listener, account change | private preference and no fanout, cached rows hidden on denial | NOT RUN on device |
| D09 | Existing staged project and Canvas import interruption/restart/abort, corrupted/wrong archive refusal, verified backup; export with active/archived rows and lifecycle timestamps | no partial publication, no wrong account data, exact checksum/history; unsupported republish clearly refused | NOT RUN on device |
| D10 | Background/foreground, network interruption, force-close/restore, lost ack, storage failure, quota/unavailable test injection, partial pages | no polling/storm, exact replay, one listener per active scope, no data loss | NOT RUN on device |
| D11 | Real Android signed package install/update safety and gestures, clipboard/file picker/export, hardware back, keyboard; browser responsive, PWA install/offline reload | real runtime evidence (logs/screens with synthetic data only), no secret, no destructive app replacement | NOT RUN on device |
| D12 | Real registered Auth email delivery, Google/Apple Web OAuth, actual Web reCAPTCHA and Android Play Integrity, revocation with hosted provider | DEFERRED_C10 unless already explicitly authorized separately; no live action here | DEFERRED_C10 |
| D13 | Native Google/Apple and iOS if unsupported/not target | document support matrix and owner disposition, not pretend passed or implement new provider | BLOCKED pending owner platform disposition |

Android supports email and password. Native Google and Apple raise explicit unsupported errors. Web popup consent and actual App Check tokens require separate hosted acceptance. A development debug token cannot establish release attestation. The Termux Metro Android export covers JavaScript only.

## Corrected C8 candidate on work

Use a spare Android device or a separate Android user with Termux and the test browser in the same user. Back up existing local work first. The QA build shares the application ID and certificate with existing builds. Never uninstall or overwrite a real workspace to test it.

1. Match the workflow run's head SHA and apk-evidence.txt to the corrected development commit. Reject a queued run, a C7 build or a release-profile artifact. Download the demo artifact, extract it locally, run `sha256sum -c Milvayo-v0.8.10-demo-arm64.apk.sha256` and verify with `apksigner verify --verbose --print-certs Milvayo-v0.8.10-demo-arm64.apk`. Require certificate SHA-256 `23f819ea5ceaee57d1c2274099386ce2fc3531b05eeafea6cab5ea996edbb0f4`, com.milvayo.projects 0.8.10 (100), only arm64-v8a and packaged Hermes bytecode. These are expected values, pending APK evidence.
2. In Termux from ~/Milvayo run `firebase emulators:start --only auth,firestore --project demo-milvayo-spark --config firebase.spark.json`. Keep the session open. Check for Auth on 127.0.0.1 port 9198 and Firestore on port 8189. Use no hosted credentials. If either is unavailable, stop the shared tests.
3. In a second Termux session from ~/Milvayo run `python -m http.server 8098 --bind 127.0.0.1 --directory qa-evidence/functional/C8-demo-web`. This ignored folder holds the exact tested build on this phone. Use a fresh browser profile at http://127.0.0.1:8098/ and install the PWA. Keep the demo APK and Web client on that same device for loopback. Record that limitation.
4. Work through D01–D11 above. Use two distinct synthetic accounts. Open emulator verification and reset links locally from the emulator terminal. Paste invitation links directly into the other client's invitation field. The synthetic HTTPS address https://milvayo.invalid/invite is a parser target only. Do not visit it or share a token in QA evidence.
5. For D10 interrupt connectivity during an edit and reopen the same account. Make a second permitted edit. Verify the queue stays paused on reconnection, with no reported acknowledgement. Tap Retry twice rapidly. Check only the first entry resolves. Send the second separately. Confirm unrelated accounts see neither draft and error messages reveal no private details. Mark any failure that cannot be induced as Not run. Keep D12 for C10 and D13 for owner disposition.
6. Record safe outcomes only. Stop both local servers using Ctrl+C in their own sessions. Preserve private journals and backups. No hosted test or deployment is part of these steps.

## Automated observations

The initial C8 build is superseded by this demo build. Both frozen JS exports inline the demo project, loopback host and emulator flag with hosted Auth fields undefined. Offline Expo dependency validation and 729 syntax checks passed. Android JS was exported with --no-bytecode. The Linux signing job must establish Hermes compilation and actual package identity separately.

Headless Chromium passed guest onboarding, Tasks, Canvas, service worker control, offline reload and a synthetic worker update with old cache removal. Initial resource timing reported 4,910,083 bytes. This tests shell availability only. Interactive PWA installation, Fast Refresh, Expo Go and physical devices remain Not run.

```text
4082eca266f73f0283b2514e609ede141ef95aed3b6e3eb5a3e48a7bfa34c9c3  web/_expo/static/js/web/AppEntry-803a09db3e282c0d33b88d6372d164ed.js
ebf9d68026b60f667ad5f8de54da78817241ae7633e7879a1ad3847dc42da29e  android/_expo/static/js/android/AppEntry-a0cf4e344cd3456f45e1f5d558ab2168.js
496093e7bbad7d8d613e69d439835b30e0ad2e714c4906460695d915f30cade0  web/service-worker.js
```

### C10 follow-up

D01–D12 remain Not run on the matching signed and hosted candidate. D13 remains deferred for platform disposition. See [C10 ledger](C10-LEDGER.md).

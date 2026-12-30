# C9 legacy client retirement

Candidate for independent review on work. Accepted C8 closure boundary `46f4593477c4e6207459d2f941ae86769e49333e`. Implementation baseline `fea6bd5d86731e503578a628eb0a709f3b43e8b0`. No format migration.

## Runtime change

Only src/cloud/client.js changes in application code. The two consumers are cloud/session.cjs and screens/workspace/CloudPanel.js. Both use emulator authentication and the existing HTTP request path. Session collaboration uses Realtime Database. No consumer uses a Firestore or Storage handle from this factory. The Functions instance was never used by the HTTP dispatcher. Remove the three SDK imports, setup calls, unused returned handles and redundant Firestore termination. Preserve sign-out and app disposal. Spark initializes its own services separately. No changes to dependencies, routes, schema, Rules, indexes, journals or supported local modules.

The [73-action register](LEGACY-ACTIONS.md) records every handler, direct or tool caller, indirect workflow, test trace and C9 decision. No handler or route qualified for deletion. No action became exclusively local. Keep 51 compatibility paths plus 22 requiring owner decisions. Remaining decisions cover full migration of unsupported archives, rich task ordering and dependency semantics, historical rate visibility and timing, organization roles, simulation and licensing policy, and native provider scope. Existing demo-only coverage does not authorize retirement.

## Regression evidence

- Added two cases without dropping historical scenarios. The presence client harness rejects unused SDK imports, exercises login and authenticated dispatcher routing, rejects a public host and checks no automatic publication. The journal test checks unresolved edits, private project identity and backup reopening across restart. Both RTDB benchmark loaders enforce the reviewed four imports instead of seven. No cost ceilings changed.
- A separate cross-version check loaded the closure commit from git archive, created a synthetic private task, pending journal and .niyav backup, reopened and exported under C9 and read again using the original C8 modules. The journal bytes and intent were unchanged, backup text matched and sends stayed zero. Original unsupported records remain local.
- Focused Node and shared-screen checks passed 184 with 13 environment skips. The first full run caught two generated C8 demo files in the source-path scan. Interrupted that run before emulator startup, preserved the byte-identical generated site in the ignored evidence dist folder and linked its original path. The unchanged folder suite passed 6/6 before restarting MTEST.
- Offline Expo dependency validation passed against installed metadata. Babel parsed 729 JS/JSX/CJS files. Demo loopback Web and Android JavaScript exports passed. Headless Chromium rendered guest Tasks and Canvas, reloaded offline and replaced the worker with old cache cleanup. Signed builds, packaged Hermes, interactive installation, Fast Refresh, physical devices, hosted OAuth and attestation were **Not run**. C10 requires separate authorization.

| File | C8 bytes | C9 bytes | Reduction |
|---|---:|---:|---:|
| Legacy client source | 9,286 | 8,635 | 651 |
| Web entry JS | 4,835,135 | 4,766,893 | 68,242 |
| Android entry JS | 5,243,857 | 5,177,507 | 66,350 |

These are uncompressed file lengths under the same demo export settings. APK size and network transfer were not measured.

## Rollback

Keep private backups and pending journals in place. In a clean copy at the closure SHA, check then apply C9-forward.patch with git apply. To revert the exact candidate, check then apply C9-reverse.patch and compare with the closure tree. Preserve unrelated edits separately and stop on mismatch. No data rewrite, cloud change or history reset is required. The evidence package is outside Git.

## Final frozen results

30 December 2026. Raw archive CRCs, both inventory byte streams, SHA-256 fingerprints and log counts were independently checked. All suites passed. Emulator-specific guards skipped 29 in the application run and 13 in the legacy run. These suites overlap. The two new tests run in both. No cases were removed.

| Gate | Passed | Failed | Skipped |
|---|---:|---:|---:|
| MTEST application | 1,518 | 0 | 29 |
| Legacy emulator | 566 | 0 | 13 |
| Spark emulator | 25 | 0 | 0 |

All 301 budgets and metadata match C8 byte for byte. The offline run had 490 samples. Combined mode repeated those 490 and measured 2,251 emulator samples. Recomputed each scenario maximum and latency percentiles against the raw samples. Guest startup and the paused interval both had zero measured operations. Typed edit, Canvas move and C7 record edit each peaked at 1 SDK read, 1 committed write and 0 deletes. Typed replay measured 1/0/0. Peak listeners across the scenarios was one. Listener deliveries are separate. SDK counts exclude Rules-dependent accesses and are not production billing measurements.

| Evidence | SHA-256 |
|---|---|
| Primary inventory fingerprint, 742 files | `17be64283843220e2d7b9b3151f0da345057cf60da3b8320c2332ceb2362beec` |
| Expanded inventory fingerprint, 1,071 files | `ecfbf92f3c9eb2ed6db932d89e36d75f857d3801599e73efdad2f7d3be96e7ee` |
| functional/2026-12-30T20-52-16-706Z-10640-2da546.zip | `d84d31811183cdd1a565554cdbd06c9f6e3a1d390f8f7350a084e36d8f22bb48` |
| operation-cost/2026-12-30T20-49-54-588Z-8163-5e5037.zip | `932ff43ef8d18996ddf078fbc5efb4b58b8ebdc2dcffcc7d26973e10b5a09167` |
| operation-cost/2026-12-30T21-06-01-714Z-19893-59da3f.zip | `e3a9e4da5f36c031c07852111c0717d606a933d5f53689a9692105eca11d07ae` |
| Budget file | `273fed3366d1d2d307f1603e181ecabef846c06a551fcb56026a5217d021500b` |
| Spark Rules | `3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6` |
| Spark indexes | `b6c078372e185eaadd53c5dc2309e5df8bf09aa60384a71d3ae5a7bff4848815` |

All 17 historical commits remain ancestors. The C9 forward and reverse patches reconstruct the full candidate and C8 trees in scratch. The nine-file patch deliberately excludes an independent post-run retention edit to .github/workflows/android-apk.yml. That edit remains untouched in the workspace. Verification uses the frozen workflow from the C8 closure SHA. The current combined workspace therefore has a different expanded fingerprint. Review the C9 patch separately. No workflow run or live change is part of this checkpoint.

Local evidence package under qa-evidence/functional/C9-retirement.zip contains raw archives, inventories, per-scenario maxima, reconstruction evidence, checksums and patches.

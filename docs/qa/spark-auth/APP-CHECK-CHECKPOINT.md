# App Check, Apple sign-in and invitation administration

## Verified configuration and implementation

- The initial rules and indexes were verified separately in the [deployment checkpoint](../spark-foundation/INITIAL-FIRESTORE-DEPLOYMENT.md). Live App Check enforcement remains off. The registered Android package matches the app manifest. The Firebase Android app SHA certificate listing was empty. The signing certificate still needs registration and device verification.
- Web supports the registered reCAPTCHA provider with a public site key. Loopback development obtains a registered debug token from browser session storage at runtime. It uses the Firebase debug-token exchange directly because the installed SDK's built-in debug mode logs even a supplied token. The exchange uses a fixed HTTPS endpoint, rejects redirects and discards error details.
- Android App Check uses an optional Expo native module. Play Integrity uses the native Firebase SDK, and the JS SDK receives only the short-lived attestation. Android debug reads its own separately registered credential from a private, non-backed-up file. It has a debug source set and a release stub. The ordinary Android build keeps its default autolinking behavior; opt-in Android prebuild and Expo autolink resolution passed in a disposable checkout.
- The local ignored environment file uses public SDK configuration from the registered Web and Android apps. App Check modes are opt-in. Firebase Auth initializes after App Check when enabled. The Spark emulators skip attestation and Expo Go retains email/password sign-in without the native module.
- Added Apple as a Web Firebase OAuth provider. The emulator verifies Apple identity and account switching alongside existing email and Google tests. Native Google and Apple redirect flows still require platform integration and device acceptance.
- The owner can list and revoke earlier invitations after reopening a demo project. The list is paginated, server-only and authorized by the existing ownership rule. A page with one result uses one SDK document read. Successful revoke updates the displayed row without refetching the page. The current change adds no live rules or indexes.

## Boundaries and device checks

Real Google and Apple consent, actual email delivery, Android APK compilation, attestation on Web or Android, persistent sessions on physical devices, and Expo Go interaction were **Not run**. Verified Google/Apple email claims remain a requirement for shared records. Testing used disposable emulators and source/build checks. Keep App Check enforcement off until the allowed provider traffic has been verified. Follow the [separate device checklist](../../instructions/spark-app-check.md).

## Rollback

The preceding verified Git checkpoint is `a9ca562`. Set both App Check modes to blank to use the existing authentication paths during investigation. The public ignored SDK configuration can stay in place. An Android build can omit the optional native module. No Auth provider, App Check enforcement, billing setting, or other live Firebase resource was changed by this checkpoint. The current deployment continues to use the rules and indexes from `ace80ef`.

## Evidence

- The Spark-only MTEST run passed all 6 tests. Archive `qa-evidence/functional/2026-12-26T14-38-03-565Z-6045-5d04e7.zip`.
- Offline MOCTEST passed 170 samples. Emulator MOCTEST passed 170 offline and 240 emulator samples. All 40 prior budgets were equal, and the owner-invitation page budget passed. Archives `qa-evidence/operation-cost/2026-12-26T14-38-11-854Z-6231-ec30ae.zip` and `qa-evidence/operation-cost/2026-12-26T14-39-01-105Z-7067-dee619.zip`.
- Online Expo dependency validation and 23 focused tests passed. Metro served production-mode Web and Android bundles with HTTP 200. React Native DevTools reported its existing Termux arm64 installer error. A Metro bundle is independent of native APK compilation and on-device acceptance.
- Opt-in native prebuild resolved the local Android module, while default autolinking excluded it. Native preparation source SHA-256 `57c8f0c64777b4601c486e18fa86ecc67cb093aaaf0e8a4ac8467a0412909d33`, computed over sorted module file paths and contents with NUL separators. Local prebuild used those same files.

Changed the Auth adapters and controller, Settings account and Spark demo screens, invitation read adapter, test suites, operation-cost scenarios, public environment template, roadmap, action inventory and changelog. Added App Check policy and platform adapters, opt-in native sources and [configuration instructions](../../instructions/spark-app-check.md). Removed no legacy code and changed no deployed rule or index source in this checkpoint.

Full MTEST passed with zero failures: 1,414 app tests, 517 legacy emulator tests and 6 Spark emulator tests passed. The first two phases intentionally skipped 22 and 6 dedicated emulator tests. Archive `qa-evidence/functional/2026-12-26T14-38-12-238Z-6225-6fbe40.zip`. Both cost reports share the full functional report's source fingerprint.

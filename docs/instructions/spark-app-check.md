# Milvayo App Check configuration and acceptance

App Check is opt-in in the client. Auth and Firestore enforcement remain off. The demo emulator skips attestation and Expo Go continues to run email/password Auth and local work without the Android bridge.

## Web

For production set `EXPO_PUBLIC_MILVAYO_WEB_APP_CHECK=recaptcha-v3` and `EXPO_PUBLIC_MILVAYO_RECAPTCHA_SITE_KEY` to the site's public key. The registered Enterprise provider is also supported through `recaptcha-enterprise` and its matching public key. Keep the project on Spark. Verify the public origin against the approved reCAPTCHA and Firebase Auth domains.

For a loopback development build, set `EXPO_PUBLIC_MILVAYO_WEB_APP_CHECK=debug`. Use the browser console to prompt for the registered **Web** debug credential without entering it in the command or displaying its value. Keep DevTools network recording off when supplying the credential. Reload the same tab.

```js
{ const credential = window.prompt('Milvayo Web App Check debug credential'); if (credential) sessionStorage.setItem('milvayo-app-check-debug-token', credential.trim()); }
```

Clear the session value when finished. The app limits this branch to development bundles on loopback. It avoids the Firebase SDK debug-global mode because the installed SDK prints that credential. The client exchanges the registered credential directly with the Firebase endpoint and lets the SDK attach the expiring attestation. [Firebase exchange API](https://firebase.google.com/docs/reference/appcheck/rest/v1/projects.apps/exchangeDebugToken)

## Android

Set the public Android app ID and client API key using the registered Android app's Firebase CLI SDK config. Choose `play-integrity` for a signed production build or `debug` only for a development build. NPM dependencies remain unchanged. Native App Check is an opt-in build candidate. The existing Android build keeps its original autolinking setup. The Firebase Android SDK obtains Play Integrity attestation for the Android registration and the JS SDK attaches it to existing Auth and Firestore requests.

In a disposable checkout, opt into the candidate module and regenerate the native project.

```bash
npm pkg set 'expo.autolinking.nativeModulesDir=./src/platform/modules'
npx expo prebuild --platform android --no-install
```

Native build and install require an Android SDK toolchain or the existing Android workflow. Check the signing certificate against the Firebase Android registration before testing Play Integrity. Expo Go lacks the custom native module. [Expo native modules](https://docs.expo.dev/workflow/customizing/) · [Firebase Play Integrity](https://firebase.google.com/docs/app-check/android/play-integrity-provider/)

For a debuggable custom build, place the separately registered **Android** debug credential in the app's private `no_backup/milvayo-app-check-debug` file. On an authorized ADB connection the credential can be entered with terminal echo disabled. Run this in Bash without shell tracing.

```bash
set +x
IFS= read -rs -p 'Android App Check debug credential: ' milvayo_debug_credential
printf '\n'
printf '%s' "$milvayo_debug_credential" | adb shell -T 'run-as com.milvayo.projects sh -c "umask 077; mkdir -p no_backup; cat > no_backup/milvayo-app-check-debug"'
unset milvayo_debug_credential
```

The app never ships this file. The native release source set excludes the debug exchange code. Keep test credentials out of Expo environment variables, CI build settings, source, screenshots, logs and support reports. Remove the private file when finished.

### Signing requirements

The existing GitHub Android APK workflow checks the original Milvayo certificate before and after signing an ARM64 release. It uses the default Expo module discovery configuration. For an App Check acceptance artifact, use the opt-in autolinking step above before Expo prebuild in a separate build checkout with the appropriate public SDK configuration. The standard APK workflow has not been dispatched for this checkpoint.

- Keep the application ID `com.milvayo.projects` for the existing Firebase Android registration. Identify the certificate actually signing the installed build. Use `apksigner verify --print-certs path/to/milvayo.apk` from Android SDK Build Tools, or the Play Console App Integrity page for the Play-distributed artifact. Keep keystores and signing passwords outside the repository. [Expo app signing](https://docs.expo.dev/app-signing/app-credentials/)
- For Play Integrity, use the installed artifact's signing certificate SHA-256. A Play-distributed artifact uses the Play app-signing certificate. A directly installed artifact uses the local signing certificate. Linking the Play project and selecting verdicts for the actual distribution channel require separate live configuration. Default Play recognition is unavailable to apps unpublished on Play. [Firebase Play Integrity setup](https://firebase.google.com/docs/app-check/android/play-integrity-provider)
- Future native Google sign-in needs a custom build and an Android OAuth registration matching the package and signing certificate SHA-1, plus the Web OAuth client for the ID token audience. Native Google OAuth integration and device consent are pending. [Expo Google authentication](https://docs.expo.dev/guides/google-authentication/)

## Acceptance

Compare verified/invalid requests in the Firebase App Check console with enforcement left off. Exercise the Web production provider on the approved origin, the Web loopback debug exchange, Android debug on the matching custom build, and Play Integrity on a correctly signed device build. Test real Google and Apple popup consent on Web, email verification delivery and password reset, Android persistent sessions, and guest mode. Keep results separate from the Auth emulator and Metro checks. Never capture an exchange request body or attestation header as evidence.

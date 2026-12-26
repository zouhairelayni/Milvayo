# Milvayo Spark Authentication — candidate setup

This is an authentication stage, not the collaboration rollout. No billable service, deployment, or automatic cloud import is included. Existing local workspaces remain device-owned, accessible without an account, and are not per-user private storage. Anyone with access to the unlocked app/device can access those local workspaces; back them up and use separate device profiles if necessary.

## Configure a dedicated Firebase Spark project

1. In Firebase Console create/select your dedicated Milvayo Spark project (ID beginning with `milvayo`). Do not attach billing or reuse RIVNA. Enable Authentication → Sign-in method → Email/Password and Google. Do not enable phone auth, anonymous auth, email-link sign-in, Identity Platform upgrade or any paid service.
2. Register a Web app; copy only the public API key, app ID, project ID and default auth domain. Copy `.env.example` to `.env.local` and fill in these four values. Set emulator to false. No service-account JSON, private keys, or OAuth client secret in the app.
3. For web Google sign-in, authorize the web origin in Authentication → Settings → Authorized domains; configure the consent/support email. Firebase's hosted Auth handler processes verification and reset links. Test the hosted page (including on your Android browser). Enable password policy and email enumeration protection where available on the selected plan; do not rely on client-only length checks.
4. Restart Metro after editing environment variables. Settings → Milvayo account contains email signup, login, reset, logout and verify/resend. Signup creates a Firebase Auth user, sets display name and requests verification. If sending fails the user is still created; sign in and resend. Open the email in the browser, then tap “I’ve verified my email” to reload the user and refresh the ID token.
5. Web/PWA: Continue with Google uses Firebase's actual Google popup provider. If popup blocked, allow it and retry. Native Android/iOS: email/password is supported by the SDK; native Google is **not implemented**. It requires a supported Google native sign-in integration, registered OAuth clients, SHA-1/SHA-256 for Android, a new development/release build and device QA (not Expo Go). Use the web app for Google in the interim.

Authentication has no Firestore profile document, membership read, listener, or write. Display name/email/verification are from Firebase Auth. Web uses browser local persistence; native uses SDK AsyncStorage persistence. No app code stores passwords or duplicates refresh tokens; native SDK persistence is not an encrypted device vault. Sign out before sharing a device. The identity handle invalidates on sign-out, UID changes and session errors; it is a foundation for future scoped cloud caches, not a proof of completed collaboration isolation. Security Rules require verified ID tokens for the Spark pilot. Live Spark project access remains disabled because the transport is emulator-only.

## Disposable Auth + Spark Firestore emulator (Termux)

From a disposable project-root checkout, install dependencies as usual. Start only the demo services (not the legacy default Firebase config):

```bash
firebase emulators:start --config firebase.spark.json --project demo-milvayo-spark --only auth,firestore
```

In a second Termux session configure the app:

```bash
cp .env.example .env.local
# Edit .env.local:
# EXPO_PUBLIC_MILVAYO_FIREBASE_PROJECT_ID=demo-milvayo-spark
# EXPO_PUBLIC_MILVAYO_AUTH_EMULATOR=true
# EXPO_PUBLIC_MILVAYO_AUTH_EMULATOR_HOST=127.0.0.1
npx expo start --clear
```

If opened on another device, bind emulators deliberately to a private LAN interface and use its IP; the supplied config listens on localhost only. Test accounts and email links are synthetic in the emulator. See emulator terminal logs for generated verification/reset URLs.

```bash
node --test tests/cloud/spark-auth.test.cjs tests/cloud/spark-pilot.test.cjs
MILVAYO_SPARK_EMULATORS=1 node --test tests/cloud/spark-auth.emulator.test.cjs tests/cloud/spark-pilot.emulator.test.cjs
npm test
npx expo install --check
```

Confirm the user can launch and edit existing guest data while offline or unconfigured; sign up, verify, restart, reset, switch accounts, sign out; reject unverified/mismatched UID operations and observe zero Firestore operations on Auth-only flows. No live deployment commands in this candidate. Legacy emulator workflow remains separate and works only with its own demo project; never enter live credentials there.

Rollback: export existing local work before changing code, restore the prior candidate source, keep local AsyncStorage untouched, remove .env.local if not used and restart. Firebase users created in a real project are not automatically removed by code rollback.

Official SDK references:
- https://firebase.google.com/docs/reference/js/auth
- https://firebase.google.com/docs/auth/web/google-signin
- https://docs.expo.dev/workflow/customizing/

## Verify the demo collaboration slice

Use the local Spark emulator command above and two verified emulator accounts. Set `EXPO_PUBLIC_MILVAYO_INVITE_URL` to the same HTTPS origin and path on both clients to enable invitation links. For emulator testing this can be a synthetic HTTPS URL. Copy and paste the received link into Settings → Milvayo account → Open Spark demo. Acceptance is explicit and does not require visiting the URL.

1. Create a demo project and task as the owner. Send an invitation to the second account's verified email. Verify that a different account cannot accept it.
2. Accept as the intended recipient and open the project. Use **Contributor** to test editing and **Viewer** to verify restricted access. To change or remove a member, use their displayed account ID in the owner controls.
3. On one client, rename a task while the emulator is unreachable. Confirm the edit stays queued, reconnect and retry. Check the second client's live task page. Try two independent field changes through the emulator tests and compare the final task.
4. Remove the member. Verify access expires and older pending invitations cannot restore it. Issue a fresh link if the member should rejoin. Confirm local project editing and backup still work.

Device results belong in [Stage B Auth QA](../qa/spark-auth/QA.md) and the [collaboration checkpoint](../qa/spark-foundation/COLLABORATION-CHECKPOINT.md). Demo collaboration uses a narrow schema for tasks. Existing device-owned projects remain outside this workflow.

## Apple and App Check

Web accounts also have an Apple popup adapter. Use the same authorized Web origin as for Google and test real Apple consent separately from the Auth emulator. The opt-in App Check modes, private debug setup and Android build preparation are documented in [Milvayo App Check](spark-app-check.md). Expo Go keeps the existing email/password flow and local guest mode. The live enforcement policy remains unchanged.

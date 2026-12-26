# Shared task and time-screen candidate

This is an emulator-only integration prepared on top of 19fb08f. The existing Spark environment setup remains unchanged. In Settings, sign into a verified demo account. In Tasks, tap **Shared tasks**, discover your projects or enter a demo project ID, open a project, select a task, and edit title/priority, read/post comments, or log your own time. Use **Shared time entries** in Team capacity to access the same project/task selector and time controls without project administration or comment editing.

Time entries use a selected work date and exact decimal hours from 0.01 to 24, with an optional note. The existing journal saves the intent before trying Firestore. Acknowledged entries are not reread automatically: explicitly refresh the task's time page to see them. Next-page reads are explicit. The queue count, retry and conflict review remain available. Reopening a project requires the existing emulator access; persistent offline project projection is not yet implemented. Close the sheet before opening another project editor elsewhere. No local project or cost totals are modified.

Current policy: time records are immutable, rate snapshots are chosen at the first successful commit and the underlying rate field is accessible to active project members. No currency or private rate policy has been assumed by this UI; rate administration and historical migration remain open. Delegated time, time corrections and linked deletion remain legacy workflows.

Run in Termux from the checkout:
```sh
npm ci
npx expo install --check
bash mtest.sh
bash moctest.sh
bash moctest.sh --emulator
```
Start the existing disposable Spark emulator and Metro per the Spark setup guide. Verify Tasks and Team capacity in Web and Expo Go, including account switching, no stale data after leaving a screen, viewer and contributor roles, reconnect/retry and local-only workflows. Use synthetic demo projects. Do not enable App Check enforcement, billing or live transport.

Rollback: restore the pre-update source from 19fb08f (or apply the inverse diff); do not remove AsyncStorage journals, local project backups or Firestore records. Existing queued time intents are readable by 19fb08f. No deployment is needed as rules and indexes are unchanged.

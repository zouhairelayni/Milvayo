// /src/store/backupJobs.js
import { niyavCodec } from './niyavPrimitives';
import { readyFiles } from './readyBackupFiles';
const { createBackupJobController } = require('./backupJobCore.cjs');

// One controller per mounted workspace scope: changing tabs or unmounting Backup does NOT abort work.
// Expo Go may suspend the JS runtime after the OS backgrounds the app. A pending job then resumes
// only if the process survives; a terminated job is reported interrupted, never silently resumed
// with a stored password. Proper uninterrupted processing requires a native foreground service.
export const createBackupJobs = storage => createBackupJobController({
  encode: niyavCodec.encode,
  decode: niyavCodec.decode,
  ...readyFiles(storage),
});

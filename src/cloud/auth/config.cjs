// /src/cloud/auth/config.cjs
'use strict';
function resolveConfig(env) {
  require('../spark/target.cjs').validateLive(env);
  const projectId = (env.projectId || '').trim();
  if (!projectId) return null;
  if (projectId === 'demo-milvayo-spark') {
    if (env.emulator !== 'true') throw Error('The Spark demo project requires explicit emulator mode');
    if (env.apiKey || env.appId || env.authDomain) throw Error('Mixed Firebase demo and hosted settings');
    const host = env.host || '127.0.0.1';
    if (!/^(localhost|127\.0\.0\.1|10\.(\d{1,3}\.){2}\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/.test(host) ||
        host.split('.').some(part => /^\d+$/.test(part) && +part > 255)) throw Error('Use a private Auth emulator host');
    return { options: { projectId, apiKey: 'milvayo-spark-emulator', appId: 'milvayo-spark-emulator' }, emulatorUrl: 'http://' + host + ':9198' };
  }
  if (env.host || env.emulator === 'true' || !/^milvayo[a-z0-9-]{0,22}$/.test(projectId) || projectId.endsWith('-')) throw Error('Use a dedicated Milvayo Firebase project');
  if (!env.apiKey || !env.appId || !env.authDomain) throw Error('Firebase Auth configuration is incomplete');
  // Restrict Auth handler to the dedicated project's default Firebase domain.
  if (env.authDomain !== projectId + '.firebaseapp.com') throw Error('Use the dedicated Milvayo Firebase Auth domain');
  return { options: { projectId, apiKey: env.apiKey, appId: env.appId, authDomain: env.authDomain }, emulatorUrl: null };
}
// Public OAuth audience matched against both Google provider and Android app configuration.
const googleWebClientId = '743625866918-4g5360cdup0ch73k6vdm76u2rcqchssh.apps.googleusercontent.com';
module.exports = { resolveConfig, googleWebClientId };

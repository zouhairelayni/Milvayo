// /src/cloud/auth/appCheckConfig.cjs
'use strict';

const WEB_DEBUG_KEY = 'milvayo-app-check-debug-token';
const DEBUG_TOKEN = /^[a-zA-Z0-9_-]{16,128}$/;

function webAppCheckConfig({ mode, siteKey, development, hostname, readDebugToken }) {
  if (mode === 'debug') {
    if (!development || !['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname)) return null;
    const token = readDebugToken();
    return typeof token === 'string' && DEBUG_TOKEN.test(token) ? { mode, token } : null;
  }
  if (!['recaptcha-v3', 'recaptcha-enterprise'].includes(mode) || !siteKey?.trim()) return null;
  return { mode, siteKey: siteKey.trim() };
}

function androidAppCheckConfig({ mode, development, options, appId, apiKey }) {
  if (options.projectId !== 'milvayo' || !/^1:743625866918:android:[a-f0-9]+$/.test(appId ?? '') || !apiKey?.trim()) return null;
  if (mode !== 'play-integrity' && !(mode === 'debug' && development)) return null;
  return { mode, projectId: options.projectId, appId, apiKey: apiKey.trim() };
}

async function exchangeWebDebugToken({ projectId, appId, apiKey }, token, fetchToken = globalThis.fetch) {
  if (projectId !== 'milvayo' || !/^1:743625866918:web:[a-f0-9]+$/.test(appId ?? '') ||
      !apiKey || typeof token !== 'string' || !DEBUG_TOKEN.test(token)) {
    throw Error('App Check debug configuration is unavailable');
  }
  const endpoint = 'https://firebaseappcheck.googleapis.com/v1/projects/' + projectId +
    '/apps/' + appId + ':exchangeDebugToken?key=' + encodeURIComponent(apiKey);
  try {
    const response = await fetchToken(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ debugToken: token }),
      redirect: 'error',
    });
    if (!response.ok) throw Error('Token exchange was refused');
    const result = await response.json();
    const ttl = typeof result.ttl === 'string' && /^\d+(?:\.\d+)?s$/.test(result.ttl)
      ? Number(result.ttl.slice(0, -1)) : 0;
    if (!(ttl > 0 && ttl <= 604800) || typeof result.token !== 'string' || !result.token) throw Error('Invalid result');
    return { token: result.token, expireTimeMillis: Date.now() + ttl * 1000 };
  } catch {
    throw Error('App Check debug token exchange did not finish');
  }
}

module.exports = { WEB_DEBUG_KEY, webAppCheckConfig, androidAppCheckConfig, exchangeWebDebugToken };

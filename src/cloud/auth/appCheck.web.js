// /src/cloud/auth/appCheck.web.js
import {CustomProvider,initializeAppCheck,ReCaptchaEnterpriseProvider,ReCaptchaV3Provider} from 'firebase/app-check';
const {WEB_DEBUG_KEY,webAppCheckConfig,exchangeWebDebugToken}=require('./appCheckConfig.cjs');

export function configureAppCheck(app) {
  if(typeof window==='undefined') return;
  // A production provider must never inherit a debug override from the page.
  delete window.FIREBASE_APPCHECK_DEBUG_TOKEN;
  const config=webAppCheckConfig({
    mode:process.env.EXPO_PUBLIC_MILVAYO_WEB_APP_CHECK,
    siteKey:process.env.EXPO_PUBLIC_MILVAYO_RECAPTCHA_SITE_KEY,
    development:__DEV__,
    hostname:window.location.hostname,
    readDebugToken:()=>{
      try {return window.sessionStorage.getItem(WEB_DEBUG_KEY);} catch {return null;}
    }
  });
  if(!config) return;
  if(config.mode==='debug') {
    // Firebase's built-in debug mode logs even a preconfigured token.
    initializeAppCheck(app,{provider:new CustomProvider({
      getToken:()=>exchangeWebDebugToken(app.options,config.token)
    }),isTokenAutoRefreshEnabled:true});
    return;
  }
  const Provider=config.mode==='recaptcha-enterprise'?ReCaptchaEnterpriseProvider:ReCaptchaV3Provider;
  initializeAppCheck(app,{provider:new Provider(config.siteKey),isTokenAutoRefreshEnabled:true});
}

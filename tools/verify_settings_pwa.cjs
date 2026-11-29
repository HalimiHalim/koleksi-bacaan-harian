const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fixture}=require('./verify_user_settings_restore.cjs');
const root=path.resolve(__dirname,'..'),stage=process.env.SETTINGS_UPGRADE_STAGE||'/tmp/islamic-app-settings-qa/upgrade';
const url=process.env.SETTINGS_UPGRADE_URL||'http://127.0.0.1:8842/',out=process.env.SETTINGS_QA_OUTPUT||'/tmp/islamic-app-settings-qa';
fs.mkdirSync(out,{recursive:true});
const journal='hak-settings-restore-journal-v1';
const snapshot=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function ready(p){await p.waitForFunction(()=>!!navigator.serviceWorker.controller&&window.QuranChecklist?.ready);await p.waitForTimeout(200)}
(async()=>{const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
 const c=await b.newContext({acceptDownloads:true,viewport:{width:390,height:844},timezoneId:'Asia/Kuala_Lumpur'}),p=await c.newPage();p.setDefaultTimeout(20000);
 await p.goto(url);await p.evaluate(async()=>{await navigator.serviceWorker.ready});await p.reload();await ready(p);
 assert(await p.evaluate(async oldCache=>(await caches.keys()).includes(oldCache),process.env.SETTINGS_BASELINE_CACHE||'uwa-bacaan-harian-v301-export-settings'));
 await p.evaluate(values=>{for(const k of Object.keys(localStorage))if(k.startsWith('uwa-'))localStorage.removeItem(k);Object.entries(values).forEach(([k,v])=>localStorage.setItem(k,v));localStorage.setItem('other-app-data','keep')},fixture());await p.reload();await ready(p);
 const expected=await snapshot(p);
 let legacyFile=process.env.SETTINGS_LEGACY_EXPORT_FILE;
 if(!legacyFile){
  await p.locator('[data-app-view="reference"]').click();await p.locator('.settings-backup summary').click();
  const pending=p.waitForEvent('download');await p.locator('#export-settings').click();const file=await pending;
  legacyFile=path.join(out,'legacy-export-v1.json');await file.saveAs(legacyFile);
 }
 assert.deepEqual(JSON.parse(fs.readFileSync(legacyFile)).storage,Object.fromEntries(Object.entries(expected).filter(([k])=>k.startsWith('uwa-'))));
 for(const name of ['index.html','service-worker.js','user-settings.js'])fs.copyFileSync(path.join(root,name),path.join(stage,name));
 await p.evaluate(async()=>{await(await navigator.serviceWorker.getRegistration()).update()});
 await p.waitForFunction(async oldCache=>{const keys=await caches.keys();return keys.includes('uwa-bacaan-harian-v302-settings-restore')&&!keys.includes(oldCache)},process.env.SETTINGS_BASELINE_CACHE||'uwa-bacaan-harian-v301-export-settings');
 await p.reload();await ready(p);assert.deepEqual(await snapshot(p),expected);
 await c.setOffline(true);await p.waitForFunction(()=>!navigator.onLine);await p.reload({waitUntil:'domcontentloaded'});await ready(p);await p.locator('#settings-toggle').click();
 const offlineDownload=p.waitForEvent('download');await p.locator('#export-settings').click();const offline=await offlineDownload;assert.equal(await offline.failure(),null);
 await p.locator('#settings-close').click();
 // Replace the profile with different isolated personal data, then restore the genuine old UI export offline.
 await p.evaluate(()=>{localStorage.setItem('uwa-theme','royal');localStorage.setItem('uwa-custom-readings-v1','[]')});
 await p.reload();await ready(p);await p.locator('#settings-toggle').click();await p.locator('#restore-settings-file').setInputFiles(legacyFile);await p.locator('#restore-confirmation').waitFor({state:'visible'});
 await Promise.all([p.waitForEvent('load'),p.locator('#restore-confirm').click()]);await ready(p);assert.deepEqual(await snapshot(p),expected);
 const restarted=await c.newPage();await restarted.goto(url);await ready(restarted);assert.deepEqual(await snapshot(restarted),expected);await restarted.close();
 // Simulate interruption mid-transaction; the early script must restore all original values before app initialization.
 await p.evaluate(({journal,before})=>{localStorage.setItem(journal,JSON.stringify({schema:1,before}));localStorage.setItem('uwa-theme','midnight');localStorage.setItem('uwa-partial','interrupted')},{journal,before:Object.fromEntries(Object.entries(expected).filter(([k])=>k.startsWith('uwa-')))});
 await p.reload();await ready(p);assert.deepEqual(await snapshot(p),expected);
 // Persistent rollback failure retains the journal and blocks app interaction, with a recovery export and retry.
 await p.evaluate(({journal,before})=>{localStorage.setItem(journal,JSON.stringify({schema:1,before}));localStorage.setItem('uwa-theme','midnight')},{journal,before:Object.fromEntries(Object.entries(expected).filter(([k])=>k.startsWith('uwa-')))});
 await p.addInitScript(()=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='uwa-theme')throw Error('Synthetic persistent refusal');return window.originalSet.call(this,k,v)}});
 await p.reload();await p.locator('#restore-retry-recovery').waitFor({state:'visible'});assert(await p.locator('.shell').evaluate(e=>e.inert));
 const recoveryPending=p.waitForEvent('download');await p.locator('#export-settings').click();const recovery=await recoveryPending;const recoveryFile=path.join(out,'recovery-before.json');await recovery.saveAs(recoveryFile);
 assert.deepEqual(JSON.parse(fs.readFileSync(recoveryFile)).storage,Object.fromEntries(Object.entries(expected).filter(([k])=>k.startsWith('uwa-'))));
 await p.evaluate(()=>Storage.prototype.setItem=window.originalSet);
 await Promise.all([p.waitForEvent('load'),p.locator('#restore-retry-recovery').click()]);await ready(p);assert.deepEqual(await snapshot(p),expected);
 fs.writeFileSync(path.join(out,'pwa-report.json'),JSON.stringify({legacyExportPath:true,legacySchemaCompatible:true,cacheUpgradePreserved:Object.keys(expected).length,offlineExport:true,offlineRestore:true,restart:true,interruptedRollback:true,persistentFailureRecoveryExportAndRetry:true,unrelatedDataPreserved:true,physicalIOS:false},null,2));
 console.log('PASS PWA: actual old export restored offline; update/restart preserve every value; interrupted and persistent-failure recovery verified');await c.close();
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});

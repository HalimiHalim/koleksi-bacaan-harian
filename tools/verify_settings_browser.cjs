const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fixture}=require('./verify_user_settings_restore.cjs');
const url=process.env.SETTINGS_QA_URL||'http://127.0.0.1:8840/';
const out=process.env.SETTINGS_QA_OUTPUT||'/tmp/islamic-app-settings-qa';fs.mkdirSync(out,{recursive:true});
const all=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
const app=values=>Object.fromEntries(Object.entries(values).filter(([k])=>k.startsWith('uwa-')));
async function ready(p){await p.waitForFunction(()=>window.QuranChecklist?.ready&&document.querySelectorAll('[data-favourite-open]').length>=0);await p.waitForTimeout(150)}
async function open(p){await p.locator('#settings-toggle').click();await p.locator('#settings-dialog').waitFor({state:'visible'})}
async function exportFile(p,name){const pending=p.waitForEvent('download');await p.locator('#export-settings').click();const download=await pending;assert.equal(await download.failure(),null);const target=path.join(out,name);await download.saveAs(target);return target}
async function preview(p,file){await p.locator('#restore-settings-file').setInputFiles(file);await p.locator('#restore-confirmation').waitFor({state:'visible'});assert.match(await p.locator('#restore-settings-status').innerText(),/belum diubah/)}
(async()=>{const b=await chromium.launch({executablePath:process.env.QURAN_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}),results=[];
try{
 for(const width of [320,390,1280]){
  const c=await b.newContext({viewport:{width,height:844},timezoneId:'Asia/Kuala_Lumpur',serviceWorkers:'block',acceptDownloads:true}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await ready(p);
  await p.evaluate(values=>{for(const key of Object.keys(localStorage))if(key.startsWith('uwa-'))localStorage.removeItem(key);for(const[k,v]of Object.entries(values))localStorage.setItem(k,v);localStorage.setItem('other-app-secret','not in export')},fixture());
  await p.reload();await ready(p);
  // Real add/edit/assign and delete remain usable after the Settings move.
  await p.locator('[data-app-view="reference"]').click();await p.locator('#add-reading').click();
  await p.locator('#reading-name').fill('Doa tambahan melalui UI');await p.locator('#reading-arabic').fill('اللَّهُمَّ اغْفِرْ لِي');await p.locator('#save-reading').click();
  const added=await p.locator('tr.custom-row').last().getAttribute('data-reading-id');
  await p.locator(`tr[data-reading-id="${added}"] button`).last().click();await p.locator('#reading-name').fill('Doa tambahan disunting');await p.locator('#save-reading').click();
  await p.locator(`tr[data-reading-id="${added}"] button`).first().click();await p.locator('.add-picker input[value="evening"]').check();await p.locator('.picker-save').click();
  assert.equal(await p.locator('.settings-backup').count(),0);assert.equal(await p.locator('#export-settings').count(),1);
  await open(p);
  for(const theme of ['emerald','midnight','minimal','royal','sepia']){
   await p.locator(`.theme-option[data-theme="${theme}"]`).click();
   assert.equal(await p.evaluate(()=>localStorage.getItem('uwa-theme')),theme);
   assert.equal(await p.locator(`.theme-option[data-theme="${theme}"]`).getAttribute('aria-checked'),'true');
   assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme||'emerald'),theme);
  }
  await p.keyboard.press('Escape');assert.equal(await p.locator('#settings-dialog').isVisible(),false);assert.equal(await p.evaluate(()=>document.activeElement.id),'settings-toggle');
  await p.reload();await ready(p);assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),'sepia');await open(p);
  await p.locator('.theme-option').first().focus();await p.keyboard.press('ArrowDown');assert.equal(await p.evaluate(()=>localStorage.getItem('uwa-theme')),'midnight');await p.locator('.theme-option[data-theme="sepia"]').click();
  const expected=app(await all(p)),backupFile=await exportFile(p,`source-${width}.json`);
  assert.deepEqual(JSON.parse(fs.readFileSync(backupFile)).storage,expected);
  assert.equal(await p.locator('#settings-dialog').evaluate(e=>e.scrollWidth>e.clientWidth),false);
  await p.locator('#settings-dialog').screenshot({path:path.join(out,`settings-${width}.png`)});
  const d=await b.newContext({viewport:{width,height:844},timezoneId:'Asia/Kuala_Lumpur',serviceWorkers:'block',acceptDownloads:true}),q=await d.newPage();q.on('pageerror',e=>errors.push(e.message));
  await q.goto(url);await ready(q);await q.evaluate(()=>{localStorage.setItem('other-app-secret','preserve target');localStorage.setItem('uwa-theme','royal')});await open(q);
  const before=await all(q);await preview(q,backupFile);assert.deepEqual(await all(q),before);
  // The single Export data control offers a backup of the current target before replacement.
  const beforeFile=await exportFile(q,`before-replace-${width}.json`);assert.deepEqual(JSON.parse(fs.readFileSync(beforeFile)).storage,app(before));
  await q.locator('#restore-cancel').click();assert.deepEqual(await all(q),before);assert.equal(await q.locator('#restore-confirmation').isVisible(),false);
  for(const [name,content]of [['invalid','{invalid'],['incompatible',JSON.stringify({...JSON.parse(fs.readFileSync(backupFile)),schemaVersion:999})],['hostile','{"__proto__":{},"schemaVersion":1}']]){
   await q.locator('#restore-settings-file').setInputFiles({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(content)});
   await q.waitForFunction(()=>document.querySelector('#restore-settings-status').textContent.startsWith('Pemulihan dihentikan.'));
   assert.deepEqual(await all(q),before);assert.equal(await q.locator('#restore-confirmation').isVisible(),false);
  }
  // One-shot quota failure after several mutations must roll back and allow retry.
  await preview(q,backupFile);
  await q.evaluate(()=>{const set=Storage.prototype.setItem;let count=0;Storage.prototype.setItem=function(k,v){if(k.startsWith('uwa-')&&++count===4)throw Error('Synthetic quota refusal');return set.call(this,k,v)};window.restoreOriginalSet=set});
  await q.locator('#restore-confirm').click();await q.waitForFunction(()=>document.querySelector('#restore-settings-status').textContent.includes('Data asal telah disahkan kekal'));
  assert.deepEqual(await all(q),before);await q.evaluate(()=>Storage.prototype.setItem=window.restoreOriginalSet);
  await Promise.all([q.waitForEvent('load'),q.locator('#restore-confirm').click()]);await ready(q);
  const restored=await all(q);assert.deepEqual(app(restored),expected);assert.equal(restored['other-app-secret'],'preserve target');assert.equal(restored['hak-settings-restore-journal-v1'],undefined);
  assert.equal(await q.evaluate(()=>document.documentElement.dataset.theme),'sepia');
  await q.locator('[data-app-view="reference"]').click();assert.equal(await q.locator('tr.custom-row').count(),3);
  assert.equal(await q.locator('#bacaan-u-zikir .fadilat img').count(),0);assert.match(await q.locator('#bacaan-u-zikir .fadilat').innerText(),/<img src=x/);
  assert.match(await q.locator('#zikir-1 .arabic').innerText(),/أَسْتَغْفِرُ اللَّهَ/);
  await q.locator('[data-app-view="morning"]').click();assert.deepEqual(await q.locator('#morning-checklist .check-row').evaluateAll(rows=>rows.map(r=>r.dataset.zikirId)),JSON.parse(expected['uwa-navigation-renovation-trial-v1-order-morning']));
  assert(await q.locator('#morning-checklist [data-zikir-id="u-zikir"] input').isChecked());
  await q.locator('[data-app-view="allday"]').click();await q.locator('[data-favourite-open="28:3"]').waitFor();assert.equal(await q.locator('[data-favourite-open]').count(),2);
  assert(await q.locator('#allday-checklist [data-zikir-id="112"] input').isChecked());
  await q.reload();await ready(q);assert.deepEqual(app(await all(q)),expected);
  // A fresh page in the same isolated profile represents app/PWA restart.
  const restart=await d.newPage();await restart.goto(url);await ready(restart);assert.deepEqual(app(await all(restart)),expected);await restart.close();
  // Delete restored custom content through its real UI path.
  await q.locator('[data-app-view="reference"]').click();await q.locator(`tr[data-reading-id="${added}"] button`).last().click();await q.locator('#delete-reading').click();await q.locator('#delete-accept').click();assert.equal(await q.locator(`tr[data-reading-id="${added}"]`).count(),0);
  assert.deepEqual(errors,[]);results.push({width,rawKeysCompared:Object.keys(expected).length,roundTrip:true,reloadAndRestart:true,uiContentThemeAndRelationships:true,cancel:true,invalidAndIncompatibleAndHostile:true,rollbackAndRetry:true,unrelatedPreserved:true,errors});
  await d.close();await c.close();console.log('PASS settings round trip',width,Object.keys(expected).length,'keys exactly compared');
 }
 fs.writeFileSync(path.join(out,'roundtrip-report.json'),JSON.stringify({url,results,physicalIPhoneSafari:false},null,2));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});

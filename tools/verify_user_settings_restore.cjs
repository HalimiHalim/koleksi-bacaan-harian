const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createBackup,parseBackup,replaceData,recover,snapshot,JOURNAL_KEY} = require('../user-settings.js');
const chapters = JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../quran/chapters.json')));
const trial='uwa-navigation-renovation-trial-v1', quran='uwa-quran-checklist-v1';
function fixture() {
 const values = {
  'uwa-theme':'sepia', 'uwa-ios-install-help-dismissed':'true', 'uwa-quran-tajweed-v1':'on',
  'uwa-custom-readings-v1':JSON.stringify([{id:'u-doa',name:'Doa saya',arabic:'اللَّهُمَّ\nبَارِكْ',meaning:'Rahmat & berkat',reference:'Rujukan'},{id:'u-zikir',name:'Zikir saya',arabic:'سُبْحَانَ اللَّهِ',meaning:'Maha Suci Allah',reference:'Teks <img src=x onerror=alert(1)> disimpan sebagai teks'}]),
  'uwa-deleted-reading-ids-v1':'["u-deleted"]',
  'uwa-arabic-edits':'{"zikir-1":"أَسْتَغْفِرُ اللَّهَ<br>وَأَتُوبُ إِلَيْهِ"}',
  'uwa-selawat-21-stanzas-v1':'["s02","s01"]',
  [trial+'-initialized']:'{"schema":1}',
  [trial+'-members-morning']:'["4","u-zikir","21"]', [trial+'-order-morning']:'["u-zikir","21","4"]',
  [trial+'-members-evening']:'["1","u-doa"]', [trial+'-order-evening']:'["u-doa","1"]',
  [trial+'-daily-2026-11-29-morning']:'["u-zikir"]', [trial+'-daily-2026-11-29-evening']:'["u-doa"]',
  [quran+'-members']:'["1","28","112"]', [quran+'-order']:'["28","112","1"]',
  [quran+'-daily-2026-11-29']:'["112"]', [quran+'-migrated']:'{"schema":1,"unmapped":["15"]}',
  [quran+'-migration-backup']:'{"schema":1,"day":"2026-10-05","raw":{"uwa-routine-members-allday-v1":"[4,15]"}}',
  'uwa-quran-reader-v1':'{"bookmarks":["28:3","1:2"],"mode":"page","script":"uthmani","uthmaniMode":"page","last":{"surah":28,"ayah":3,"page":385,"mode":"page"},"extra":"preserve"}',
  'uwa-quran-recent-v1':'{"schema":1,"entries":[{"surah":28,"ayah":3,"page":385,"mode":"page"},{"surah":1,"ayah":2,"mode":"list"}]}',
  'uwa-quran-recent-v1-legacy-backup':'{"schema":1,"last":{"surah":1,"ayah":1,"mode":"list"}}',
  'uwa-quran-reader-v1-bookmarks-backup-v263':'{"schema":1,"bookmarks":["bad-reference"]}',
  'uwa-routine-members-morning-v1':'[4,5]', 'uwa-routine-order-morning-v1':'[5,4]',
  'uwa-daily-2020-01-01-morning':'[4]'
 };
 return values;
}
function memory(initial, fault=()=>{}) {
 const map=new Map(Object.entries(initial)); let step=0;
 return {map,get length(){return map.size},key:i=>[...map.keys()][i]??null,
  getItem(k){fault('get',k,++step,map);return map.get(k)??null},
  setItem(k,v){if(fault('set',k,++step,map)!=='silent')map.set(k,String(v))},
  removeItem(k){if(fault('remove',k,++step,map)!=='silent')map.delete(k)} };
}
function run() {
 const source=memory(fixture()), backup=createBackup(source,new Date('2026-11-29T01:02:03Z'));
 assert.deepEqual(parseBackup(JSON.stringify(backup),chapters),backup);
 const initial={'uwa-theme':'royal','uwa-custom-readings-v1':'[]','uwa-stale':'remove me','unrelated':'untouched'};
 let count=0;
 {
  const target=memory(initial); assert.deepEqual(replaceData(target,backup,snapshot(target),chapters),{ok:true});
  assert.deepEqual(snapshot(target),backup.storage); assert.equal(target.getItem('unrelated'),'untouched');assert.equal(target.getItem(JOURNAL_KEY),null);count++;
 }
 // Fail every mutation boundary, including journal creation and cleanup, by throwing or refusing silently.
 for(const mode of ['throw','silent','after-write'])for(let at=1;at<=Object.keys(backup.storage).length+4;at++) {
  let writes=0,failed=false;
  const target=memory(initial,(op,key,step,map)=>{
   if(!['set','remove'].includes(op)||++writes!==at)return;
   failed=true;
   if(mode==='silent')return 'silent';
   if(mode==='after-write'){if(op==='set')map.set(key,'partially written');else map.delete(key)}
   throw Error('synthetic storage refusal');
  });
  const result=replaceData(target,backup,snapshot(target),chapters);
  if(!result.ok){assert(result.rolledBack,mode+' at '+at);assert.deepEqual(Object.fromEntries(target.map),initial)}
  else assert.deepEqual(snapshot(target),backup.storage);
  count++;
 }
 // Persistent refusal after a partial replacement: keep durable recovery evidence, then recover exactly.
 {
  let writes=0,deny=false;
  const target=memory(initial,(op,key)=>{if(op==='set'&&++writes===4)deny=true;if(deny&&['set','remove'].includes(op))throw Error('persistent refusal')});
  const result=replaceData(target,backup,snapshot(target),chapters);assert(!result.ok&&!result.rolledBack);assert(target.map.has(JOURNAL_KEY));
  deny=false;writes=100;assert(recover(target));assert.deepEqual(Object.fromEntries(target.map),initial);count++;
 }
 // An interrupted transaction is recovered before startup; unrelated storage stays intact.
 {
  const target=memory({...initial,[JOURNAL_KEY]:JSON.stringify({schema:1,before:{'uwa-theme':'royal','uwa-custom-readings-v1':'[]','uwa-stale':'remove me'}})});
  target.map.set('uwa-theme','midnight');target.map.set('uwa-new','partial');assert(recover(target));assert.deepEqual(Object.fromEntries(target.map),initial);count++;
 }
 {
  const target=memory(initial),expected=snapshot(target);target.map.set('uwa-theme','emerald');
  assert.throws(()=>replaceData(target,backup,expected,chapters),/telah berubah/);assert.equal(target.getItem(JOURNAL_KEY),null);count++;
 }
 const invalid=[];
 const change=fn=>{const copy=JSON.parse(JSON.stringify(backup));fn(copy);return JSON.stringify(copy)};
 invalid.push('{',change(v=>v.schemaVersion=2),change(v=>delete v.storage),change(v=>v.format='other-app'),
  change(v=>v.storage['outside-app']='x'),change(v=>v.storage['uwa-unknown-feature']='x'),
  change(v=>v.storage['uwa-theme']='invalid'),change(v=>v.storage['uwa-custom-readings-v1']='{}'),
  change(v=>v.storage[trial+'-order-morning']='["orphan"]'),change(v=>delete v.storage[quran+'-members']),
  change(v=>v.storage['uwa-quran-reader-v1']='{"bookmarks":["1:999"]}'),
  change(v=>v.storage['uwa-arabic-edits']='{"zikir-1":"<img src=x onerror=alert(1)>"}'),
  change(v=>v.storage['uwa-custom-readings-v1']='[{"id":"u-a","name":"A","arabic":"","meaning":"","reference":"","__proto__":{}}]'),
  JSON.stringify(backup).replace('"schemaVersion":1','"__proto__":{},"schemaVersion":1'),
  change(v=>v.storage['uwa-quran-recent-v1']='{"schema":1,"entries":[{"surah":1,"ayah":9,"mode":"list"}]}'));
 for(const value of invalid){assert.throws(()=>parseBackup(value,chapters));count++}
 assert.deepEqual(parseBackup(JSON.stringify({...backup,storage:{}}),chapters).storage,{});count++;
 console.log('PASS settings restore:',count,'integrity groups; full raw comparison, mutation fault matrix, persistent failure/recovery, interruption, concurrent change, hostile/incompatible files');
}
if(require.main===module)run();
module.exports={fixture,chapters,run};

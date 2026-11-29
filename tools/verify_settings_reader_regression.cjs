const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const baseline=process.env.SETTINGS_BASELINE_URL||'http://127.0.0.1:8845/',candidate=process.env.SETTINGS_QA_URL||'http://127.0.0.1:8843/';
const out=process.env.SETTINGS_QA_OUTPUT||'/tmp/islamic-app-settings-qa';fs.mkdirSync(out,{recursive:true});
const cases=[];
for(const width of [320,390,1280]){
 for(const [script,tajweed]of [['uthmani','off'],['uthmani','on'],['simple','on']])for(const page of [1,446,604])cases.push({width,script,tajweed,page,mode:'page'});
 for(const [mode,script,tajweed]of [['list','uthmani','off'],['list','simple','on'],['classic','uthmani','off'],['classic','uthmani','on']])cases.push({width,script,tajweed,page:1,mode});
}
(async()=>{const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}),report=[];
try{
 for(const item of cases){const seen=[];
  for(const [phase,url]of [['baseline',baseline],['candidate',candidate]]){
   const c=await b.newContext({viewport:{width:item.width,height:844},serviceWorkers:'block'}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(url);await p.evaluate(item=>{
    const surah=item.page===446?37:item.page===604?112:1;
    const entry={surah,ayah:1,page:item.page,mode:item.mode};
    localStorage.setItem('uwa-quran-reader-v1',JSON.stringify({mode:item.mode,script:item.script,uthmaniMode:item.mode,bookmarks:[],last:entry}));
    localStorage.setItem('uwa-quran-recent-v1',JSON.stringify({schema:1,entries:[entry]}));localStorage.setItem('uwa-quran-tajweed-v1',item.tajweed);
   },item);await p.reload();await p.locator('[data-app-view="allday"]').click();await p.locator('#quran-tab-library').click();await p.locator('.quran-recent-item').first().click();
   const selector=item.mode==='list'?'#quran-verse-list':item.mode==='page'?'#quran-mushaf-page':'#quran-classic-page';
   await p.waitForFunction(({selector,mode})=>document.querySelector(selector)?.textContent.trim()&&document.querySelector('#quran-reader-status').textContent===''&&(mode!=='classic'||[...document.querySelectorAll('.quran-classic-line')].every(e=>e.style.fontSize)),{selector,mode:item.mode});await p.evaluate(()=>document.fonts.ready);
   const captured=await p.locator(selector).evaluate(e=>{
    const s=getComputedStyle(e);return {html:e.innerHTML,styles:[s.fontFamily,s.fontSize,s.lineHeight,s.direction,s.textAlign],tajweed:e.querySelectorAll('[class^="tajweed-"]').length,overflow:e.scrollWidth>e.clientWidth+1};
   });assert(!captured.overflow);assert.deepEqual(errors,[]);seen.push(captured);await c.close();
  }
  assert.deepEqual(seen[1],seen[0],JSON.stringify(item));report.push({...item,identicalDOMAndStyles:true,tajweedSpans:seen[1].tajweed,htmlSha256:crypto.createHash('sha256').update(seen[1].html).digest('hex')});
  if(report.length%13===0)console.log('PASS reader baseline comparison width',item.width);
 }
 fs.writeFileSync(path.join(out,'reader-regression.json'),JSON.stringify({baseline,candidate,cases:report},null,2));console.log('PASS reader regression:',report.length,'baseline comparisons; List, Page, Classic, both scripts, Tajweed, no Quran DOM or formatting changes');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});

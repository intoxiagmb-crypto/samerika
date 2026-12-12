import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import puppeteer from 'puppeteer-core';

const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname),'Local fixtures only');
const credentials=JSON.parse(readFileSync(new URL('../.solaris/demo-credentials.json',import.meta.url))).company;
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
mkdirSync('outputs/document-navigation',{recursive:true});
const act=(action,data)=>page.evaluate(async({action,data})=>{const r=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})});return {status:r.status,...await r.json()};},{action,data});
const snapshot=()=>page.evaluate(async()=>(await fetch('/api/business')).json());
const go=async path=>{await page.goto(origin+path,{waitUntil:'domcontentloaded'});await page.waitForSelector('.workspace');};
const button=async(selector,text)=>page.evaluate(({selector,text})=>{const target=Array.from(document.querySelectorAll(selector)).find(el=>el.textContent.trim()===text);assertButton(target);target.click();function assertButton(el){if(!el)throw new Error(`Missing button ${text}`);}},{selector,text});
const expectDetail=id=>page.waitForFunction(id=>new URLSearchParams(location.search).get('detail')===id&&document.querySelector('.detail-drawer>.mono')?.textContent===id,{},id);
const drawerTop=()=>page.$eval('.detail-drawer',el=>el.scrollTop);
const openDoc=async id=>{await page.evaluate(id=>Array.from(document.querySelectorAll('.related-record')).find(el=>el.textContent.includes(id)).click(),id);await expectDetail(id);};
const parentPosition=()=>page.evaluate(()=>{const drawer=document.querySelector('.detail-drawer');drawer.querySelector('details').open=true;drawer.scrollTop=drawer.scrollHeight;return drawer.scrollTop;});
const expectPosition=async expected=>{
 await page.waitForFunction(expected=>{const el=document.querySelector('.detail-drawer');return el&&Math.abs(el.scrollTop-Math.min(expected,el.scrollHeight-el.clientHeight))<3;},{},expected);
 assert.ok(await drawerTop()>500,'Must return to project documents, not the top');
 assert.equal(await page.$eval('.detail-drawer details',el=>el.open),true,'Expanded project section survives');
};
const startDelete=async()=>{await button('.detail-drawer button','Delete document');await page.waitForSelector('.action-confirmation');};
const confirmDelete=async()=>{const response=page.waitForResponse(r=>r.url().endsWith('/api/business')&&r.request().method()==='POST'&&JSON.parse(r.request().postData()||'{}').action==='document.delete');await page.click('.action-confirm-yes');return (await response).status();};
let leadId,projectId,originalLanguage,failDelete=false,pauseDelete=false,releaseDelete,markPaused;
await page.setRequestInterception(true);page.on('request',request=>{
 if(failDelete&&request.url().endsWith('/api/business')&&request.method()==='POST'&&JSON.parse(request.postData()||'{}').action==='document.delete'){
  failDelete=false;void request.respond({status:409,contentType:'application/json',body:'{"error":"Test conflict. Try again."}'});return;
 }
 if(pauseDelete&&request.url().endsWith('/api/business')&&request.method()==='POST'&&JSON.parse(request.postData()||'{}').action==='document.delete'){
  pauseDelete=false;releaseDelete=()=>request.continue();markPaused();return;
 }
 void request.continue();
});
try{
 await page.goto(origin+'/login/company',{waitUntil:'domcontentloaded'});
 assert.equal(await page.evaluate(async credentials=>(await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal:'company'})})).status,credentials),200);
 originalLanguage=(await snapshot()).user.profile?.language||'en';await act('preference.language',{language:'en'});
 const name=`Navigation fixture ${Date.now()}`;
 const lead=await act('lead.create',{name,mobile:'8'+Date.now().toString().slice(-9),address:'Test address',city:'Jaipur',state:'Rajasthan',pin:'302001',capacity:3,system:'On-grid',property:'Residential',finance:'Cash'});assert.equal(lead.status,200);leadId=lead.id;
 const project=await act('project.create',{leadId});assert.equal(project.status,200);projectId=project.id;
 const upload=async suffix=>{
  const result=await page.evaluate(async({projectId,suffix})=>{const body=new FormData();body.set('projectId',projectId);body.set('documentType','Other');body.set('file',new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNxkAAAAASUVORK5CYII='),c=>c.charCodeAt(0))],{type:'image/png'}),`Navigation ${suffix}.png`);const r=await fetch('/api/files',{method:'POST',body});return {status:r.status,...await r.json()};},{projectId,suffix});assert.equal(result.status,200);return result.id;
 };
 const normalAgent=await browser.userAgent();
 for(const mode of ['desktop','mobile','apk']){
  console.log(`Checking ${mode} document navigation…`);
  const documents=[];for(let i=0;i<4;i++)documents.push(await upload(`${mode}-${i}`));
  await page.setViewport(mode==='desktop'?{width:1440,height:950}:{width:390,height:844,isMobile:true,hasTouch:true});
  await page.setUserAgent(mode==='apk'?'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0':normalAgent);
  await go('/portal?view=projects');await page.type('input[aria-label="Search projects"]',name);
  const status=await page.$eval('[aria-label="Filter by status"]',el=>el.options[1].value);await page.select('[aria-label="Filter by status"]',status);
  await button('.projects-customer-name',name);await expectDetail(projectId);
  let position=await parentPosition();await openDoc(documents[0]);assert.equal(await drawerTop(),0,'New document starts at top');
  await page.evaluate(()=>history.back());await expectDetail(projectId);await expectPosition(position);
  await openDoc(documents[0]);await page.click('[aria-label="Close details"]');await expectDetail(projectId);await expectPosition(position);
  // No and failed deletion must keep the selected document and scroll position.
  await openDoc(documents[0]);await page.$eval('.detail-drawer',el=>{el.scrollTop=el.scrollHeight;});const documentPosition=await drawerTop();
  await startDelete();await page.click('.action-confirm-no');await page.waitForSelector('.action-confirmation',{hidden:true});assert.equal(await drawerTop(),documentPosition);
  await startDelete();failDelete=true;assert.equal(await confirmDelete(),409);await page.waitForSelector('.action-confirm-error');await expectDetail(documents[0]);
  assert.equal(await confirmDelete(),200);await page.waitForSelector('.action-confirmation',{hidden:true});await expectDetail(projectId);await expectPosition(position);
  await page.waitForFunction(id=>!Array.from(document.querySelectorAll('.related-record')).some(el=>el.textContent.includes(id)),{},documents[0]);
  await page.screenshot({path:`outputs/document-navigation/${mode}-after-delete.png`});
  // Back while a second deletion is in flight must not go back twice when it succeeds.
  position=await drawerTop();await openDoc(documents[1]);await startDelete();
  pauseDelete=true;const paused=new Promise(resolve=>{markPaused=resolve;});const deleting=confirmDelete();await paused;
  await page.evaluate(()=>history.back());await expectDetail(projectId);await releaseDelete();assert.equal(await deleting,200);
  await page.waitForFunction(()=>!document.querySelector('.workspace')?.hasAttribute('data-app-saving'));await expectDetail(projectId);await expectPosition(position);
  await page.click('[aria-label="Close details"]');await page.waitForSelector('.detail-drawer',{hidden:true});
  assert.equal(await page.$eval('input[aria-label="Search projects"]',el=>el.value),name);assert.equal(await page.$eval('[aria-label="Filter by status"]',el=>el.value),status);
  // Direct document deep links return to Documents without keeping a deleted id.
  await go(`/portal?view=documents&detail=${documents[2]}&type=document`);await expectDetail(documents[2]);await startDelete();assert.equal(await confirmDelete(),200);await page.waitForSelector('.detail-drawer',{hidden:true});
  assert.equal(new URL(page.url()).searchParams.get('detail'),null);assert.equal(new URL(page.url()).searchParams.get('view'),'documents');
  // Deleting from a filtered list keeps the search and current list position.
  await page.type('[aria-label="Search records"]','Navigation');
  await page.evaluate(id=>{const row=Array.from(document.querySelectorAll('.records-table tr')).find(el=>el.textContent.includes(id));row.scrollIntoView({block:'center'});row.querySelector('.project-delete').click();},documents[3]);
  const listY=await page.evaluate(()=>scrollY);await page.waitForSelector('.action-confirmation');assert.equal(await confirmDelete(),200);await page.waitForSelector('.action-confirmation',{hidden:true});
  assert.equal(await page.$eval('[aria-label="Search records"]',el=>el.value),'Navigation');assert.equal(new URL(page.url()).searchParams.get('view'),'documents');
  assert.ok(await page.evaluate(y=>Math.abs(scrollY-Math.min(y,document.documentElement.scrollHeight-innerHeight))<3,listY));
 }
 assert.deepEqual(errors,[]);console.log('PASS: Back/Close restores project position and expanded sections; delete returns to project records; repeat delete; cancellation/conflict; filters; direct links; list scroll; desktop/mobile/APK.');
}catch(error){await page.screenshot({path:'outputs/document-navigation/failure.png'});throw error;}finally{
 if(originalLanguage)await act('preference.language',{language:originalLanguage});
 if(projectId){const p=(await snapshot()).projects.find(p=>p.id===projectId);if(p)await act('project.delete',{id:p.id,version:p.version});}
 if(leadId){const l=(await snapshot()).leads.find(l=>l.id===leadId);if(l)await act('lead.delete',{id:l.id,version:l.version});}
 await browser.close();
}

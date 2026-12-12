import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import PDFDocument from 'pdfkit';

const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname),'Local fixtures only');
const credentials=JSON.parse(readFileSync(new URL('../.solaris/demo-credentials.json',import.meta.url))).company;
const output=resolve('outputs/document-preview');mkdirSync(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage(),errors=[],fileRequests=[],downloads=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.url().includes('/api/files?'))fileRequests.push({url:r.url(),type:r.resourceType()});});
const cdp=await browser.target().createCDPSession();
await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:output,eventsEnabled:true});
cdp.on('Browser.downloadWillBegin',e=>downloads.push(e));
const act=(action,data)=>page.evaluate(async({action,data})=>{const r=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})});return {status:r.status,...await r.json()};},{action,data});
const snapshot=()=>page.evaluate(async()=>(await fetch('/api/business')).json());
const go=async(id,type='document',view='documents')=>{await page.goto(`${origin}/portal?view=${view}&detail=${id}&type=${type}`,{waitUntil:'domcontentloaded'});await page.waitForSelector('.detail-drawer .document-preview-link');};
const open=async()=>{await page.click('.detail-drawer .document-preview-link');await page.waitForSelector('dialog.document-preview-dialog[open]');};
const rendered=()=>page.waitForFunction(()=>{const canvas=document.querySelector('.pdf-preview-pages canvas');return canvas?.width>0&&canvas.style.visibility==='visible';});
const closed=()=>page.waitForSelector('dialog.document-preview-dialog',{hidden:true});
async function fixturePdf(){const doc=new PDFDocument({size:'A4'}),chunks=[];const done=new Promise(r=>doc.on('end',()=>r(Buffer.concat(chunks).toString('base64'))));doc.on('data',c=>chunks.push(c));doc.fontSize(30).text('Preview test: page one').rect(60,150,200,80).fill('#1b7bb8');doc.addPage().fontSize(30).text('Preview test: page two');doc.end();return done;}
let projectId,leadId,originalLanguage;
try{
 await page.goto(`${origin}/login/company`);
 const login=await page.evaluate(async credentials=>(await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal:'company'})})).status,credentials);assert.equal(login,200);
 originalLanguage=(await snapshot()).user.profile?.language||'en';await act('preference.language',{language:'en'});
 const lead=await act('lead.create',{name:'Document preview test',mobile:'8'+Date.now().toString().slice(-9),address:'Test address',city:'Jaipur',state:'Rajasthan',pin:'302001',capacity:3,system:'On-grid',property:'Residential',finance:'Cash'});assert.equal(lead.status,200,JSON.stringify(lead));leadId=lead.id;
 const project=await act('project.create',{leadId});assert.equal(project.status,200);projectId=project.id;
 const upload=async(name,mime,base64)=>{const result=await page.evaluate(async({name,mime,base64,projectId})=>{const body=new FormData();body.set('projectId',projectId);body.set('documentType','Other');body.set('file',new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:mime}),name);const r=await fetch('/api/files',{method:'POST',body});return {status:r.status,...await r.json()};},{name,mime,base64,projectId});assert.equal(result.status,200,JSON.stringify(result));return result.id;};
 const pdfId=await upload('preview-test.pdf','application/pdf',await fixturePdf());
 const images={};for(const mime of ['image/png','image/jpeg']){
  const base64=await page.evaluate(mime=>{const canvas=document.createElement('canvas');canvas.width=400;canvas.height=240;const ctx=canvas.getContext('2d');ctx.fillStyle='#18783c';ctx.fillRect(0,0,400,240);ctx.fillStyle='white';ctx.font='26px sans-serif';ctx.fillText('Image preview test',30,100);return canvas.toDataURL(mime).split(',')[1];},mime);
  images[mime]=await upload(`preview-test.${mime==='image/png'?'png':'jpg'}`,mime,base64);
 }
 const normalAgent=await browser.userAgent();
 for(const mode of ['desktop','mobile','apk']){
  console.log(`Checking ${mode} preview and download…`);
  await page.setViewport(mode==='desktop'?{width:1440,height:1000}:{width:390,height:844,isMobile:true,hasTouch:true});
  await page.setUserAgent(mode==='apk'?'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0':normalAgent);
  await go(pdfId);const before=downloads.length;await open();await rendered();
  assert.equal(downloads.length,before,'Preview must not download');
  assert.ok(fileRequests.filter(r=>r.url.includes('preview=1')).every(r=>r.type==='fetch'),'Preview must not navigate to PDF');
  assert.ok(await page.$('.pdf-preview-controls button[aria-label="Previous page"][disabled]'));
  await page.click('[aria-label="Next page"]');await page.waitForFunction(()=>document.querySelector('.pdf-preview-pages canvas')?.getAttribute('aria-label')==='PDF page 2');await rendered();
  assert.ok(await page.$('[aria-label="Next page"][disabled]'));
  await page.click('[aria-label="Zoom in"]');await page.waitForFunction(()=>document.querySelector('.pdf-preview-controls').textContent.includes('125%'));await rendered();
  await page.click('[aria-label="Previous page"]');await rendered();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.screenshot({path:`${output}/${mode}-pdf.png`});
  await page.evaluate(()=>history.back());await closed();assert.ok(await page.$('.detail-drawer'),'Back should keep the underlying record');
  await open();await rendered();await page.keyboard.press('Escape');await closed();assert.ok(await page.$('.detail-drawer'),'Escape should close only preview');
  await open();await rendered();const count=downloads.length;
  await page.click('.document-preview-header a[download]');
  for(let i=0;i<30&&downloads.length===count;i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(downloads.length,count+1);assert.equal(downloads.at(-1).suggestedFilename,'preview-test.pdf');assert.ok(await page.$('dialog[open]'));
  await page.click('[aria-label="Close preview"]');await closed();
  const countDetail=downloads.length;await page.click('.detail-drawer a[download]');
  for(let i=0;i<30&&downloads.length===countDetail;i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(downloads.length,countDetail+1,'Existing Download private document must save');
  for(const id of Object.values(images)){await go(id);await open();await page.waitForFunction(()=>{const img=document.querySelector('.document-preview-image');return img?.complete&&img.naturalWidth===400;});await page.click('[aria-label="Close preview"]');await closed();}
  // The eye action shown in the recording, inside Project records, uses the same viewer.
  await go(projectId,'project','projects');await page.click('.detail-drawer button.document-preview-link[aria-label="Preview preview-test.pdf"]');await rendered();await page.click('[aria-label="Close preview"]');await closed();
 }
 // New APKs use native preview without fetching, downloading, or changing history.
 const integration=readFileSync(new URL('../android/app/src/main/assets/integration.js',import.meta.url),'utf8');
 const installNative=()=>page.evaluate(script=>{
  window.__previewCalls=[];
  window.prompt=(message,payload)=>{window.__previewCalls.push({message,payload:JSON.parse(payload)});return 'accepted';};
  (0,eval)(script);
 },integration);
 await go(projectId,'project','projects');await installNative();
 const nativeRequests=fileRequests.length,nativeDownloads=downloads.length,nativeUrl=page.url();
 await page.click('.detail-drawer button.document-preview-link[aria-label="Preview preview-test.pdf"]');
 await page.waitForFunction(()=>window.__previewCalls.length===1);
 assert.equal(await page.$('dialog.document-preview-dialog'),null);
 assert.equal(fileRequests.length,nativeRequests);assert.equal(downloads.length,nativeDownloads);assert.equal(page.url(),nativeUrl);
 const nativeCall=await page.evaluate(()=>window.__previewCalls[0]);
 assert.equal(nativeCall.message,'samerika:preview');assert.equal(nativeCall.payload.id,pdfId);assert.equal(nativeCall.payload.language,'en');
 // The same APK can take over an already-open dialog from the existing live bundle.
 await go(pdfId);await open();await installNative();await closed();
 assert.equal(await page.evaluate(()=>window.__previewCalls.length),1);
 assert.ok(await page.$('.detail-drawer'),'Native handoff keeps the source record');
 // A missing/unavailable native viewer keeps the browser fallback functional.
 await go(pdfId);await page.evaluate(()=>{window.SamerikaNative={previewDocument:()=>false};});
 await open();await rendered();await page.click('[aria-label="Close preview"]');await closed();
 // A denied file shows an error; it never opens/downloads the response.
 await go(pdfId);await page.setRequestInterception(true);
 const deny=r=>r.url().includes('/api/files?')&&r.url().includes('preview=1')?void r.respond({status:403,contentType:'application/json',body:'{"error":"Denied"}'}):void r.continue();
 page.on('request',deny);const before=downloads.length;await open();await page.waitForSelector('.document-preview-body [role="alert"]');assert.match(await page.$eval('.document-preview-body',el=>el.textContent),/do not have access/);assert.equal(downloads.length,before);await page.click('[aria-label="Close preview"]');await closed();page.off('request',deny);await page.setRequestInterception(false);
 await act('preference.language',{language:'hi'});await go(pdfId);await open();await rendered();assert.match(await page.$eval('.document-preview-header',el=>el.textContent),/पूर्वावलोकन/);await page.screenshot({path:`${output}/apk-hindi-pdf.png`});
 await page.keyboard.press('Escape');await closed();assert.deepEqual(errors,[]);
 console.log('PASS: desktop/mobile/older APK PDF/image previews; native APK handoff without fetch/download/history changes; live-bundle compatibility; unavailable bridge fallback; page/zoom; Back/Escape; explicit downloads; denied access; Hindi.');
}catch(error){await page.screenshot({path:`${output}/failure.png`});throw error;}finally{
 if(originalLanguage)await act('preference.language',{language:originalLanguage});
 if(projectId){const p=(await snapshot()).projects.find(p=>p.id===projectId);if(p)await act('project.delete',{id:p.id,version:p.version});}
 if(leadId){const l=(await snapshot()).leads.find(l=>l.id===leadId);if(l)await act('lead.delete',{id:l.id,version:l.version});}
 await browser.close();
}

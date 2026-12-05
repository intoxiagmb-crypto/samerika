import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import puppeteer from 'puppeteer-core';

// Explicit local integration check: creates demo customers in the local test server.
const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const credentials=JSON.parse(readFileSync(new URL('../.solaris/demo-credentials.json',import.meta.url),'utf8')).company;
const browser=await puppeteer.launch({executablePath:process.env.QUOTATION_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
mkdirSync(new URL('../outputs/payment-mode/',import.meta.url),{recursive:true});
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1}:{width:1365,height:900});
  if(mobile)await page.setUserAgent('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0.4');
  await page.goto(origin+'/login/company',{waitUntil:'networkidle0'});
  const login=await page.evaluate(async credentials=>{
   const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal:'company'})});return response.status;
  },credentials);assert.equal(login,200);
  const action=async(action,data)=>page.evaluate(async({action,data})=>{
   const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})});const body=await response.json();if(!response.ok)throw new Error(body.error);return body.id;
  },{action,data});
  const snapshot=()=>page.evaluate(async()=>{const response=await fetch('/api/business');return response.json();});
  const tag=String(Date.now());
  const leadId=await action('lead.create',{name:`Payment mode ${mobile?'APK':'web'} ${tag}`,mobile:'9'+tag.slice(-9),email:`mode-${tag}@example.test`,address:'Local test site',city:'Jaipur',state:'Rajasthan',pin:'302001',capacity:3,system:'On-grid',property:'Residential',finance:'Cash'});
  async function openDetail(id,type){
   await page.goto(`${origin}/portal?view=${type==='lead'?'leads':'projects'}&detail=${id}&type=${type}`,{waitUntil:'networkidle0'});
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>['Edit lead','Edit customer profile'].includes(button.textContent.trim())));
   if(mobile)assert.equal(await page.evaluate(()=>document.documentElement.dataset.samerikaApp),'android');
  }
  async function edit(finance,converted){
   await page.evaluate(converted=>{
    const buttons=Array.from(document.querySelectorAll('[role="dialog"] button'));
    const button=buttons.find(button=>button.textContent.trim()===(converted?'Edit customer profile':'Edit lead'));button.click();
   },converted);
   await page.waitForSelector('.form-modal select[name="finance"]');
   const select=await page.$('.form-modal select[name="finance"]');
   await select.evaluate(element=>element.scrollIntoView({block:'center',behavior:'instant'}));
   assert.ok(await select.evaluate(element=>{const box=element.getBoundingClientRect();return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===element;}),'Payment mode must be reachable above the sticky footer');
   const box=await select.boundingBox();assert.ok(box.width>0&&box.x>=0&&box.x+box.width<=(mobile?390:1365));
   await page.select('.form-modal select[name="finance"]',finance);
   await page.screenshot({path:`outputs/payment-mode/${mobile?'android':'website'}-${converted?'customer':'lead'}-${finance.toLowerCase()}.png`,fullPage:false});
   assert.deepEqual(await page.$$eval('.form-modal :invalid',fields=>fields.map(field=>field.name)),[],'Existing customer values must allow saving just the payment mode');
   const request=page.waitForResponse(response=>response.url().endsWith('/api/business')&&response.request().method()==='POST');
   await page.click('.form-modal button[type="submit"]');
   const response=await request;assert.equal(response.status(),200,await response.text());
   await page.waitForSelector('.form-modal',{hidden:true});
   const saved=await snapshot();assert.equal(saved.leads.find(row=>row.id===leadId).data.finance,finance);
   if(converted){const project=saved.projects.find(row=>row.lead_id===leadId);assert.equal(project.data.finance,finance);assert.equal(project.data.requiredApprovals.includes('Bank approval'),finance==='Finance');}
   await page.reload({waitUntil:'networkidle0'});
   await page.waitForFunction(finance=>Array.from(document.querySelectorAll('dt')).some(dt=>dt.textContent==='Payment mode'&&dt.nextElementSibling?.textContent===finance),{},finance);
  }
  await openDetail(leadId,'lead');await edit('Finance',false);
  const projectId=await action('project.create',{leadId});
  await openDetail(projectId,'project');await edit('Cash',true);await edit('Finance',true);
  // The full customer profile is another entry point to the same saved field.
  await openDetail(leadId,'lead');await edit('Cash',true);
  assert.deepEqual(errors,[]);
  console.log(`${mobile?'Android app layout (390px)':'Website (1365px)'}: lead and converted customer edits, both mode directions, project sync and reload passed.`);
  const saved=await snapshot();await action('project.delete',{id:projectId,version:saved.projects.find(row=>row.id===projectId).version});
  const returned=await snapshot();await action('lead.delete',{id:leadId,version:returned.leads.find(row=>row.id===leadId).version});
  await page.close();
 }
}finally{await browser.close();}

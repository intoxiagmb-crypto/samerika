import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import puppeteer from 'puppeteer-core';

// Local-only end-to-end verification; demo fixtures are archived after each run.
const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const credentials=JSON.parse(readFileSync(new URL('../.solaris/demo-credentials.json',import.meta.url),'utf8')).company;
const browser=await puppeteer.launch({executablePath:process.env.QUOTATION_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
mkdirSync(new URL('../outputs/installation/',import.meta.url),{recursive:true});
try{
 for(const mobile of [false,true])for(const system of ['On-grid','Off-grid']){
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1365,height:900});
  if(mobile)await page.setUserAgent('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0.4');
  await page.goto(origin+'/login/company',{waitUntil:'networkidle0'});
  assert.equal(await page.evaluate(async credentials=>(await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal:'company'})})).status,credentials),200);
  const action=async(action,data)=>page.evaluate(async({action,data})=>{const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})});const body=await response.json();if(!response.ok)throw new Error(body.error);return body.id;},{action,data});
  const snapshot=()=>page.evaluate(async()=>(await fetch('/api/business')).json());
  const tag=String(Date.now());let leadId,projectId;
  try{
   leadId=await action('lead.create',{name:`Installation test ${system} ${tag}`,mobile:'8'+tag.slice(-9),email:`installation-${tag}@example.test`,address:'Local installation test',city:'Patna',state:'Bihar',pin:'800001',capacity:3,system,property:'Residential',finance:'Finance'});
   projectId=await action('project.create',{leadId});
   const open=async()=>{await page.goto(`${origin}/portal?view=projects&detail=${projectId}&type=project`,{waitUntil:'networkidle0'});await page.waitForSelector('.project-material-checklist');};
   await open();
   if(mobile)assert.equal(await page.evaluate(()=>document.documentElement.dataset.samerikaApp),'android');
   async function checkSections(selectedSystem){
    const headings=await page.$$eval('.project-step-heading>strong',elements=>elements.map(element=>element.textContent));
    for(const label of ['Documentation','Customer Registration','Net Metering','DCR Registration','Subsidy'])assert.equal(headings.includes(label),selectedSystem!=='Off-grid',`${selectedSystem}: ${label}`);
    assert.ok(headings.includes('Bank approval'));assert.equal(await page.$$eval('.project-step.is-skipped',elements=>elements.length),0);
   }
   await checkSections(system);
   assert.equal(await page.$$eval('.project-material-checklist input:checked',elements=>elements.length),0);
   async function mutate(actionName,trigger){
    // Stay within the real mutation rate limit while exercising many consecutive edits.
    await new Promise(resolve=>setTimeout(resolve,1100));
    const response=page.waitForResponse(response=>{if(!response.url().endsWith('/api/business')||response.request().method()!=='POST')return false;return JSON.parse(response.request().postData()||'{}').action===actionName;});
    await trigger();const saved=await response;assert.equal(saved.status(),200,await saved.text());
    await page.waitForFunction(()=>document.querySelector('.project-timeline')?.getAttribute('aria-busy')==='false');
   }
   for(const [label,checked] of [['Solar Panel',true],['Pipe',true],['Solar Panel',false]]){
    const selector=`.project-material-checklist input[aria-label="${label}"]`;
    await page.$eval(selector,element=>element.scrollIntoView({block:'center',behavior:'instant'}));
    await mutate('project.materials',()=>page.click(selector));
    assert.equal(await page.$eval(selector,element=>element.checked),checked);
   }
   await mutate('project.materials',()=>page.select('select[aria-label="Material Dispatch status"]','Completed'));
   const values={financeAmount:'100000',firstAmount:'25000',firstDate:'2026-01-01',secondAmount:'5000',secondDate:'2026-01-02'};
   for(const [name,value] of Object.entries(values)){
    const selector=`.project-payment-form input[name="${name}"]`;
    if(name.endsWith('Date'))await page.$eval(selector,(element,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,value);element.dispatchEvent(new Event('input',{bubbles:true}));element.dispatchEvent(new Event('change',{bubbles:true}));},value);
    else{await page.click(selector,{clickCount:3});await page.keyboard.press('Backspace');await page.type(selector,value);}
   }
   assert.match(await page.$eval('output[aria-label="Payment balance"]',element=>element.textContent),/70,000/);
   await mutate('project.finance',()=>page.click('.project-payment-form button[type="submit"]'));
   await mutate('project.approval',()=>page.select('select[aria-label="Bank approval status"]','Cash'));
   await page.waitForSelector('input[aria-label="Cash amount (₹)"]');
   await mutate('project.approval',()=>page.select('select[aria-label="Bank approval status"]','Processing'));
   // Reproduce the reported Cash -> Completed error with an empty reference.
   for(const status of ['Cash','Completed','Pending','Processing'])await mutate('project.approval',()=>page.select('select[aria-label="Bank approval status"]',status));
   await open();
   assert.equal(await page.$eval('input[aria-label="Pipe"]',element=>element.checked),true);
   assert.equal(await page.$eval('input[aria-label="Solar Panel"]',element=>element.checked),false);
   assert.equal(await page.$eval('input[name="firstDate"]',element=>element.value),'2026-01-01');
   assert.equal(await page.$eval('input[name="secondAmount"]',element=>element.value),'5000');
   const saved=(await snapshot()).projects.find(project=>project.id===projectId);
   assert.equal(saved.data.paymentSchedule.balance,7000000);assert.deepEqual(saved.data.materialDispatch.items,{solar_panel:false,pipe:true});
   for(const [part,selector] of [['payments','.project-payment-form'],['materials','.project-material-checklist']]){
    await page.$eval(selector,element=>element.scrollIntoView({block:'center',behavior:'instant'}));
    const overflowing=await page.$$eval(`${selector} input`,elements=>elements.some(element=>{const box=element.getBoundingClientRect();return box.x<0||box.right>innerWidth;}));assert.equal(overflowing,false);
    await page.screenshot({path:`outputs/installation/${mobile?'android':'website'}-${system.toLowerCase()}-${part}.png`});
   }
   for(const selectedSystem of ['Off-grid','Hybrid','On-grid']){
    await page.evaluate(()=>Array.from(document.querySelectorAll('[role="dialog"] button')).find(button=>button.textContent.trim()==='Edit customer profile').click());
    await page.waitForSelector('.form-modal select[name="system"]');
    await page.select('.form-modal select[name="system"]',selectedSystem);
    await mutate('lead.profile',()=>page.click('.form-modal button[type="submit"]'));
    await page.waitForSelector('.form-modal',{hidden:true});
    await checkSections(selectedSystem);
    const current=await snapshot();assert.equal(current.leads.find(lead=>lead.id===leadId).data.system,selectedSystem);assert.equal(current.projects.find(project=>project.id===projectId).data.system,selectedSystem);
    await open();await checkSections(selectedSystem);
   }
   // Complete a fresh project without approval prerequisites, then correct old rows.
   await mutate('project.update',()=>page.evaluate(()=>Array.from(document.querySelectorAll('.project-timeline button')).find(button=>button.textContent==='Complete project').click()));
   await open();
   for(const [actionName,label,status] of [
    ['project.tracking','Order Confirmation','Completed'],['project.tracking','Site Survey','Processing'],
    ['project.update','Customer handover','Completed'],['project.update','Site preparation','Completed'],['project.update','Site preparation','Pending'],
    ['project.update','Subsidy','Processing'],
    ['project.documentation','Documentation','Completed'],['project.documentation','Documentation','Pending'],['project.documentation','Documentation','Processing'],
    ['project.approval','Bank approval','Cash'],['project.approval','Bank approval','Completed'],
    ['project.materials','Material Dispatch','Pending'],['project.materials','Material Dispatch','Completed'],
   ])await mutate(actionName,()=>page.select(`select[aria-label="${label} status"]`,status));
   await open();
   const corrected=(await snapshot()).projects.find(project=>project.id===projectId);
   assert.equal(corrected.status,'Completed');assert.equal(corrected.data.documentation.status,'Processing');
   assert.equal(corrected.data.phases[0].status,'Pending');assert.equal(corrected.data.handover,true);
   assert.equal(await page.$eval('select[aria-label="Bank approval status"]',element=>element.value),'Completed');
   assert.equal(await page.$eval('select[aria-label="Site Survey status"]',element=>element.value),'Processing');
   assert.equal(await page.$$eval('.project-timeline select:disabled',elements=>elements.length),0);
   await page.goto(`${origin}/portal?view=tracking&project=${projectId}`,{waitUntil:'networkidle0'});await page.waitForSelector('.tracking-shared-timeline .project-material-checklist');
   assert.equal(await page.$$eval('.tracking-shared-timeline input,.tracking-shared-timeline select',elements=>elements.length),0);
   assert.ok(await page.$('.project-material-mark[aria-label="Pipe: selected"]'));
   assert.match(await page.$eval('.project-payment-summary',element=>element.textContent),/70,000/);
   assert.deepEqual(errors,[]);
   console.log(`${mobile?'Android layout 390px':'Website 1365px'} ${system}: material tick/untick, receipts, balance, Cash/Finance, profile system switching, admin corrections on completed projects without references, reload and read-only tracking passed.`);
  }finally{
   if(projectId){const saved=await snapshot();await action('project.delete',{id:projectId,version:saved.projects.find(project=>project.id===projectId).version});}
   if(leadId){const saved=await snapshot();await action('lead.delete',{id:leadId,version:saved.leads.find(lead=>lead.id===leadId).version});}
   await page.close();
  }
 }
}finally{await browser.close();}

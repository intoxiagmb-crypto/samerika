import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const credentials=JSON.parse(readFileSync(new URL('../.solaris/demo-credentials.json',import.meta.url)));
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const contexts=[];const runtimeErrors=[];mkdirSync('outputs/crm',{recursive:true});
const login=async(portal,mobile=false)=>{const context=await browser.createBrowserContext();contexts.push(context);const page=await context.newPage();page.on('pageerror',error=>runtimeErrors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&/unique.*key|Hydration|hydration/i.test(message.text()))runtimeErrors.push(message.text());});await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1365,height:900});if(mobile)await page.setUserAgent('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0.4');await page.goto(`${origin}/login/${portal}`);const result=await page.evaluate(async({portal,credentials})=>{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal})});return r.status;},{portal,credentials:credentials[portal]});assert.equal(result,200);return page;};
const snapshot=page=>page.evaluate(async()=>(await fetch('/api/business')).json());
const act=(page,action,data)=>page.evaluate(async({action,data})=>{const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})});return {status:response.status,body:await response.json()};},{action,data});
const language=async(page,lang)=>{await page.waitForSelector('.crm-language');const current=await page.$eval('[data-crm-language]',element=>element.dataset.crmLanguage);if(current===lang)return;const response=page.waitForResponse(r=>r.url().endsWith('/api/business')&&r.request().method()==='POST'&&JSON.parse(r.request().postData()||'{}').action==='preference.language');await page.click(`.crm-language button[lang="${lang}"]`);assert.equal((await response).status(),200);await page.waitForFunction(lang=>document.querySelector('[data-crm-language]')?.dataset.crmLanguage===lang,{},lang);};
const go=async(page,view)=>{await page.goto(`${origin}/portal?view=${view}`,{waitUntil:'networkidle0'});await page.waitForSelector('.workspace');};
let admin,taskId;
try{
 admin=await login('company');const staff=await login('staff',true),agent=await login('agent',true);
 const staffData=await snapshot(staff),agentData=await snapshot(agent);
 await go(admin,'tasks');await language(admin,'hi');assert.match(await admin.$eval('h1',element=>element.textContent),/कार्य और रिमाइंडर/);
 await admin.evaluate(()=>Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='कार्य सौंपें').click());await admin.waitForSelector('.task-modal');
 const title=`Pending customer call ${Date.now()}`;
 await admin.type('.task-modal input[name="title"]',title);await admin.type('.task-modal textarea[name="description"]','Call customer and arrange survey. ग्राहक से संपर्क करें।');await admin.select('.task-modal select[name="assigneeId"]',staffData.user.id);await admin.select('.task-modal select[name="priority"]','High');
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
 await admin.$eval('.task-modal input[name="dueDate"]',(input,today)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,today);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));},today);
 const created=admin.waitForResponse(r=>r.url().endsWith('/api/business')&&r.request().method()==='POST'&&JSON.parse(r.request().postData()||'{}').action==='task.create');await admin.click('.task-modal button[type="submit"]');const response=await created;assert.equal(response.status(),200,await response.text());taskId=(await response.json()).id;await admin.waitForSelector('.task-modal',{hidden:true});
 await go(staff,'tasks');await language(staff,'hi');assert.ok(await staff.$(`[data-task-id="${taskId}"]`));assert.equal(await staff.$$eval('.task-controls button',els=>els.filter(el=>/Assign task|कार्य सौंपें/.test(el.textContent)).length),0);
 assert.ok((await snapshot(staff)).notifications.some(n=>n.entity_id===taskId&&n.message.startsWith('Task assigned:')));
 await go(agent,'tasks');await language(agent,'hi');assert.equal(await agent.$(`[data-task-id="${taskId}"]`),null);
 const updated=staff.waitForResponse(r=>r.url().endsWith('/api/business')&&r.request().method()==='POST'&&JSON.parse(r.request().postData()||'{}').action==='task.update');await staff.select(`[data-task-id="${taskId}"] select`,'In Progress');assert.equal((await updated).status(),200);await staff.waitForFunction(id=>document.querySelector(`[data-task-id="${id}"] select`)?.value==='In Progress',{},taskId);
 const saved=(await snapshot(admin)).records.find(row=>row.id===taskId);assert.equal(saved.status,'In Progress');assert.equal(saved.data.history.at(-1).by,staffData.user.id);
 assert.equal((await act(admin,'task.update',{id:taskId,version:saved.version,assigneeId:agentData.user.id})).status,200);
 await go(staff,'tasks');assert.equal(await staff.$(`[data-task-id="${taskId}"]`),null);
 await go(agent,'tasks');assert.ok(await agent.$(`[data-task-id="${taskId}"]`));await agent.screenshot({path:'outputs/crm/agent-hindi-tasks.png',fullPage:true});
 assert.equal(await agent.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 for(const [page,name] of [[admin,'admin'],[staff,'staff'],[agent,'agent']]){
  await go(page,'dashboard');assert.equal(await page.$eval('[data-crm-language]',element=>element.dataset.crmLanguage),'hi');assert.match(await page.$eval('h1',element=>element.textContent),/आपका डैशबोर्ड/);await page.screenshot({path:`outputs/crm/${name}-hindi-dashboard.png`,fullPage:true});await language(page,'en');assert.match(await page.$eval('h1',element=>element.textContent),/Your dashboard/);await language(page,'hi');
 }
 // Switching languages must not remount a partially filled native form.
 await go(admin,'leads');await language(admin,'en');await admin.evaluate(()=>Array.from(document.querySelectorAll('.heading-actions button')).find(button=>button.textContent.includes('New lead')).click());
 await admin.waitForSelector('.form-modal input[name="name"]');await admin.type('.form-modal input[name="name"]','Pending');
 const langSaved=admin.waitForResponse(r=>r.url().endsWith('/api/business')&&r.request().method()==='POST'&&JSON.parse(r.request().postData()||'{}').action==='preference.language');await admin.evaluate(()=>document.querySelector('.crm-language button[lang="hi"]').click());assert.equal((await langSaved).status(),200);
 assert.equal(await admin.$eval('.form-modal input[name="name"]',input=>input.value),'Pending');await admin.click('.form-modal .modal-close');
 // Collect untranslated visible copy for a final localization pass without user data.
 const copy={};for(const view of ['dashboard','tasks','leads','projects','tracking','partners','quotations','surveys','documents','approvals','installations','products','finance','payments','reports','support','settings']){await go(admin,view);copy[view]=await admin.evaluate(()=>{const texts=[];const walker=document.createTreeWalker(document.querySelector('.workspace'),NodeFilter.SHOW_TEXT);while(walker.nextNode()){const n=walker.currentNode;if(n.parentElement?.closest('[translate="no"],svg'))continue;if(n.parentElement?.getBoundingClientRect().width&&/[a-zA-Z]{3}/.test(n.textContent)&&!/[\u0900-\u097f]/.test(n.textContent))texts.push(n.textContent.trim());}return [...new Set(texts)].filter(Boolean);});}
 writeFileSync('/tmp/crm-browser-copy.json',JSON.stringify(copy,null,2));
 await admin.goto(origin,{waitUntil:'networkidle0'});assert.equal(await admin.$('.crm-language'),null);assert.equal(await admin.$('[data-crm-language]'),null);
 assert.deepEqual(runtimeErrors,[]);
 console.log('Passed: Hindi/English switching and persistence for admin, staff, agent; assignment, private feeds, notifications, staff status, reassignment, Android layout, unchanged public page.');
}finally{
 if(admin&&taskId){const saved=(await snapshot(admin)).records.find(row=>row.id===taskId);if(saved)await act(admin,'task.update',{id:taskId,version:saved.version,status:'Cancelled'});}
 for(const context of contexts)await context.close();await browser.close();
}

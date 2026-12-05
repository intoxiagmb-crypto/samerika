import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const credentials=JSON.parse(readFileSync(new URL('../.solaris/demo-credentials.json',import.meta.url)));
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const contexts=[],errors=[];mkdirSync('outputs/completion',{recursive:true});
const login=async(portal,mobile=false)=>{const context=await browser.createBrowserContext();contexts.push(context);const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1440,height:1000});if(mobile)await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0');await page.goto(`${origin}/login/${portal}`);assert.equal(await page.evaluate(async({portal,credentials})=>(await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal})})).status,{portal,credentials:credentials[portal]}),200);await page.goto(`${origin}/portal?view=dashboard`,{waitUntil:'networkidle0'});await page.waitForSelector('.workspace');return page;};
const act=(page,action,data)=>page.evaluate(async({action,data})=>{const r=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})});return {status:r.status,...await r.json()};},{action,data});
const snapshot=page=>page.evaluate(async()=>(await fetch('/api/business')).json());
const go=async(page,view)=>{await page.goto(`${origin}/portal?view=${view}`,{waitUntil:'networkidle0'});await page.waitForSelector('.workspace');};
let admin,projectId,taskId;
try{
 admin=await login('company');const agent=await login('agent',true),staff=await login('staff',true);
 await act(admin,'preference.language',{language:'en'});await act(agent,'preference.language',{language:'hi'});await act(staff,'preference.language',{language:'hi'});
 const name=`Completion customer ${Date.now()}`;const staffUser=(await snapshot(staff)).user;
 const lead=await act(agent,'lead.create',{name,mobile:'9'+Date.now().toString().slice(-9),email:`completion-${Date.now()}@example.test`,address:'Test installation address',city:'Patna',state:'Bihar',pin:'800001',capacity:5,system:'Hybrid',property:'Residential',finance:'Finance',remarks:'Local browser test'});assert.equal(lead.status,200,JSON.stringify(lead));
 assert.equal((await act(admin,'lead.update',{id:lead.id,status:'Assigned',assignedTo:staffUser.id})).status,200);
 const created=await act(admin,'project.create',{leadId:lead.id});assert.equal(created.status,200);projectId=created.id;
 let project=(await snapshot(admin)).projects.find(p=>p.id===projectId);
 assert.equal((await act(admin,'project.approval',{id:projectId,version:project.version,name:'Bank approval',status:'Approved'})).status,200);
 // Complete through the actual timeline control, then check automatic navigation and persistent membership.
 await go(admin,'projects');
 await admin.evaluate(id=>Array.from(document.querySelectorAll('button')).find(button=>button.getAttribute('aria-label')===`Open ${id}`).click(),projectId);
 await admin.waitForSelector('.project-timeline');await admin.evaluate(()=>Array.from(document.querySelectorAll('.project-timeline button')).find(button=>button.textContent==='Complete project').click());
 await admin.waitForFunction(()=>new URLSearchParams(location.search).get('view')==='completion');
 await admin.waitForSelector(`.completion-card[data-project-id="${projectId}"]`);assert.match(await admin.$eval('.completion-board',el=>el.textContent),new RegExp(name));
 await admin.reload({waitUntil:'networkidle0'});await admin.waitForSelector(`.completion-card[data-project-id="${projectId}"]`);
 await admin.screenshot({path:'outputs/completion/desktop-completion.png',fullPage:true});
 await admin.click(`.completion-card[data-project-id="${projectId}"] .completion-delete`);await admin.waitForSelector('.action-confirmation');assert.match(await admin.$eval('.action-confirmation',el=>el.textContent),/delete this project/);await admin.click('.action-confirm-no');
 await go(admin,'projects');assert.equal(await admin.$(`button[aria-label="Open ${projectId}"]`),null);
 await go(agent,'completion');await agent.waitForSelector(`.completion-card[data-project-id="${projectId}"]`);assert.equal(await agent.$('.completion-delete'),null);assert.match(await agent.$eval('h1',el=>el.textContent),/पूर्ण हुए प्रोजेक्ट/);assert.equal(await agent.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await agent.screenshot({path:'outputs/completion/android-hindi-completion.png',fullPage:true});
 // Notifications identify the customer, translate the event, and open that same project.
 await go(staff,'completion');await staff.click('.notification-button');await staff.waitForSelector('.crm-notification-item');
 const matched=await staff.$$eval('.crm-notification-item',(els,name)=>els.filter(el=>el.textContent.includes(name)).map(el=>el.textContent),name);assert.ok(matched.some(text=>text.includes('बैंक अनुमोदन')&&text.includes('मंज़ूर')));
 await staff.screenshot({path:'outputs/completion/android-hindi-notifications.png'});
 await staff.evaluate(name=>Array.from(document.querySelectorAll('button.crm-notification-item')).find(el=>el.textContent.includes(name)&&el.textContent.includes('बैंक अनुमोदन')).click(),name);
 await staff.waitForSelector('.detail-drawer');assert.equal(new URL(staff.url()).searchParams.get('detail'),projectId);
 // Assign a linked task through the form. Its recipient gets the same customer name.
 await go(admin,'tasks');await admin.click('.task-controls>.button');await admin.waitForSelector('.task-modal');await admin.type('[name="title"]','Customer completion follow-up');await admin.select('[name="projectId"]',projectId);await admin.select('[name="assigneeId"]',staffUser.id);await admin.$eval('[name="dueDate"]',el=>{el.value='2099-01-01';el.dispatchEvent(new Event('input',{bubbles:true}));});
 const saved=admin.waitForResponse(r=>r.url().endsWith('/api/business')&&r.request().method()==='POST'&&JSON.parse(r.request().postData()||'{}').action==='task.create');await admin.click('.task-modal button[type="submit"]');const response=await saved;assert.equal(response.status(),200);taskId=(await response.json()).id;
 assert.ok((await snapshot(staff)).notifications.some(n=>n.entity_id===taskId&&n.message===`Customer: ${name}\nTask assigned: Customer completion follow-up`));
 assert.deepEqual(errors,[]);console.log('Passed: complete project → Completion; reload and active list separation; partner Android Hindi; named translated approval notifications and correct project navigation; linked task notifications.');
}finally{
 if(admin&&taskId){const t=(await snapshot(admin)).records.find(r=>r.id===taskId);if(t)await act(admin,'task.update',{id:t.id,version:t.version,status:'Cancelled'});}
 if(admin&&projectId){const p=(await snapshot(admin)).projects.find(p=>p.id===projectId);if(p)await act(admin,'project.delete',{id:p.id,version:p.version});}
 for(const context of contexts)await context.close();await browser.close();
}

import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createClient } from '@libsql/client';
import { adaptDatabase } from '../lib/database.mjs';
import { Business } from '../lib/business.mjs';

const origin = 'http://127.0.0.1:5175';
const client = createClient({url:'file:.solaris/local.db'}), service = new Business(adaptDatabase(client));
const credentials = JSON.parse(readFileSync('.solaris/demo-credentials.json','utf8'));
const browser = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const stamp=Date.now(), name=`Profile QA ${stamp}`, email=`profile-${stamp}@example.test`, mobile='9'+String(stamp).slice(-9);
const errors=[], leadIds=[], projectIds=[];let enquiryId, agentId, kycId;
mkdirSync('outputs/b2b',{recursive:true});
async function post(page,action,data){return page.evaluate(async({action,data})=>{const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})});return {status:response.status,body:await response.json()};},{action,data});}
async function snapshot(page){return page.evaluate(async()=>await (await fetch('/api/business')).json());}
async function checkBounds(page,selector){const check=await page.evaluate(selector=>{const s=document.querySelector(selector);return {overflow:document.documentElement.scrollWidth>innerWidth+1,clipped:[...s.querySelectorAll('h1,h2,h3,p,.people-profile-card,.partner-application-eyebrow')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.tagName)};},selector);assert.equal(check.overflow,false);assert.deepEqual(check.clipped,[]);}
try {
 const page=await browser.newPage();page.on('pageerror',error=>errors.push(error.message));
 for(const [width,label] of [[1440,'desktop'],[1024,'tablet-wide'],[768,'tablet'],[390,'mobile'],[320,'small']]){
  await page.setViewport({width,height:1000});await page.goto(origin+'/b2b-semrika/enquiry',{waitUntil:'networkidle0'});await page.evaluate(()=>document.fonts.ready);await checkBounds(page,'.partner-application');
  assert.equal(await page.$eval('form',form=>form.checkValidity()),false);
  await page.addStyleTag({content:'nextjs-portal{visibility:hidden!important}'});await (await page.$('.partner-application')).screenshot({path:`outputs/b2b/application-${label}.png`});
 }
 await page.setViewport({width:1440,height:1000});
 for(const [field,value] of Object.entries({name,mobile,email,company:'Local QA Solar Shop',city:'Lucknow',state:'Uttar Pradesh',occupation:'Shop owner',message:'Synthetic local test: interested after speaking with admin.'}))await page.type(`.b2b-form [name="${field}"]`,value);
 await page.select('[name="partnerType"]','Agent / Referral partner');await page.click('[name="contactConsent"]');
 await page.setRequestInterception(true);let failNext=true;
 page.on('request',request=>{if(request.url().endsWith('/api/partner-enquiries')&&failNext){failNext=false;void request.respond({status:503,contentType:'application/json',body:JSON.stringify({error:'Unavailable'})});}else void request.continue();});
 await page.click('.b2b-form button[type="submit"]');await page.waitForSelector('.b2b-error');assert.equal(await page.$eval('[name="name"]',e=>e.value),name);
 await page.click('.b2b-form button[type="submit"]');await page.waitForSelector('.b2b-success');
 enquiryId=(await service.one("SELECT id FROM records WHERE kind='partner-enquiry' AND json_extract(data,'$.email')=?",email)).id;
 const login=await page.evaluate(async credentials=>{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal:'company'})});return r.status;},credentials.company);assert.equal(login,200);
 await page.goto(origin+'/portal?view=b2b',{waitUntil:'networkidle0'});await page.waitForSelector('.partner-inbox');await page.type('.partner-inbox-tools input',name);await page.click('.partner-inbox-list .table-name');await page.waitForSelector('.detail-drawer');
 await page.click('.detail-actions button:first-child');await page.waitForSelector('.form-modal select[name="status"]');await page.select('.form-modal select[name="status"]','Contacted');await page.type('.form-modal textarea[name="note"]','Called applicant; agreed to proceed.');await page.click('.form-modal button[type="submit"]');await page.waitForFunction(()=>document.querySelector('.detail-drawer')?.textContent.includes('Called applicant; agreed to proceed.'));
 await page.click('.detail-actions button:nth-child(2)');await page.waitForSelector('.form-modal input[name="email"]');assert.equal(await page.$eval('.form-modal input[name="email"]',e=>e.value),email);
 await page.click('.account-password-field .credential-actions button:first-child');const password=await page.$eval('.account-password-field input',e=>e.value);assert.ok(password.length>=12);
 const saved=page.waitForResponse(response=>response.url().endsWith('/api/business')&&response.request().postData()?.includes('user.create'));await page.click('.form-modal button[type="submit"]');const response=await saved;assert.equal(response.status(),200);agentId=(await response.json()).id;
 await page.waitForSelector('.credential-receipt');await page.click('.credential-receipt .modal-close');await page.waitForSelector('.people-profile-detail');assert.match(page.url(),/view=profiles/);
 let state=await snapshot(page);assert.equal(state.peopleProfiles.find(profile=>profile.id===agentId).stats.total,0);assert.equal(state.users.find(user=>user.id===agentId).profile.mobile,mobile);assert.equal(state.records.find(record=>record.id===enquiryId).data.accountId,agentId);
 await page.click('.people-profile-source');await page.waitForSelector('.detail-actions');assert.equal(await page.$eval('.detail-actions button:nth-child(2)',e=>/View agent profile|एजेंट की प्रोफ़ाइल/.test(e.textContent)),true);
 await page.click('.detail-actions button:nth-child(2)');await page.waitForSelector('.people-profile-detail');
 assert.equal((await post(page,'user.update',{id:agentId,role:'PARTNER',status:'Active'})).status,400);
 const agent=await service.one('SELECT * FROM users WHERE id=?',agentId);
 kycId=await service.upload(agent,{projectId:'',documentType:'Partner KYC',name:'Synthetic QA verification.pdf',mime:'application/pdf',size:100,key:`qa-no-file-${stamp}`});
 assert.equal((await post(page,'record.update',{id:kycId,status:'Verified',note:'Synthetic local test verification'})).status,200);
 assert.equal((await post(page,'user.update',{id:agentId,role:'PARTNER',status:'Active'})).status,200);
 const context=await browser.createBrowserContext(), partnerPage=await context.newPage();await partnerPage.goto(origin+'/login/partner',{waitUntil:'networkidle0'});
 assert.equal(await partnerPage.evaluate(async input=>(await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).status,{email,password,portal:'agent'}),200);
 for(let index=0;index<4;index++){
  const result=await post(partnerPage,'lead.create',{name:`QA client ${index} ${stamp}`,mobile:'8'+String(stamp+index).slice(-9),email:'',address:'12 QA Lane',city:'Lucknow',state:'Uttar Pradesh',pin:'226001',capacity:3,system:'On-grid',property:'Residential',finance:'Cash',remarks:'Synthetic profile test'});assert.equal(result.status,200);leadIds.push(result.body.id);
 }
 const partnerState=await snapshot(partnerPage);assert.deepEqual(partnerState.peopleProfiles,[]);assert.deepEqual(partnerState.users,[]);assert.equal(partnerState.leads.length,4);assert.ok(partnerState.leads.every(lead=>lead.partner_id===agentId));
 const converted=await post(page,'project.create',{leadId:leadIds[0]});assert.equal(converted.status,200);projectIds.push(converted.body.id);
 state=await snapshot(page);const employee=state.users.find(user=>user.role==='SALES'&&user.status==='Active');assert.ok(employee);
 const pending=state.leads.find(lead=>lead.id===leadIds[1]);assert.equal((await post(page,'lead.update',{id:pending.id,version:pending.version,status:'Assigned',assignedTo:employee.id,note:'Assigned for test follow-up'})).status,200);
 const lost=state.leads.find(lead=>lead.id===leadIds[2]);assert.equal((await post(page,'lead.update',{id:lost.id,version:lost.version,status:'Lost',note:'Customer did not proceed'})).status,200);
 const archived=state.leads.find(lead=>lead.id===leadIds[3]);assert.equal((await post(page,'lead.delete',{id:archived.id,version:archived.version})).status,200);
 state=await snapshot(page);const profile=state.peopleProfiles.find(profile=>profile.id===agentId);assert.equal(profile.stats.total,4);assert.equal(profile.stats.converted,1);assert.equal(profile.stats.pending,1);assert.equal(profile.stats.notConverted,1);assert.equal(profile.stats.archived,1);assert.ok(state.peopleProfiles.find(profile=>profile.id===employee.id).clients.some(c=>c.id===pending.id));
 for(const [width,label] of [[1440,'desktop'],[768,'tablet'],[390,'mobile'],[320,'small']]){
  await page.setViewport({width,height:1000});await page.goto(origin+'/portal?view=profiles',{waitUntil:'networkidle0'});await page.waitForSelector('.people-profiles');await page.type('.people-profile-tools input',name);assert.equal(await page.$$eval('.people-profile-card',cards=>cards.length),1);await checkBounds(page,'.people-profiles');await page.screenshot({path:`outputs/b2b/profiles-${label}.png`,fullPage:true});
  await page.$eval('.people-profile-open',e=>e.scrollIntoView({block:'center',behavior:'instant'}));await page.click('.people-profile-open');await page.waitForSelector('.people-profile-detail');await checkBounds(page,'.people-profile-detail');assert.equal(await page.$$eval('.people-profile-clients>article',rows=>rows.length),4);await page.select('.people-profile-client-tools select','Not converted');assert.equal(await page.$$eval('.people-profile-clients>article',rows=>rows.length),1);await page.select('.people-profile-client-tools select','All clients');await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});await page.screenshot({path:`outputs/b2b/profile-detail-${label}.png`,fullPage:true});
 }
 await page.reload({waitUntil:'networkidle0'});await page.waitForSelector('.people-profile-detail');assert.equal(await page.$$eval('.people-profile-clients>article',rows=>rows.length),4);
 await page.click('.people-profile-client-actions button:first-child');await page.waitForFunction(()=>new URLSearchParams(location.search).get('type')==='lead');await page.goBack({waitUntil:'networkidle0'});await page.waitForSelector('.people-profile-detail');
 await page.goto(origin+'/portal?view=profiles',{waitUntil:'networkidle0'});await page.waitForSelector('.people-profile-groups');await page.click('.people-profile-groups button:nth-child(2)');assert.ok(await page.$('.people-profile-card'));await checkBounds(page,'.people-profiles');
 assert.deepEqual(errors,[]);console.log('PASS: responsive enquiry UI, retry recovery, public submission, admin call note, generated account and persistent link, KYC gate, partner referral attribution, conversion/lost/archive counts, employee assignment, profile filters/reload/navigation and access isolation.');
} finally {
 const ids=[enquiryId,agentId,kycId,...leadIds,...projectIds].filter(Boolean);
 if(ids.length){const marks=ids.map(()=>'?').join(',');await client.batch([
  {sql:`DELETE FROM notifications WHERE entity_id IN (${marks}) OR user_id=?`,args:[...ids,agentId||'']},
  {sql:`DELETE FROM audit WHERE entity_id IN (${marks}) OR actor_id=?`,args:[...ids,agentId||'']},
  {sql:`DELETE FROM records WHERE id IN (${marks}) OR owner_id=? OR project_id IN (${marks})`,args:[...ids,agentId||'',...ids]},
  {sql:`DELETE FROM projects WHERE id IN (${marks})`,args:ids},
  {sql:'DELETE FROM leads WHERE owner_id=?',args:[agentId||'']},
  {sql:'DELETE FROM local_sessions WHERE user_id=?',args:[agentId||'']},
  {sql:'DELETE FROM local_credentials WHERE user_id=?',args:[agentId||'']},
  {sql:'DELETE FROM request_limits WHERE key=?',args:[agentId||'']},
  {sql:'DELETE FROM users WHERE id=?',args:[agentId||'']},
 ],'write');}
 client.close();await browser.close();
}

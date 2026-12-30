import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createClient } from '@libsql/client';
const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
mkdirSync('outputs/b2b',{recursive:true});
const client=createClient({url:'file:.solaris/local.db'});
const creds=JSON.parse(readFileSync('.solaris/demo-credentials.json','utf8'));
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const errors=[];let recordId;
const mobile='9'+String(Date.now()).slice(-9),name='B2B Browser Test '+Date.now();
try{
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:1440,height:1000});
 await page.goto(origin+'/b2b-semrika',{waitUntil:'networkidle0'});
 assert.match(await page.title(),/B2B Semrika/);
 await page.screenshot({path:'outputs/b2b/desktop.png',fullPage:true});
 for(const width of [360,390,768,1440,1680,1920]){
  await page.setViewport({width,height:900});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`Page overflow at ${width}`);
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.sh-header>a,.sh-header>button,.sh-navigation')].some(e=>{const b=e.getBoundingClientRect();return b.width>0&&(b.right>innerWidth+1||b.left<0);})),false,`Header overflow at ${width}`);
 }
 await page.setViewport({width:390,height:844});await page.screenshot({path:'outputs/b2b/mobile.png',fullPage:true});
 await page.click('.sh-menu');await page.waitForSelector('.sh-navigation.is-open');assert.ok(await page.$('.sh-header .sh-b2b-button[href="/b2b-semrika"]'));
 await page.click('.sh-menu');await page.click('.b2b-hero .b2b-button');await page.waitForSelector('.b2b-form input[name="name"]');
 for(const [field,value] of Object.entries({name,mobile,email:'b2b-browser@example.test',company:'Test Partner Shop',city:'Lucknow',state:'Uttar Pradesh',occupation:'Shop owner',message:'Synthetic local browser verification'}))await page.type(`[name="${field}"]`,value);
 await page.select('[name="partnerType"]','Agent / Referral partner');await page.click('[name="contactConsent"]');
 await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo({top:0,behavior:'instant'});});
 await page.screenshot({path:'outputs/b2b/enquiry-mobile.png',fullPage:true});
 // Retain the form on server failure before the real submit.
 await page.setRequestInterception(true);let failNext=true;
 page.on('request',request=>{if(request.url().endsWith('/api/partner-enquiries')&&failNext){failNext=false;request.respond({status:503,contentType:'application/json',body:JSON.stringify({error:'Unavailable'})});}else request.continue();});
 await page.click('.b2b-form button[type="submit"]');await page.waitForSelector('.b2b-error');assert.equal(await page.$eval('[name="name"]',e=>e.value),name);
 const submitted=page.waitForResponse(r=>r.url().endsWith('/api/partner-enquiries'));await page.click('.b2b-form button[type="submit"]');assert.equal((await submitted).status(),200);
 await page.waitForSelector('.b2b-success');await page.screenshot({path:'outputs/b2b/success-mobile.png',fullPage:true});
 const stored=await client.execute({sql:"SELECT id FROM records WHERE kind='partner-enquiry' AND json_extract(data,'$.mobile')=?",args:[mobile]});recordId=stored.rows[0]?.id;assert.ok(recordId);
 const guard=await page.evaluate(async()=>{const r=await fetch('/api/partner-enquiries',{method:'POST',headers:{'Content-Type':'text/plain'},body:'x'});return r.status;});assert.equal(guard,415);
 const login=await page.evaluate(async credentials=>{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal:'company'})});return r.status;},creds.company);assert.equal(login,200,'Local demo admin login');
 await page.goto(origin+'/portal?view=b2b',{waitUntil:'networkidle0'});await page.waitForSelector('.partner-inbox');
 await page.type('.partner-inbox-tools input',name);assert.equal(await page.$$eval('.partner-inbox-list article',els=>els.length),1);
 await page.screenshot({path:'outputs/b2b/admin-mobile.png',fullPage:true});
 await page.click('.partner-inbox-list .table-name');await page.waitForSelector('.detail-drawer');
 await page.evaluate(()=>[...document.querySelectorAll('.detail-actions button')].find(e=>/Update status|स्थिति बदलें/.test(e.textContent)).click());
 await page.waitForSelector('.form-modal select[name="status"]');await page.select('.form-modal select[name="status"]','Contacted');await page.type('.form-modal textarea[name="note"]','Called and explained onboarding.');
 const saved=page.waitForResponse(r=>r.url().endsWith('/api/business')&&r.request().method()==='POST'&&r.request().postData().includes('partner-enquiry.update'));await page.click('.form-modal button[type="submit"]');assert.equal((await saved).status(),200);
 await page.waitForFunction(()=>document.querySelector('.detail-drawer')?.textContent.includes('Called and explained onboarding.'));
 await page.setViewport({width:1440,height:1000});await page.screenshot({path:'outputs/b2b/admin-detail.png',fullPage:true});
 await page.reload({waitUntil:'networkidle0'});await page.waitForFunction(()=>document.querySelector('.detail-drawer')?.textContent.includes('Called and explained onboarding.'));
 await page.evaluate(()=>[...document.querySelectorAll('.detail-actions button')].find(e=>/Create partner account|पार्टनर अकाउंट बनाएँ/.test(e.textContent)).click());
 await page.waitForSelector('.form-modal input[name="email"]');assert.equal(await page.$eval('.form-modal input[name="email"]',e=>e.value),'b2b-browser@example.test');assert.equal(await page.$eval('.form-modal select[name="role"]',e=>e.value),'PARTNER');
 await page.goto(origin+'/portal?notifications=1',{waitUntil:'networkidle0'});await page.waitForSelector('.notifications-panel');
 await page.evaluate(name=>[...document.querySelectorAll('.notifications-panel button')].find(e=>e.textContent.includes(name)).click(),name);
 await page.waitForSelector('.partner-inbox');await page.waitForSelector('.detail-drawer');assert.match(page.url(),/view=b2b/);
 await page.goto(origin+'/portal?view=b2b',{waitUntil:'networkidle0'});await page.waitForSelector('.partner-inbox');await page.screenshot({path:'outputs/b2b/admin-desktop.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('PASS: 6 viewport widths, navigation, error recovery, real enquiry persistence, admin inbox, follow-up/reload, account prefill, notification deep link, MIME guard; no page errors.');
}finally{
 if(recordId)await client.batch([{sql:'DELETE FROM notifications WHERE entity_id=?',args:[recordId]},{sql:'DELETE FROM audit WHERE entity_id=?',args:[recordId]},{sql:'DELETE FROM records WHERE id=?',args:[recordId]}],'write');
 client.close();await browser.close();
}

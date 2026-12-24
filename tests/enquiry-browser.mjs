import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const timings=[],errors=[];let activePage;
mkdirSync('outputs/enquiry',{recursive:true});
try {
 for(const mode of ['desktop','mobile','apk']) {
  console.log(`Checking ${mode} enquiry…`);
  const page=await browser.newPage();activePage=page;
  page.on('pageerror',error=>errors.push(error.message));
  await page.setViewport(mode==='desktop'?{width:1440,height:950}:{width:390,height:844,isMobile:true,hasTouch:true});
  if(mode==='apk')await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0.6');
  await page.evaluateOnNewDocument(()=>{sessionStorage.setItem('samerika:enquiry-welcome-seen','1');});
  const source=mode==='apk'?'/login':'/contact';
  await page.goto(origin+source,{waitUntil:'domcontentloaded'});
  const selector='a[href="/enquiry"]';
  await page.waitForSelector(selector,{visible:true});
  await page.waitForNetworkIdle({concurrency:2,idleTime:500});
  let routeRequests=0,blockRoutes=true;
  await page.setRequestInterception(true);
  page.on('request',request=>{
   if(blockRoutes && (request.url().includes('_rsc=') || request.resourceType()==='document')) {routeRequests++;void request.abort();return;}
   if(request.url().endsWith('/api/enquiries')&&request.method()==='POST'){
    const data=JSON.parse(request.postData());assert.equal(data.name,'Browser enquiry');assert.equal(data.contactConsent,true);
    void request.respond({status:200,contentType:'application/json',body:'{"ok":true}'});return;
   }
   void request.continue();
  });
  const elapsed=await page.evaluate(async selector=>{
   const start=performance.now();document.querySelector(selector).click();
   await new Promise((resolve,reject)=>{const check=()=>{if(document.querySelector('.quote-enquiry-form input[name="name"]'))resolve();else if(performance.now()-start>1500)reject(new Error('Form did not open without network'));else requestAnimationFrame(check);};check();});
   return Math.round(performance.now()-start);
  },selector);
  assert.ok(elapsed<500,`${mode}: form took ${elapsed}ms`);
  assert.equal(routeRequests,0,'Opening the form must not wait on a route request');
  const openingRouteRequests=routeRequests;
  assert.equal(new URL(page.url()).pathname,'/enquiry');
  assert.equal(await page.$$eval('[role="dialog"]',els=>els.length),1);
  await page.type('input[name="name"]','Draft stays on page');
  await page.keyboard.press('Escape');await page.waitForSelector('.quote-enquiry-sheet',{hidden:true});
  assert.equal(new URL(page.url()).pathname,source);
  await page.evaluate(()=>history.forward());await page.waitForSelector('.quote-enquiry-form');
  await page.waitForFunction(()=>document.querySelector('.quote-enquiry-sheet')?.getAnimations().every(animation=>animation.playState==='finished'));
  await page.click('[aria-label="Close enquiry"]');await page.waitForSelector('.quote-enquiry-sheet',{hidden:true});
  await page.click(selector);await page.waitForSelector('.quote-enquiry-form');
  await page.waitForFunction(()=>document.querySelector('.quote-enquiry-sheet')?.getAnimations().every(animation=>animation.playState==='finished'));
  await page.screenshot({path:`outputs/enquiry/${mode}-form.png`});
  await page.type('input[name="name"]','Browser enquiry');await page.type('input[name="mobile"]','9876501234');
  await page.click('input[value="4000-8000"]+span');await page.type('input[name="city"]','Jaipur');
  await page.click('.quote-enquiry-submit');await page.waitForSelector('.quote-enquiry-success');
  await page.screenshot({path:`outputs/enquiry/${mode}.png`});
  await page.click('.quote-enquiry-submit');await page.waitForSelector('.quote-enquiry-sheet',{hidden:true});
  assert.equal(new URL(page.url()).pathname,source);
  timings.push({mode,clickToFormMs:elapsed,openingRouteRequests,blockedBackgroundRequests:routeRequests});
  blockRoutes=false;
  await page.goto(origin+'/enquiry?property=Commercial&monthlyBill=4500&interest=calculator',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.quote-enquiry-form');
  assert.equal(await page.$eval('input[name="property"]',input=>input.value),'Commercial');
  assert.equal(await page.$eval('input[name="monthlyBillRange"]:checked',input=>input.value),'4000-8000');
  assert.equal(await page.$('.sh-hero'),null,'Direct enquiry must not mount the marketing homepage');
  await page.keyboard.press('Escape');await page.waitForFunction(path=>location.pathname===path,{},mode==='apk'?'/login':'/');
  await page.close();
 }
 assert.deepEqual(errors,[]);
 writeFileSync('outputs/enquiry/performance.json',JSON.stringify(timings,null,2)+'\n');
 console.log(JSON.stringify(timings));
 console.log('PASS: form opens without route requests; Back/Forward/Close/Escape; mocked submission; direct links; planner defaults; desktop/mobile/APK.');
} catch(error) {if(activePage&&!activePage.isClosed()){await activePage.screenshot({path:'outputs/enquiry/failure.png'});console.log(await activePage.evaluate(()=>({url:location.href,sheet:document.querySelector('.quote-enquiry-sheet')?.getBoundingClientRect().toJSON(),bill:document.querySelector('input[value="4000-8000"]+span')?.getBoundingClientRect().toJSON()})));}throw error;} finally {await browser.close();}

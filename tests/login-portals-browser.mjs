// Run against the local development server using its local DB only.
// All test accounts and sessions are temporary; production credentials are never used.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@libsql/client';
import puppeteer from 'puppeteer-core';
import { hashPasswordAsync, tokenHash } from '../lib/local-auth.mjs';
import { mkdirSync } from 'node:fs';

const origin='http://127.0.0.1:5175';
const client=createClient({url:'file:.solaris/local.db'});
const password=`QA-${randomUUID()}!`;
const accounts=[['company','ADMIN'],['staff','SALES'],['agent','PARTNER'],['customer','CUSTOMER']].map(([portal,role])=>({portal,role,id:randomUUID(),email:`portal-qa-${randomUUID()}@example.test`}));
const pathFor=portal=>portal==='agent'?'partner':portal;
let browser;
const errors=[];
mkdirSync('outputs/login-portals',{recursive:true});
async function api(page,path,body,method=body?'POST':'GET'){
 return page.evaluate(async({path,body,method})=>{
  const response=await fetch(path,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:await response.json()};
 },{path,body,method});
}
async function submit(page,account,apk){
 const scope=apk?'.apk-eco-login':'.web-login-entry';
 await page.waitForSelector(`${scope} input[name="email"]`,{visible:true});
 // Exercise a harmless client control before submitting: SSR HTML can be visible
 // before hydration completes, especially during local route compilation.
 await page.click(`${scope} button[aria-label="Show password"]`);
 await page.waitForFunction(scope=>document.querySelector(`${scope} input[name="password"]`)?.type==='text',{},scope);
 await page.click(`${scope} button[aria-label="Hide password"]`);
 await page.$eval(`${scope} input[name="email"]`,e=>{e.value='';});
 await page.type(`${scope} input[name="email"]`,account.email);
 await page.type(`${scope} input[name="password"]`,password);
 const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.request().method()==='POST');
 await page.click(apk?'.eco-login-submit':'.login-submit');
 return await response;
}
try{
 for(const account of accounts){
  const {salt,hash}=await hashPasswordAsync(password);
  await client.batch([
   {sql:"INSERT INTO users(id,email,name,role,status,created_at) VALUES(?,?,?,?,'Active',?)",args:[account.id,account.email,'Portal QA '+account.role,account.role,new Date().toISOString()]},
   {sql:'INSERT INTO local_credentials(user_id,salt,password_hash) VALUES(?,?,?)',args:[account.id,salt,hash]},
  ],'write');
 }
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 for(const apk of [false,true]){
  const context=await browser.createBrowserContext();const page=await context.newPage();
  if(apk)await page.setUserAgent((await browser.userAgent())+' SamerikaAndroid/1.0.6');
  await page.setViewport({width:apk?390:1440,height:1000});
  page.on('pageerror',error=>errors.push(error.message));
  // Every account is submitted through every real login form, not just the API.
  for(const account of accounts)for(const portal of ['company','staff','agent','customer']){
   console.log(`Checking ${apk?'APK':'web'} ${account.role} -> ${portal}`);
   await page.goto(`${origin}/login/${pathFor(portal)}`,{waitUntil:'domcontentloaded'});
   const response=await submit(page,account,apk);
   assert.equal(JSON.parse(response.request().postData()).portal,portal);
   if(account.portal!==portal){
    assert.equal(response.status(),401);
    await page.waitForSelector(apk?'.eco-login-error':'.login-error');
    assert.ok(page.url().includes('/login/'));
    assert.equal((await api(page,'/api/auth/session')).status,401);
    assert.equal((await api(page,'/api/business')).status,401);
    assert.equal(response.headers()['set-cookie'],undefined);
    if(account.portal==='agent'&&portal==='company')await page.screenshot({path:`outputs/login-portals/${apk?'apk':'web'}-wrong-portal.png`});
   }else{
    assert.equal(response.status(),200);
    await page.waitForFunction(()=>location.pathname==='/portal');
    const snapshot=await api(page,'/api/business');
    assert.equal(snapshot.data.user.id,account.id);assert.equal(snapshot.data.user.role,account.role);
    if(account.role!=='ADMIN'){
     assert.deepEqual(snapshot.data.peopleProfiles,[]);
     const denied=await api(page,'/api/business',{action:'user.create',data:{name:'Forbidden',role:'ADMIN',email:'forbidden@example.test',password}});
     assert.equal(denied.status,403);
    }
    await api(page,'/api/auth/logout',{},'POST');
   }
  }
  if(apk){
   await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
   await page.waitForSelector('.apk-eco-login input[name="email"]',{visible:true});
   await page.click('.eco-login-portals button:nth-child(3)');
   const switched=await submit(page,accounts[2],true);
   assert.equal(JSON.parse(switched.request().postData()).portal,'agent');
   assert.equal(switched.status(),200);await page.waitForFunction(()=>location.pathname==='/portal');
   await api(page,'/api/auth/logout',{},'POST');
  }
  const admin=accounts[0];
  await page.goto(origin+'/login/company',{waitUntil:'domcontentloaded'});
  await submit(page,admin,apk);await page.waitForFunction(()=>location.pathname==='/portal');
  // An existing admin cookie must not be mistaken for a partner login.
  await page.goto(origin+'/login/partner',{waitUntil:'domcontentloaded'});
  await page.waitForSelector(apk?'.apk-eco-login input[name="email"]':'.web-login-entry input[name="email"]',{visible:true});
  assert.equal(new URL(page.url()).pathname,'/login/partner');
  for(const method of apk?['GET','POST']:['GET'])assert.equal((await api(page,'/api/auth/session?portal=agent',undefined,method)).status,401);
  assert.equal((await api(page,'/api/auth/session?portal=company')).status,200);
  for(const portal of [undefined,'auto','invalid']){
   const result=await api(page,'/api/auth/login',{email:admin.email,password,portal});assert.equal(result.status,400);
  }
  if(apk){
   // Changing the APK tab must change the session boundary and restore only its matching role.
   await page.click('.eco-login-portals button:first-child');
   await page.waitForFunction(()=>location.pathname==='/portal');
   await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>location.pathname==='/portal');
  }else{
   const rejected=await submit(page,admin,false);assert.equal(rejected.status(),401);
   await page.waitForSelector('.login-error');assert.ok(page.url().includes('/login/partner'));
  }
  await api(page,'/api/auth/logout',{},'POST');
  // Legacy partner link uses exactly the same role restriction.
  await page.goto(origin+'/login/agent',{waitUntil:'domcontentloaded'});
  assert.equal((await submit(page,accounts[2],apk)).status(),200);
  await page.waitForFunction(()=>location.pathname==='/portal');
  await context.close();
  console.log(`PASS: ${apk?'APK WebView':'website'} role/form matrix, wrong portal, correct workspace, admin-action denial, existing session and legacy partner link.`);
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();
 for(const account of accounts)await client.batch([
  {sql:'DELETE FROM local_sessions WHERE user_id=?',args:[account.id]},
  {sql:'DELETE FROM local_credentials WHERE user_id=?',args:[account.id]},
  {sql:'DELETE FROM request_limits WHERE key=?',args:['login:'+tokenHash(account.email)]},
  {sql:'DELETE FROM request_limits WHERE key=?',args:[account.id]},
  {sql:'DELETE FROM users WHERE id=?',args:[account.id]},
 ],'write');
 client.close();
}

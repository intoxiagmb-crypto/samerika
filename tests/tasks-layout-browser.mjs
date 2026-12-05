// Local-only regression checks for the Tasks page and its responsive assignment dialog.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
const origin=process.env.SOLARIS_TEST_ORIGIN||'http://127.0.0.1:5175';
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const credentials=JSON.parse(readFileSync(new URL('../.solaris/demo-credentials.json',import.meta.url))).company;
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
mkdirSync('outputs/crm',{recursive:true});
let originalLanguage;
try{
 await page.goto(`${origin}/login/company`);
 assert.equal(await page.evaluate(async credentials=>(await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...credentials,portal:'company'})})).status,credentials),200);
 const initial=await page.evaluate(async()=>(await fetch('/api/business')).json());originalLanguage=initial.user.profile?.language||'en';
 for(const [width,height,language] of [[1440,1000,'en'],[390,844,'hi'],[320,568,'en'],[768,1024,'hi'],[390,420,'hi']]){
  await page.setViewport({width,height,isMobile:width<800,hasTouch:width<800});
  if(width<800)await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 SamerikaAndroid/1.0');
  assert.equal(await page.evaluate(async language=>(await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'preference.language',data:{language}})})).status,language),200);
  await page.goto(`${origin}/portal?view=tasks`,{waitUntil:'networkidle0'});await page.waitForSelector('.task-controls');
  assert.equal(await page.$eval('[data-crm-language]',el=>el.dataset.crmLanguage),language);
  if(width<800)assert.equal(await page.$eval('html',el=>el.dataset.samerikaApp),'android');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`page overflow ${width}`);
  // Search empty state retains a clear recovery action.
  console.log('Checking layout',width,height,language);await page.type('.task-search input','layout-check-no-match');await page.waitForFunction(()=>/Reset filters|फ़िल्टर हटाएँ/.test(document.querySelector('.task-empty button')?.textContent||''));
  await page.$eval('.task-empty button',el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.click('.task-empty button');await page.waitForFunction(()=>document.querySelector('.task-search input')?.value==='');
  if(height>500)await page.screenshot({path:`outputs/crm/tasks-${width}-${language}.png`,fullPage:true});
  await page.click('.task-controls>.button');await page.waitForSelector('.task-modal');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('name')==='title');
  if(language==='hi')assert.match(await page.$eval('.task-modal textarea',el=>el.placeholder),/काम के चरण/);
  const geometry=await page.evaluate(()=>{
   const dialog=document.querySelector('.task-modal'),body=document.querySelector('.task-modal-body'),footer=document.querySelector('.task-modal-footer');
   const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right};};
   return {dialog:rect(dialog),footer:rect(footer),bg:getComputedStyle(dialog).backgroundColor,bodyScroll:body.scrollHeight>body.clientHeight,overflow:dialog.scrollWidth>dialog.clientWidth+1,viewport:{w:innerWidth,h:innerHeight}};
  });
  assert.equal(geometry.bg,'rgb(255, 255, 255)');assert.equal(geometry.overflow,false);
  assert.ok(geometry.dialog.x>=0&&geometry.dialog.y>=0&&geometry.dialog.right<=geometry.viewport.w+1&&geometry.dialog.bottom<=geometry.viewport.h+1,JSON.stringify(geometry));
  assert.ok(geometry.footer.bottom<=geometry.viewport.h&&geometry.footer.height>=70,JSON.stringify(geometry));
  if(height<600)assert.ok(geometry.bodyScroll,'short screens must scroll within the dialog');
  await page.screenshot({path:`outputs/crm/assign-${width}-${height}-${language}.png`});
  await page.type('.task-modal input[name="title"]','Customer follow-up');
  await page.$eval('.task-modal button[type="submit"]',el=>el.focus());await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.className),'task-close');
  await page.keyboard.down('Shift');await page.keyboard.press('Tab');await page.keyboard.up('Shift');
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('type')),'submit');
  await page.keyboard.press('Escape');await page.waitForSelector('.task-modal',{hidden:true});
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 }
 assert.deepEqual(errors,[]);console.log('Passed: desktop/tablet/Android app mode; English and Hindi; 320px width and short viewport; opaque dialog, scrolling, visible footer, keyboard focus, filter recovery, no overflow.');
}catch(error){await page.screenshot({path:'outputs/crm/task-layout-failure.png'});throw error;}finally{
 if(originalLanguage)await page.evaluate(async language=>fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'preference.language',data:{language}})}),originalLanguage);
 await browser.close();
}

import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {quotationMarkup,escapeHtml} from './quotation-template.mjs';

let assets;
function pdfAssets(){
 if(!assets)assets={
  css:readFileSync(join(process.cwd(),'app/quotation-print.css'),'utf8'),
  logo:'data:image/svg+xml;base64,'+readFileSync(join(process.cwd(),'public/brand/samerika-logo.svg')).toString('base64'),
  font:readFileSync(join(process.cwd(),'public/fonts/NotoSansDevanagari.ttf')).toString('base64')
 };
 return assets;
}
export async function quotationPdf(quote){
 const {css,logo,font}=pdfAssets();
 chromium.setGraphicsMode=false;
 const browser=await puppeteer.launch({
  args:chromium.args,
  executablePath:process.env.QUOTATION_CHROME_PATH||await chromium.executablePath(),
  headless:true,
  defaultViewport:{width:1200,height:1600},
  timeout:30000
 });
 try{
  const page=await browser.newPage();
  // Records cannot execute scripts or initiate network/file requests. All assets
  // are embedded; quotation/customer data stays within our server function.
  await page.setJavaScriptEnabled(false);
  await page.setRequestInterception(true);
  page.on('request',request=>request.url().startsWith('data:')?request.continue():request.abort());
  await page.emulateMediaType('print');
  await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quotation ${escapeHtml(quote.id)}</title><style>html,body{margin:0;padding:0;background:white}${css.replace('/fonts/NotoSansDevanagari.ttf',`data:font/ttf;base64,${font}`)}</style></head><body><article class="quotation-paper">${quotationMarkup(quote,{},logo)}</article></body></html>`,{waitUntil:'load',timeout:30000});
  return Buffer.from(await page.pdf({format:'A4',preferCSSPageSize:true,printBackground:true,waitForFonts:true,timeout:30000}));
 }finally{await browser.close();}
}

export async function sharedQuotationPdfResponse(db,token){
 const {getSharedQuotation}=await import('./quotation-sharing.mjs');
 const quote=await getSharedQuotation(db,token);
 if(!quote)return new Response('Quotation link unavailable or expired.',{status:404,headers:{'Cache-Control':'private, no-store'}});
 const pdf=await quotationPdf(quote);
 return new Response(new Uint8Array(pdf),{headers:{'Content-Type':'application/pdf','Content-Disposition':`inline; filename="quotation-${quote.id.replace(/[^a-zA-Z0-9-]/g,'')}.pdf"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}

// A private download never publishes the quote or creates a public share link.
export async function privateQuotationPdfResponse(db,user,id){
 const {Business}=await import('./business.mjs');
 const {assert}=await import('./policy.mjs');
 assert(user,'Sign in to continue.',401);
 assert(typeof id==='string'&&id.length>0&&id.length<=100,'Select a quotation.');
 const service=new Business(db);
 const quote=await service.one("SELECT * FROM records WHERE id=? AND kind='quote'",id);
 assert(quote,'Quotation not found.',404);
 await service.access(user,quote.project_id);
 // Match the workspace's visibility rules for customer and partner accounts.
 if(['CUSTOMER','PARTNER'].includes(user.role))assert(['Sent','Accepted','Rejected','Revision'].includes(quote.status),'Quotation not available.',403);
 const pdf=await quotationPdf(quote);
 return new Response(new Uint8Array(pdf),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="quotation-${quote.id.replace(/[^a-zA-Z0-9-]/g,'')}.pdf"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}

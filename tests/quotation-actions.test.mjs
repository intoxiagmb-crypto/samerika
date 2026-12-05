import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {whatsappNumber} from '../lib/quotation-policy.mjs';

const require=createRequire(import.meta.url);
const source=ts.transpileModule(readFileSync(new URL('../components/quotation-actions.tsx',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
}).outputText;

function setup({android=true,native=true,fileSharing=true,role='SALES',status='Sent',phone='',failure='',cancel=false}={}){
 const calls={requests:[],native:[],shares:[],downloads:[],navigation:[]};
 const state=[];let cursor=0;
 const loaded={exports:{}};
 const window={location:{assign:url=>calls.navigation.push(url)},print(){}};
 if(native)window.SamerikaNative={sharePdf:async options=>{calls.native.push(options);}};
 const context={module:loaded,exports:loaded.exports,
  require:name=>name==='react'?{useState:initial=>{const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],value=>{state[i]=value;}];}}:
   name==='@/components/crm-language'?{CrmContent:({children})=>children,CrmRaw:({children})=>children}:
   name==='@/hooks/use-android-app'?{useAndroidApp:()=>android}:
   name==='@/lib/quotation-policy.mjs'?{whatsappNumber}:require(name),
  window,location:{origin:'https://www.samerikapower.com'},File,URL,console,
  setTimeout:callback=>{callback();},
  document:{createElement:()=>({click(){calls.downloads.push({href:this.href,name:this.download});}})},
  navigator:{canShare:()=>fileSharing,share:async data=>{calls.shares.push(data);if(cancel)throw Object.assign(new Error('Cancelled'),{name:'AbortError'});}},
  fetch:async(url,options)=>{
   calls.requests.push({url,data:options?.body?JSON.parse(options.body):null});
   if(url==='/api/business')return {ok:!failure,json:async()=>failure?{error:failure}:{pdfPath:'/api/quotations/Q-123/pdf',fileName:'quotation-Q-123.pdf'}};
   return {ok:true,headers:new Headers({'Content-Type':'application/pdf'}),blob:async()=>new Blob(['%PDF-1.7\nexample'],{type:'application/pdf'})};
  },
 };
 runInNewContext(source,context);
 const render=()=>{cursor=0;return loaded.exports.default({quote:{id:'Q-123',status,data:{customerDetails:{name:'Test Customer',mobile:phone}}},role});};
 const walk=node=>Array.isArray(node)?node.flatMap(walk):node&&typeof node==='object'?[node,...walk(node.props?.children)]:[];
 const text=node=>Array.isArray(node)?node.map(text).join(''):node&&typeof node==='object'?text(node.props?.children):typeof node==='string'?node:'';
 const click=async label=>{const button=walk(render()).find(node=>node.type==='button'&&text(node).includes(label));assert.ok(button,`Missing button: ${label}`);await button.props.onClick();};
 return {calls,click,text:()=>text(render()),alerts:()=>walk(render()).filter(n=>n.props?.role==='alert').map(text)};
}

test('Send on WhatsApp prepares and attaches the quotation PDF, without creating or navigating to a public link',async()=>{
 for(const role of ['ADMIN','SALES','MANAGER','PARTNER']){
  const ui=setup({role});
  await ui.click('Send on WhatsApp');
  assert.deepEqual(ui.calls.requests,[{url:'/api/business',data:{action:'quote.file.prepare',data:{id:'Q-123',publish:false}}}]);
  assert.equal(ui.calls.native.length,1);
  assert.equal(ui.calls.native[0].url,'https://www.samerikapower.com/api/quotations/Q-123/pdf');
  assert.equal(ui.calls.native[0].name,'quotation-Q-123.pdf');
  assert.equal(ui.calls.native[0].target,'whatsapp');
  assert.equal(ui.calls.navigation.length,0);
  assert.match(ui.text(),/quotation is attached as a PDF file/);
  assert.doesNotMatch(ui.text(),/Anyone with the link|Copy quotation link|message includes a link/);
 }
});

test('admin publication and server authorization errors use the existing file-sharing gate',async()=>{
 const admin=setup({role:'ADMIN',status:'Draft'});
 await admin.click('Approve & WhatsApp PDF');
 assert.equal(admin.calls.requests[0].data.data.publish,true);
 const denied=setup({status:'Draft',failure:'The company administrator must approve and publish this quotation before sharing.'});
 await denied.click('Send on WhatsApp');
 assert.equal(denied.calls.native.length,0);
 assert.match(denied.alerts()[0],/must approve/);
 assert.equal(denied.calls.navigation.length,0);
});

test('Share PDF retains the same attachment flow',async()=>{
 const ui=setup();await ui.click('Share PDF');
 assert.equal(ui.calls.requests[0].data.action,'quote.file.prepare');
 assert.equal(ui.calls.native.length,1);
 assert.equal(ui.calls.native[0].target,'any');
});

test('browser WhatsApp action shares an actual PDF File on the second tap, without a URL payload or phone requirement',async()=>{
 const ui=setup({android:false});
 await ui.click('Send on WhatsApp');
 assert.equal(ui.calls.shares.length,0);
 assert.match(ui.text(),/Tap “Send on WhatsApp” again/);
 await ui.click('Send on WhatsApp');
 assert.equal(ui.calls.shares.length,1);
 const payload=ui.calls.shares[0];
 assert.equal(payload.files[0].name,'quotation-Q-123.pdf');
 assert.equal(payload.files[0].type,'application/pdf');
 assert.match(await payload.files[0].text(),/^%PDF-/);
 assert.equal(payload.url,undefined);
 assert.equal(payload.text,undefined);
 assert.equal(ui.calls.requests.length,2);
 assert.equal(ui.calls.navigation.length,0);
});

test('cancelling the browser share sheet permits retry without showing an error',async()=>{
 const ui=setup({android:false,cancel:true});
 await ui.click('Send on WhatsApp');await ui.click('Send on WhatsApp');
 assert.deepEqual(ui.alerts(),[]);
 await ui.click('Send on WhatsApp');assert.equal(ui.calls.shares.length,2);
});

test('unsupported browsers download the PDF instead of falling back to a WhatsApp link',async()=>{
 const ui=setup({android:false,fileSharing:false});await ui.click('Send on WhatsApp');
 assert.equal(ui.calls.downloads[0].name,'quotation-Q-123.pdf');
 assert.match(ui.calls.downloads[0].href,/^blob:/);
 assert.match(ui.text(),/PDF has been downloaded/);
 assert.equal(ui.calls.navigation.length,0);
});

test('old APKs report the attachment requirement without creating a link or publishing the quotation',async()=>{
 const ui=setup({native:false,role:'ADMIN',status:'Draft'});await ui.click('Approve & WhatsApp PDF');
 assert.match(ui.alerts()[0],/latest Samerika Power APK/);
 assert.equal(ui.calls.requests.length,0);assert.equal(ui.calls.navigation.length,0);
});

test('roles without sharing permission do not receive send actions',()=>{
 const ui=setup({role:'CUSTOMER'});
 assert.doesNotMatch(ui.text(),/Send on WhatsApp|Share PDF|Approve &/);
});

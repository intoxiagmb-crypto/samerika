import test from 'node:test';
import assert from 'node:assert/strict';
import { signIn } from '../lib/sign-in.mjs';
import { portalForLoginPath } from '../lib/login-portals.mjs';

test('shared sign-in sends the selected portal and confirms the same session role', async () => {
 for (const portal of ['company', 'staff', 'agent', 'customer']) {
  const calls=[];
  const fetcher=async(url,options)=>{
   calls.push({url,options});
   return Response.json(url.startsWith('/api/auth/session')?{authenticated:true}:{ok:true});
  };
  assert.equal(await signIn({email:' USER@Example.test ',password:' Keep spaces! ',portal},fetcher),'/portal');
  assert.deepEqual(JSON.parse(calls[0].options.body),{email:'user@example.test',password:' Keep spaces! ',portal});
  assert.equal(calls[1].url,`/api/auth/session?portal=${portal}`);
  assert.ok(calls.every(call=>call.options.credentials==='same-origin'));
 }
});

test('missing or automatic portals cannot submit; rejected credentials never restore an old session',async()=>{
 for(const portal of [undefined,null,'auto','partner'])await assert.rejects(signIn({email:'user@example.test',password:'test',portal},()=>assert.fail('No request expected')),/Choose the login/);
 let calls=0;
 await assert.rejects(signIn({email:'user@example.test',password:'test',portal:'company'},async()=>{
  calls++;return Response.json({error:'Incorrect for this portal'},{status:401});
 }),/Incorrect for this portal/);
 assert.equal(calls,1);
 await assert.rejects(signIn({email:'user@example.test',password:'test',portal:'company'},async url=>Response.json(url.startsWith('/api/auth/session')?{authenticated:false}:{ok:true},{status:url.startsWith('/api/auth/session')?401:200})),/session could not be saved/);
});

test('login paths bind the correct role, with the partner alias retained',()=>{
 for(const [path,portal] of Object.entries({'/login/company':'company','/login/staff':'staff','/login/partner':'agent','/login/agent':'agent','/login/customer':'customer'}))assert.equal(portalForLoginPath(path),portal);
 assert.equal(portalForLoginPath('/login'),null);
 assert.equal(portalForLoginPath('/portal'),null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {hashPassword,verifyPassword,login,logout,sessionUser,tokenHash,renewAppSession,APP_SESSION_SECONDS,SESSION_SECONDS,portalForRole} from '../lib/local-auth.mjs';
function setup(){const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));const db={prepare(sql){return {bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)||null;},async run(){return sqlite.prepare(sql).run(...args);}};}};},async batch(stmts){sqlite.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};for(const [id,role] of [['agent','PARTNER'],['company','ADMIN'],['staff','SALES'],['manager','MANAGER'],['technical','TECHNICAL'],['verifier','VERIFIER'],['finance','FINANCE']]){sqlite.prepare("INSERT INTO users(id,email,name,role,status,created_at) VALUES(?,?,?,?,'Active',?)").run(id,id+'@example.test',id,role,new Date().toISOString());const {salt,hash}=hashPassword('A-test-passphrase!');sqlite.prepare('INSERT INTO local_credentials VALUES(?,?,?)').run(id,salt,hash);}return {db,sqlite};}
test('password hashing uses random salts and rejects the wrong password',()=>{const a=hashPassword('correct'),b=hashPassword('correct');assert.notEqual(a.salt,b.salt);assert.notEqual(a.hash,b.hash);assert.equal(verifyPassword('correct',a.salt,a.hash),true);assert.equal(verifyPassword('wrong',a.salt,a.hash),false);});
test('portal roles are checked server-side; forged and expired sessions are rejected',async()=>{const {db,sqlite}=setup();await assert.rejects(login(db,{email:'agent@example.test',password:'A-test-passphrase!',portal:'company'}),/incorrect/);await assert.rejects(login(db,{email:'company@example.test',password:'wrong',portal:'company'}),/incorrect/);const {token}=await login(db,{email:'AGENT@example.test',password:'A-test-passphrase!',portal:'agent'});assert.equal((await sessionUser(db,token)).role,'PARTNER');assert.equal(await sessionUser(db,'a'.repeat(64)),null);assert.equal(await sessionUser(db,'bad'),null);assert.equal(sqlite.prepare('SELECT token_hash FROM local_sessions').get().token_hash,tokenHash(token));sqlite.prepare('UPDATE local_sessions SET expires_at=0').run();assert.equal(await sessionUser(db,token),null);sqlite.close();});
test('sign-in rotates prior sessions; logout and suspended users revoke access',async()=>{const {db,sqlite}=setup();const args={email:'company@example.test',password:'A-test-passphrase!',portal:'company'};const a=await login(db,args);const b=await login(db,args,a.token);assert.equal(await sessionUser(db,a.token),null);assert.equal((await sessionUser(db,b.token)).role,'ADMIN');await logout(db,b.token);assert.equal(await sessionUser(db,b.token),null);const c=await login(db,args);sqlite.prepare("UPDATE users SET status='Suspended' WHERE id='company'").run();assert.equal(await sessionUser(db,c.token),null);await assert.rejects(login(db,args),/incorrect/);sqlite.close();});
test('persistent rate limiting blocks repeated password attempts',async()=>{const {db,sqlite}=setup();const args={email:'agent@example.test',password:'wrong',portal:'agent'};for(let i=0;i<10;i++)await assert.rejects(login(db,args),/incorrect/);await assert.rejects(login(db,args),/Too many/);sqlite.close();});

test('company, staff and agent logins enforce separate roles',async()=>{
 const {db,sqlite}=setup();
 for(const account of ['staff','manager','technical','verifier','finance']){
  const credentials={email:account+'@example.test',password:'A-test-passphrase!'};
  for(const portal of ['company','agent'])await assert.rejects(login(db,{...credentials,portal}),e=>e.status===401);
  const {token}=await login(db,{...credentials,portal:'staff'});assert.equal((await sessionUser(db,token)).id,account);
 }
 for(const account of ['company','agent'])await assert.rejects(login(db,{email:account+'@example.test',password:'A-test-passphrase!',portal:'staff'}),e=>e.status===401);
 sqlite.close();
});

test('every role accepts only its own portal, including APK and existing sessions',async t=>{
 const {db,sqlite}=setup();t.after(()=>sqlite.close());
 sqlite.prepare("INSERT INTO users(id,email,name,role,status,created_at) VALUES('customer','customer@example.test','Customer','CUSTOMER','Active',?)").run(new Date().toISOString());
 const {salt,hash}=hashPassword('A-test-passphrase!');
 sqlite.prepare('INSERT INTO local_credentials VALUES(?,?,?)').run('customer',salt,hash);
 for(const {id,role} of sqlite.prepare('SELECT id,role FROM users').all()){
  const credentials={email:id+'@example.test',password:'A-test-passphrase!'};
  const expected=portalForRole(role);
  const existing=await login(db,{...credentials,portal:expected});
  for(const androidApp of [false,true])for(const portal of ['company','staff','agent','customer']){
   if(portal===expected){
    const result=await login(db,{...credentials,portal},'',{androidApp});
    assert.equal((await sessionUser(db,result.token,portal)).id,id);
    await logout(db,result.token);
   }else{
    const count=sqlite.prepare('SELECT count(*) AS n FROM local_sessions').get().n;
    await assert.rejects(login(db,{...credentials,portal},existing.token,{androidApp}),e=>e.status===401);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM local_sessions').get().n,count);
    assert.equal(await sessionUser(db,existing.token,portal),null);
   }
  }
  for(const portal of ['auto','partner','ADMIN','',null,undefined]){
   await assert.rejects(login(db,{...credentials,portal},existing.token),e=>e.status===400);
  }
  assert.equal((await sessionUser(db,existing.token,expected)).id,id);
  await logout(db,existing.token);
 }
});

test('APK sessions persist beyond the website timeout for admin, every staff role and partner',async t=>{
 const {db,sqlite}=setup();t.after(()=>sqlite.close());
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 const sessions=[];
 for(const account of ['company','agent','staff','manager','technical','verifier','finance']){
  const credentials={email:account+'@example.test',password:'A-test-passphrase!',portal:portalForRole(sqlite.prepare('SELECT role FROM users WHERE id=?').get(account).role)};
  const app=await login(db,credentials,'',{androidApp:true});
  const website=await login(db,credentials);
  assert.equal(app.sessionSeconds,APP_SESSION_SECONDS);
  assert.equal(website.sessionSeconds,SESSION_SECONDS);
  sessions.push({account,app,website});
 }
 now+=13*60*60*1000;
 for(const {account,app,website} of sessions){
  assert.equal((await sessionUser(db,app.token)).id,account);
  assert.equal(await sessionUser(db,website.token),null);
  assert.equal(await renewAppSession(db,app.token),true);
  assert.equal(sqlite.prepare('SELECT expires_at FROM local_sessions WHERE token_hash=?').get(tokenHash(app.token)).expires_at,now+APP_SESSION_SECONDS*1000);
  await logout(db,app.token);
  assert.equal(await renewAppSession(db,app.token),false);
  assert.equal(await sessionUser(db,app.token),null);
 }
});

test('APK renewal upgrades a valid older session but never restores expired or revoked access',async t=>{
 const {db,sqlite}=setup();t.after(()=>sqlite.close());
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 const credentials={email:'company@example.test',password:'A-test-passphrase!',portal:'company'};
 const old=await login(db,credentials);
 now+=11*60*60*1000;
 assert.equal(await renewAppSession(db,old.token),true);
 now+=2*60*60*1000;
 assert.equal((await sessionUser(db,old.token)).role,'ADMIN');
 sqlite.prepare("UPDATE users SET status='Suspended' WHERE id='company'").run();
 assert.equal(await renewAppSession(db,old.token),false);
 assert.equal(await sessionUser(db,old.token),null);
 sqlite.prepare("UPDATE users SET status='Active' WHERE id='company'").run();
 // Password reset revokes sessions using this same deletion.
 sqlite.prepare("DELETE FROM local_sessions WHERE user_id='company'").run();
 assert.equal(await renewAppSession(db,old.token),false);
 const expired=await login(db,credentials,'',{androidApp:true});
 now+=APP_SESSION_SECONDS*1000+1;
 assert.equal(await renewAppSession(db,expired.token),false);
 assert.equal(await sessionUser(db,expired.token),null);
 assert.equal(await renewAppSession(db,'bad'),false);
 assert.equal(await renewAppSession(db,'a'.repeat(64)),false);
});

test('APK customer sessions retain the original lifetime and are not extended',async t=>{
 const {db,sqlite}=setup();t.after(()=>sqlite.close());
 sqlite.prepare("UPDATE users SET role='CUSTOMER' WHERE id='agent'").run();
 const session=await login(db,{email:'agent@example.test',password:'A-test-passphrase!',portal:'customer'},'',{androidApp:true});
 assert.equal(session.sessionSeconds,SESSION_SECONDS);
 const before=sqlite.prepare('SELECT expires_at FROM local_sessions WHERE token_hash=?').get(tokenHash(session.token)).expires_at;
 assert.equal(await renewAppSession(db,session.token),false);
 assert.equal(sqlite.prepare('SELECT expires_at FROM local_sessions WHERE token_hash=?').get(tokenHash(session.token)).expires_at,before);
 assert.equal((await sessionUser(db,session.token)).role,'CUSTOMER');
});

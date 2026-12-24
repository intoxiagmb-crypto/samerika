import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@libsql/client';
import {adaptDatabase} from '../lib/database.mjs';
import {migrate} from '../lib/migrations.mjs';
import { submitPublicEnquiry } from '../lib/enquiries.mjs';
import { Business } from '../lib/business.mjs';
import { leadInbox } from '../lib/lead-inbox.mjs';
import { DEFAULT_SETTINGS,PHASES,quoteTotal } from '../lib/policy.mjs';
const clients=[];
after(()=>{for(const client of clients)client.close();});
async function database(){const client=createClient({url:':memory:'});clients.push(client);await migrate(client);return adaptDatabase(client);}
async function setup(){const db=await database(),s=new Business(db);const users={};for(const role of ['ADMIN','PARTNER','SALES','CUSTOMER','MANAGER','TECHNICAL','VERIFIER','FINANCE']){const identity={userId:role.toLowerCase(),email:`${role.toLowerCase()}@example.test`,displayName:role};let u=await s.user(identity,role==='PARTNER'?'PARTNER':undefined);if(role!=='ADMIN'){if(role==='PARTNER'){const kyc=await s.upload(u,{projectId:'',documentType:'Partner KYC',name:'business.pdf',mime:'application/pdf',size:100,key:'kyc-test'});await s.act(users.ADMIN,'record.update',{id:kyc,status:'Verified',note:'Business verified'});}await s.act(users.ADMIN,'user.update',{id:u.id,role,status:'Active'});u=await s.user(identity);}users[role]=u;}await s.act(users.ADMIN,'settings',{...DEFAULT_SETTINGS,state:'Rajasthan',quotationTerms:'Company-approved terms'});return {db,s,u:users};}
const lead={name:'Test Customer',email:'customer@example.test',mobile:'9876543210',address:'12 Test Lane',city:'Jaipur',state:'Rajasthan',pin:'302001',capacity:3,system:'On-grid',property:'Residential',finance:'Finance',remarks:'Test installation'};

test('admin assigns tasks with private feeds, automatic reminders, status history and reassignment',async()=>{
 const {s,u}=await setup();const {taskToday}=await import('../lib/tasks.mjs');
 const input={title:'Call customer',description:'Confirm the site visit',assigneeId:u.SALES.id,dueDate:taskToday(),priority:'High'};
 for(const role of ['SALES','MANAGER','PARTNER','CUSTOMER'])await assert.rejects(s.act(u[role],'task.create',input),e=>e.status===403);
 await assert.rejects(s.act(u.ADMIN,'task.create',{...input,assigneeId:u.CUSTOMER.id}),/active employee/);
 const id=await s.act(u.ADMIN,'task.create',input);
 const get=()=>s.one('SELECT * FROM records WHERE id=?',id);
 let task=await get();assert.equal(task.status,'Pending');assert.equal(task.project_id,null);
 assert.equal((await s.snapshot(u.SALES)).records.filter(row=>row.kind==='task').length,1);
 for(const role of ['PARTNER','MANAGER','CUSTOMER','TECHNICAL'])assert.equal((await s.snapshot(u[role])).records.some(row=>row.id===id),false);
 const notifications=(await s.snapshot(u.SALES)).notifications.filter(row=>row.entity_id===id);
 assert.equal(notifications.length,2);assert.ok(notifications.some(row=>row.message.startsWith('Task assigned:')));assert.ok(notifications.some(row=>row.message.startsWith('Task due:')));
 assert.equal((await s.snapshot(u.SALES)).notifications.filter(row=>row.entity_id===id).length,2,'Refresh does not duplicate reminders');
 await assert.rejects(s.act(u.PARTNER,'task.update',{id,version:task.version,status:'Completed'}),e=>e.status===403);
 await assert.rejects(s.act(u.SALES,'task.update',{id,version:task.version,assigneeId:u.PARTNER.id}));
 await s.act(u.SALES,'task.update',{id,version:task.version,status:'In Progress',comment:'Visit scheduled'});
 await assert.rejects(s.act(u.ADMIN,'task.update',{id,version:task.version,status:'Completed'}),e=>e.status===409);
 task=await get();assert.equal(task.data.history.at(-1).updatedBy,u.SALES.name);
 assert.ok((await s.snapshot(u.ADMIN)).notifications.some(row=>row.entity_id===id&&row.message.startsWith('Task updated:')));
 await s.act(u.ADMIN,'task.update',{id,version:task.version,assigneeId:u.PARTNER.id});
 task=await get();assert.equal(task.status,'Pending');assert.equal((await s.snapshot(u.SALES)).records.some(row=>row.id===id),false);
 assert.ok((await s.snapshot(u.PARTNER)).records.some(row=>row.id===id));
 await s.act(u.PARTNER,'task.update',{id,version:task.version,status:'Completed'});
 task=await get();assert.ok(task.data.completedAt);assert.equal(task.data.history.length,4);
 await s.act(u.ADMIN,'task.update',{id,version:task.version,status:'Cancelled'});
 task=await get();await assert.rejects(s.act(u.PARTNER,'task.update',{id,version:task.version,status:'Pending'}),/cancelled/);
 await s.act(u.ADMIN,'task.update',{id,version:task.version,status:'Pending'});
 assert.equal((await get()).data.completedAt,null);
 const audit=await s.all("SELECT * FROM audit WHERE entity_id=?",id);assert.equal(audit.length,6);
});

test('language preference is account specific and does not overwrite profile or role',async()=>{
 const {s,u}=await setup();await s.run("UPDATE users SET profile=? WHERE id=?",JSON.stringify({company:'Example',city:'Patna'}),u.PARTNER.id);
 await s.act(u.PARTNER,'preference.language',{language:'hi',id:u.ADMIN.id,role:'ADMIN'});
 const partner=await s.one('SELECT * FROM users WHERE id=?',u.PARTNER.id);
 assert.deepEqual(partner.profile,{company:'Example',city:'Patna',language:'hi'});assert.equal(partner.role,'PARTNER');
 assert.equal((await s.one('SELECT * FROM users WHERE id=?',u.ADMIN.id)).profile.language,undefined);
 await s.act(u.PARTNER,'profile',{name:'Partner updated',company:'Updated company'});
 assert.equal((await s.one('SELECT * FROM users WHERE id=?',u.PARTNER.id)).profile.language,'hi');
 await s.act(u.PARTNER,'preference.language',{language:'en'});
 assert.equal((await s.one('SELECT * FROM users WHERE id=?',u.PARTNER.id)).profile.language,'en');
 await assert.rejects(s.act(u.ADMIN,'preference.language',{language:'invalid'}));
});

test('admin directly edits every timeline status on active and completed projects with history and version checks',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 const update=async(action,values)=>{const p=await get();return s.act(u.ADMIN,action,{id:projectId,version:p.version,...values});};
 const {documentationStatus}=await import('../lib/documentation.mjs');
 for(const lifecycle of ['active','completed']){
  // Each lifecycle represents a separate editing session, not a rate-limit test.
  await s.run('DELETE FROM request_limits WHERE key=?',u.ADMIN.id);
  if(lifecycle==='completed')await update('project.update',{status:'Completed'});
  const completedAt=(await get()).data.completedAt;
  for(const status of ['Cash','Approved','Submitted','Processing','Approved']){
   const id=await update('project.approval',{name:'Bank approval',status});
   const record=await s.one('SELECT * FROM records WHERE id=?',id);
   assert.equal(record.status,status);assert.equal(record.data.reference,'');
   assert.equal(record.data.history.at(-1).by,u.ADMIN.id);
   assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).data.finance,status==='Cash'?'Cash':'Finance');
  }
  for(const status of ['Completed','Pending','Processing','Completed']){
   // Later stages may already be complete; admin can correct any earlier row.
   await update('project.tracking',{stepId:'registration',status:'Completed',quick:true});
   await update('project.tracking',{stepId:'site_survey',status:status==='Processing'?'In Progress':status,quick:true});
   await update('project.documentation',{status,documents:[]});
   assert.equal(documentationStatus([undefined],(await get()).data.documentation),status);
   await update('project.update',{phase:PHASES.indexOf('Customer handover'),phaseStatus:'Completed'});
   await update('project.update',{phase:0,phaseStatus:status});
   await update('project.update',{subsidyStatus:status});
   await update('project.materials',{status});
   const p=await get();
   assert.equal(p.data.phases[0].status,status);assert.equal(p.data.subsidy.status,status);assert.equal(p.data.materialDispatch.status,status);
   assert.equal(p.data.phases[0].history.at(-1).by,u.ADMIN.id);
   if(lifecycle==='completed'){assert.equal(p.status,'Completed');assert.equal(p.data.completedAt,completedAt);}
  }
 }
 const p=await get();assert.equal(p.data.phases[0].history.length,8);assert.equal(p.data.documentation.history.length,8);
 for(const [action,values] of [['project.update',{phase:0,phaseStatus:'Pending'}],['project.tracking',{stepId:'site_survey',status:'Pending',quick:true}],['project.documentation',{status:'Pending',documents:[]}],['project.approval',{name:'Bank approval',status:'Cash'}],['project.materials',{status:'Pending'}]]){
  await assert.rejects(s.act(u.ADMIN,action,{id:projectId,version:p.version-1,...values}),e=>e.status===409);
  if(action!=='project.tracking')await assert.rejects(s.act(action==='project.documentation'?u.VERIFIER:u.MANAGER,action,{id:projectId,version:p.version,...values,role:'ADMIN',manual:true}),/read-only/);
 }
 assert.equal((await s.all("SELECT * FROM records WHERE project_id=? AND kind IN ('document','payment','payout')",projectId)).length,0);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='project.documentation'",projectId)).length,8);
});

test('admin documentation override is explicit and a verifier cannot forge or retain it',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 let p=await get();await s.act(u.ADMIN,'project.documentation',{id:projectId,version:p.version,status:'Completed',documents:[]});
 p=await get();assert.equal(p.data.documentation.manual,true);
 await assert.rejects(s.act(u.VERIFIER,'project.documentation',{id:projectId,version:p.version,status:'Completed',documents:[],manual:true,role:'ADMIN'}),/Upload all required/);
 await s.act(u.VERIFIER,'project.documentation',{id:projectId,version:p.version,status:'Pending',documents:[],manual:true});
 p=await get();assert.equal(p.data.documentation.manual,false);assert.equal(p.data.documentation.status,'Pending');
 await assert.rejects(s.act(u.MANAGER,'project.approval',{id:projectId,version:p.version,name:'Bank approval',status:'Approved',role:'ADMIN'}),/approval reference/);
});
async function createProject(s,u){const leadId=await s.act(u.PARTNER,'lead.create',lead);await s.act(u.ADMIN,'lead.update',{id:leadId,status:'Assigned',assignedTo:u.SALES.id});await s.act(u.SALES,'lead.update',{id:leadId,status:'Contacted',note:'Confirmed interest',followUp:'2099-01-01'});const projectId=await s.act(u.SALES,'project.create',{leadId});await s.act(u.ADMIN,'project.update',{id:projectId,assignment:{managerId:u.MANAGER.id,technicianId:u.TECHNICAL.id,verifierId:u.VERIFIER.id}});return {leadId,projectId};}
async function completeProject(s,u,projectId){
 const survey=await s.act(u.TECHNICAL,'survey.create',{projectId,date:'2026-11-13',roofType:'RCC',area:400,shading:'No significant shading',feasibility:'Feasible',notes:'Survey complete'});await s.act(u.MANAGER,'record.update',{id:survey,status:'Approved',note:'Approved design'});
 const productId=await s.act(u.ADMIN,'product.create',{name:'Test 3 kW kit',brand:'Test brand',category:'Solar kit',capacity:3,price:180000,system:'On-grid',warranty:'As quoted'});
 const quote=await s.act(u.SALES,'quote.create',{projectId,productId,installation:10000,discount:1000,validUntil:'2099-12-31',terms:'Test terms'});await s.act(u.ADMIN,'record.update',{id:quote,status:'Approved'});await s.act(u.ADMIN,'record.update',{id:quote,status:'Sent'});await s.act(u.CUSTOMER,'record.update',{id:quote,status:'Accepted',note:'Accepted'});
 for(const documentType of DEFAULT_SETTINGS.requiredDocuments){const id=await s.upload(u.CUSTOMER,{projectId,documentType,name:'test.pdf',mime:'application/pdf',size:100,key:'test-key'});await s.act(u.VERIFIER,'record.update',{id,status:'Verified',note:'Verified against original'});}
 const approval=await s.act(u.MANAGER,'approval.create',{projectId,name:'Bank approval',reference:'BANK-TEST-1',notes:'Submitted'});await s.act(u.MANAGER,'record.update',{id:approval,status:'Approved',note:'Verified approval letter'});
 for(let phase=0;phase<PHASES.length;phase++)await s.act(u.TECHNICAL,'project.update',{id:projectId,phase,evidence:`Verified checklist ${phase+1}`});
 await s.act(u.MANAGER,'project.update',{id:projectId,quality:'Passed',note:'All quality tests pass'});await s.act(u.MANAGER,'project.update',{id:projectId,handover:true,evidence:'Signed customer handover acknowledgement'});await s.act(u.MANAGER,'project.update',{id:projectId,status:'Completed'});
 return {quote,productId};
}
test('full role-separated lifecycle: referral → installation → verified payout',async()=>{const {s,u}=await setup();const {projectId,leadId}=await createProject(s,u);await completeProject(s,u,projectId);await s.act(u.ADMIN,'settings',{...DEFAULT_SETTINGS,incentivePerKw:2000});const incentive=await s.act(u.ADMIN,'incentive.create',{projectId});await s.act(u.ADMIN,'record.update',{id:incentive,status:'Approved',note:'Eligible'});const payout=await s.act(u.FINANCE,'payout.create',{incentiveId:incentive});const evidenceId=await s.upload(u.FINANCE,{projectId,documentType:'Payment evidence',name:'receipt.pdf',mime:'application/pdf',size:100,key:'receipt-key'});await s.act(u.FINANCE,'record.update',{id:payout,status:'Processing'});await s.act(u.FINANCE,'record.update',{id:payout,status:'Paid',reference:'UTR-TEST-001',evidenceId});const partner=await s.snapshot(u.PARTNER);assert.equal(partner.records.find(r=>r.id===payout).status,'Paid');assert.equal(partner.records.find(r=>r.id===payout).amount,600000);assert.equal(partner.leads.find(l=>l.id===leadId).partner_id,u.PARTNER.id);assert.equal(partner.projects[0].status,'Completed');const admin=await s.snapshot(u.ADMIN);assert.ok(admin.audit.length>=25);assert.equal(admin.users.length,8);await assert.rejects(s.act(u.FINANCE,'payout.create',{incentiveId:incentive}),/UNIQUE/);await assert.rejects(s.act(u.ADMIN,'incentive.create',{projectId}),/UNIQUE/);await assert.rejects(s.act(u.FINANCE,'record.update',{id:payout,status:'Failed',note:'Overwrite'}),/cannot be overwritten/);});
test('duplicate email and mobile cannot silently change ownership',async()=>{const {s,u}=await setup();const first=await s.act(u.PARTNER,'lead.create',lead);await assert.rejects(s.act(u.ADMIN,'lead.create',{...lead,name:'Another name'}),/already exists/);await assert.rejects(s.act(u.ADMIN,'lead.create',{...lead,mobile:'9876543211'}),/already exists/);const stored=await s.one('SELECT * FROM leads WHERE id=?',first);assert.equal(stored.partner_id,u.PARTNER.id);assert.equal(stored.name,lead.name);});
test('pending partners cannot submit leads or escalate their own role',async()=>{const {s,u}=await setup();let p=await s.user({userId:'pending',email:'pending@example.test',displayName:'Pending'},'PARTNER');assert.equal(p.status,'Pending');await assert.rejects(s.act(p,'lead.create',lead),/permission/);await s.act(p,'profile',{name:'Pending',role:'ADMIN',company:'Test',mobile:'9999999999',city:'Jaipur',address:'Test'});p=await s.one('SELECT * FROM users WHERE id=?',p.id);assert.equal(p.role,'PARTNER');assert.equal(p.status,'Pending');await assert.rejects(s.act(p,'user.update',{id:p.id,role:'ADMIN',status:'Active'}),/permission/);});
test('object-level authorization blocks another customer and partner',async()=>{const {s,u}=await setup();const {projectId}=await createProject(s,u);const other=await s.user({userId:'other',email:'other@example.test',displayName:'Other'});assert.equal((await s.snapshot(other)).projects.length,0);await assert.rejects(s.access(other,projectId),/not assigned/);await assert.rejects(s.act(u.PARTNER,'project.update',{id:projectId,status:'Completed'}),/permission/);await assert.rejects(s.act(u.CUSTOMER,'settings',{...DEFAULT_SETTINGS}),/permission/);});
test('manager completion gates reject missing records and unapproved incentives',async()=>{const {s,u}=await setup();const {projectId}=await createProject(s,u);await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,status:'Completed'}),/survey/);await assert.rejects(s.act(u.ADMIN,'incentive.create',{projectId}),/Complete the project/);await assert.rejects(s.act(u.FINANCE,'payout.create',{incentiveId:'missing'}),/approved incentives/);await assert.rejects(s.act(u.TECHNICAL,'project.update',{id:projectId,phase:3,evidence:'Skipped phases'}),/previous installation phase/);});
test('removed quality checks no longer block completion while document verification remains required',async()=>{const {s,u}=await setup();const {projectId}=await createProject(s,u);await completeProject(s,u,projectId);
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);await s.run('UPDATE projects SET status=?,data=? WHERE id=?','Installation',JSON.stringify({...p.data,quality:'Failed'}),projectId);
 const doc=await s.one("SELECT * FROM records WHERE kind='document' AND project_id=?",projectId);await s.act(u.VERIFIER,'record.update',{id:doc.id,status:'Rejected',note:'Unreadable document'});await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,status:'Completed'}),/Verify the required document/);
 await s.act(u.VERIFIER,'record.update',{id:doc.id,status:'Verified'});await s.act(u.MANAGER,'project.update',{id:projectId,status:'Completed'});
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).status,'Completed');});
test('cash projects have no bank prerequisite; finance cannot remove bank approval',async()=>{const {s,u}=await setup();const id=await s.act(u.ADMIN,'lead.create',{...lead,finance:'Cash'});const projectId=await s.act(u.ADMIN,'project.create',{leadId:id});const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);assert.deepEqual(p.data.requiredApprovals,[]);await assert.rejects(s.act(u.ADMIN,'approval.create',{projectId,name:'Bank approval',reference:'invalid'}),/Cash projects/);});
test('quotation totals use integer minor units and reject invalid inputs',()=>{assert.deepEqual(quoteTotal({unitPrice:60000,capacity:3,installation:10000,discount:1000,taxRate:5}),{subtotal:18900000,tax:945000,total:19845000});assert.throws(()=>quoteTotal({unitPrice:100,capacity:1,discount:1000}),/Discount/);assert.throws(()=>quoteTotal({unitPrice:NaN,capacity:3}),/valid positive/);});
test('quote snapshots survive catalogue changes and rejected quote is not accepted',async()=>{const {s,u}=await setup();const {projectId}=await createProject(s,u);const productId=await s.act(u.ADMIN,'product.create',{name:'Kit',brand:'Test',category:'Solar kit',capacity:3,price:150000,system:'On-grid',warranty:'Test'});const id=await s.act(u.ADMIN,'quote.create',{projectId,productId,validUntil:'2099-12-31'});const before=await s.one('SELECT * FROM records WHERE id=?',id);await s.act(u.ADMIN,'record.update',{id:productId,status:'Archived'});assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).amount,before.amount);assert.equal((await s.snapshot(u.CUSTOMER)).records.some(r=>r.id===id),false);await s.act(u.ADMIN,'record.update',{id,status:'Approved'});await s.act(u.ADMIN,'record.update',{id,status:'Sent'});await s.act(u.CUSTOMER,'record.update',{id,status:'Rejected',note:'Revise scope'});await assert.rejects(s.act(u.CUSTOMER,'record.update',{id,status:'Accepted'}),/Only a sent quotation/);});
test('stale project updates are rejected and cancelled projects remain read-only',async()=>{const {s,u}=await setup();const {projectId}=await createProject(s,u);const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,status:'Delayed',note:'Site access unavailable'});await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,status:'Installation'}),/Project changed/);await s.act(u.MANAGER,'project.update',{id:projectId,status:'Cancelled',note:'Customer cancelled'});await assert.rejects(s.act(u.ADMIN,'project.update',{id:projectId,status:'Survey'}),/read-only/);});
test('private files deny cross-customer and partner access to others uploads',async()=>{const {s,u}=await setup();const {projectId}=await createProject(s,u);const doc=await s.upload(u.CUSTOMER,{projectId,documentType:'Electricity bill',name:'bill.pdf',mime:'application/pdf',size:10,key:'secret-key'});await assert.rejects(s.fileAccess(u.PARTNER,doc),/only download documents they uploaded/);const other=await s.user({userId:'other',email:'other@example.test',displayName:'Other'});await assert.rejects(s.fileAccess(other,doc),/not assigned/);assert.equal((await s.fileAccess(u.CUSTOMER,doc)).data.fileKey,'secret-key');assert.equal((await s.snapshot(u.PARTNER)).records.find(r=>r.id===doc).data.fileKey,undefined);});
test('payment evidence is mandatory and failed payout can be retried',async()=>{const {s,u}=await setup();const {projectId}=await createProject(s,u);await completeProject(s,u,projectId);await s.act(u.ADMIN,'settings',{...DEFAULT_SETTINGS,incentivePerKw:1000});const incentive=await s.act(u.ADMIN,'incentive.create',{projectId});await s.act(u.ADMIN,'record.update',{id:incentive,status:'Approved'});const payout=await s.act(u.FINANCE,'payout.create',{incentiveId:incentive});await assert.rejects(s.act(u.FINANCE,'record.update',{id:payout,status:'Paid',reference:'UTR'}),/evidence/);await s.act(u.FINANCE,'record.update',{id:payout,status:'Failed',note:'Bank rejected transfer'});assert.equal((await s.one('SELECT * FROM records WHERE id=?',payout)).status,'Failed');await s.act(u.FINANCE,'record.update',{id:payout,status:'Processing'});assert.equal((await s.one('SELECT * FROM records WHERE id=?',payout)).status,'Processing');});
test('rate limits are persistent and admin cannot revoke own access',async()=>{const {s,u}=await setup();await assert.rejects(s.act(u.ADMIN,'user.update',{id:u.ADMIN.id,role:'CUSTOMER',status:'Active'}),/own administrator/);for(let i=0;i<60;i++)await s.limit('test-rate');await assert.rejects(s.limit('test-rate'),/Too many requests/);});

test('partner activation requires verified KYC and KYC remains private',async()=>{const {s,u}=await setup();const p=await s.user({userId:'new-partner',email:'new-partner@example.test',displayName:'New partner'},'PARTNER');await assert.rejects(s.act(u.ADMIN,'user.update',{id:p.id,role:'PARTNER',status:'Active'}),/KYC/);const id=await s.upload(p,{projectId:'',documentType:'Partner KYC',name:'business.pdf',mime:'application/pdf',size:100,key:'private-kyc'});await assert.rejects(s.fileAccess(u.CUSTOMER,id),/KYC access denied/);await s.act(u.ADMIN,'record.update',{id,status:'Verified',note:'Verified company document'});await s.act(u.ADMIN,'user.update',{id:p.id,role:'PARTNER',status:'Active'});assert.equal((await s.one('SELECT * FROM users WHERE id=?',p.id)).status,'Active');});

test('customer requirements preserve energy usage and roof details and reject negative values',async()=>{const {s,u}=await setup();const id=await s.act(u.PARTNER,'lead.create',{...lead,monthlyBill:'4500',roofArea:'600'});const stored=await s.one('SELECT * FROM leads WHERE id=?',id);assert.equal(stored.data.monthlyBill,4500);assert.equal(stored.data.roofArea,600);await assert.rejects(s.act(u.PARTNER,'lead.create',{...lead,mobile:'9876543211',email:'second@example.test',monthlyBill:-1}),/greater than or equal to 0/);});

test('customer and multiple catalogue items create a quote matching the supplied mixed-GST example',async()=>{
 const {s,u}=await setup();const customerId=await s.act(u.ADMIN,'lead.create',lead);
 const productIds=[];
 for(const p of [{name:'630 W module',price:10330,taxRate:5,quantity:18},{name:'200AH battery',price:16780,taxRate:5,hsn:'85072000',quantity:10},{name:'Installation and labour',price:8000,taxRate:18,unit:'kW',quantity:10}]){
  productIds.push(await s.act(u.ADMIN,'product.create',{brand:'Test',category:'Services',capacity:1,system:'On-grid',warranty:'Manufacturer terms',...p}));
 }
 const id=await s.act(u.ADMIN,'quote.create',{customerId,items:productIds.map((productId,i)=>({productId,quantity:[18,10,10][i],unitPrice:1,taxRate:0})),validUntil:'2099-12-31',taxMode:'CGST_SGST'});
 const q=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.equal(q.amount,46582700);assert.equal(q.data.subtotal,43374000);assert.equal(q.data.tax,3208700);
 assert.deepEqual(q.data.items.map(i=>i.tax),[929700,839000,1440000]);
 assert.equal(q.data.customerDetails.mobile,lead.mobile);assert.equal(q.data.items[1].hsn,'85072000');
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',customerId)).status,'Converted');
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',q.project_id)).status,'Quotation');
 const product=await s.one('SELECT * FROM records WHERE id=?',productIds[0]);
 await s.act(u.ADMIN,'product.update',{...product.data,id:product.id,version:product.version,price:11000,taxRate:18});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).data.items[0].unitPrice,1033000);
 const second=await s.act(u.ADMIN,'quote.create',{customerId,items:[{productId:product.id,quantity:1}],validUntil:'2099-12-31'});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',second)).project_id,q.project_id);
 assert.equal((await s.all('SELECT * FROM projects')).length,1);
});

test('item quotations validate before creating a project and enforce customer access',async()=>{
 const {s,u}=await setup();const customerId=await s.act(u.ADMIN,'lead.create',lead);
 const productId=await s.act(u.ADMIN,'product.create',{name:'Panel',brand:'Test',category:'Solar panel',capacity:1,price:100,taxRate:5,system:'On-grid',warranty:'Test'});
 const draft={customerId,items:[{productId,quantity:1}],validUntil:'2099-12-31'};
 await assert.rejects(s.act(u.SALES,'quote.create',draft),/not assigned/);
 await assert.rejects(s.act(u.CUSTOMER,'quote.create',draft),/permission/);
 for(const patch of [{items:[]},{items:[{productId,quantity:0}]},{items:[{productId,quantity:0.0001}]},{items:[{productId,quantity:1},{productId,quantity:1}]},{discount:101},{validUntil:'2099-02-30'},{items:[{productId:'missing',quantity:1}]}])await assert.rejects(s.act(u.ADMIN,'quote.create',{...draft,...patch}));
 assert.equal((await s.all('SELECT * FROM projects')).length,0);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',customerId)).status,'New');
 await s.act(u.ADMIN,'record.update',{id:productId,status:'Archived'});
 await assert.rejects(s.act(u.ADMIN,'quote.create',draft),/unavailable/);
});

const publicEnquiry={name:'Website Customer',mobile:'9876501234',email:'website@example.test',city:'Jaipur',pin:'302001',property:'Residential',remarks:'Interested in rooftop solar'};
test('public enquiry creates a new company lead without creating accounts or trusting ownership fields',async()=>{
 const {s,db,u}=await setup();const accounts=(await s.all('SELECT * FROM users')).length;
 assert.deepEqual(await submitPublicEnquiry(db,{...publicEnquiry,owner_id:u.PARTNER.id,partner_id:u.PARTNER.id,status:'Approved',capacity:99}),{ok:true});
 const l=await s.one('SELECT * FROM leads WHERE mobile=?',publicEnquiry.mobile);
 assert.equal(l.status,'New');assert.equal(l.data.source,'Website');assert.equal(l.owner_id,u.ADMIN.id);assert.equal(l.partner_id,null);assert.equal(l.assigned_to,null);assert.equal(l.data.capacity,null);assert.equal(l.data.qualificationRequired,true);
 assert.equal((await s.all('SELECT * FROM users')).length,accounts);
 const snap=await s.snapshot(u.ADMIN);assert.equal(snap.notifications.some(n=>n.entity_id===l.id),true);assert.equal(snap.audit.find(a=>a.entity_id===l.id).actor_name,'Website visitor');
 assert.equal((await s.snapshot(u.PARTNER)).leads.length,0);assert.equal((await s.snapshot(u.SALES)).leads.length,0);
 for(const role of ['SALES','MANAGER']){assert.equal((await s.snapshot(u[role])).notifications.some(n=>n.entity_id===l.id),false);await assert.rejects(s.act(u[role],'lead.update',{id:l.id,status:'Contacted'}),e=>e.status===403);}
 await s.act(u.ADMIN,'lead.update',{id:l.id,status:'Assigned',assignedTo:u.SALES.id});
 assert.ok((await s.snapshot(u.SALES)).notifications.some(n=>n.entity_id===l.id));
 for(const role of ['TECHNICAL','VERIFIER','FINANCE'])assert.equal((await s.snapshot(u[role])).leads.length,0);
 await assert.rejects(s.act(u.ADMIN,'project.create',{leadId:l.id}),/Confirm site details/);
 await s.act(u.SALES,'lead.update',{id:l.id,status:'Qualified',qualification:{address:'12 Solar Lane',city:l.data.city,state:'Rajasthan',pin:l.data.pin,capacity:3,system:'On-grid',finance:'Cash'}});
 const projectId=await s.act(u.SALES,'project.create',{leadId:l.id});assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).data.capacity,3);
});
test('public duplicates and concurrent retries preserve original lead, referral and notifications',async()=>{
 const {s,db,u}=await setup();const leadId=await s.act(u.PARTNER,'lead.create',lead);
 const original=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 assert.deepEqual(await submitPublicEnquiry(db,{...publicEnquiry,mobile:lead.mobile}),{ok:true});
 assert.deepEqual(await submitPublicEnquiry(db,{...publicEnquiry,email:lead.email}),{ok:true});
 assert.deepEqual(await s.one('SELECT * FROM leads WHERE id=?',leadId),original);
 await Promise.all([submitPublicEnquiry(db,publicEnquiry),submitPublicEnquiry(db,publicEnquiry)]);
 assert.equal((await s.all('SELECT * FROM leads WHERE mobile=?',publicEnquiry.mobile)).length,1);
 assert.equal((await s.all("SELECT * FROM audit WHERE action='enquiry.received'")).length,1);
});
test('public enquiry validates fields, normalizes contacts and rejects spam before creating leads',async()=>{
 const {s,db}=await setup();
 for(const patch of [{name:' '},{mobile:'123'},{mobile:'1234567890'},{email:'invalid'},{pin:'000000'},{city:''},{property:'Other'},{website:'spam'},{remarks:'x'.repeat(2001)}])await assert.rejects(submitPublicEnquiry(db,{...publicEnquiry,...patch}));
 assert.equal((await s.all('SELECT * FROM leads')).length,0);
 await submitPublicEnquiry(db,{...publicEnquiry,mobile:'+91 9876501234',email:' WEBSITE@EXAMPLE.TEST '});
 assert.equal((await s.one('SELECT * FROM leads WHERE mobile=?',publicEnquiry.mobile)).customer_email,publicEnquiry.email);
 for(let i=0;i<4;i++)await submitPublicEnquiry(db,publicEnquiry);
 await assert.rejects(submitPublicEnquiry(db,publicEnquiry),e=>e.status===429);
});
test('public enquiry reports unavailable intake when no active intake staff exists',async()=>{
 const db=await database();await assert.rejects(submitPublicEnquiry(db,publicEnquiry),e=>e.status===503);
 const s=new Business(db);assert.equal((await s.all('SELECT * FROM leads')).length,0);
});

test('inbound enquiries notify admins, preserve referrals and require an explicit sales handoff',async()=>{
 const {s,db,u}=await setup();
 const id=await s.act(u.PARTNER,'lead.create',lead);
 const stored=await s.one('SELECT * FROM leads WHERE id=?',id);assert.equal(stored.partner_id,u.PARTNER.id);
 assert.ok((await s.snapshot(u.PARTNER)).leads.some(l=>l.id===id));
 assert.ok((await s.snapshot(u.ADMIN)).notifications.some(n=>n.entity_id===id));
 for(const role of ['SALES','MANAGER']){const snap=await s.snapshot(u[role]);assert.equal(snap.leads.some(l=>l.id===id),false);assert.equal(snap.notifications.some(n=>n.entity_id===id),false);}
 for(const role of ['PARTNER','CUSTOMER','TECHNICAL','VERIFIER','FINANCE'])assert.equal((await s.snapshot(u[role])).notifications.some(n=>n.entity_id===id),false);
 await s.act(u.ADMIN,'lead.update',{id,status:'Assigned',assignedTo:u.SALES.id,version:stored.version});
 assert.equal((await s.snapshot(u.MANAGER)).leads.some(l=>l.id===id),false);
 assert.ok((await s.snapshot(u.SALES)).leads.some(l=>l.id===id));
 assert.equal((await s.snapshot(u.SALES)).notifications.filter(n=>n.entity_id===id).length,1);
 await assert.rejects(s.act(u.ADMIN,'lead.update',{id,status:'Assigned',assignedTo:u.SALES.id,version:stored.version}),e=>e.status===409);
 assert.equal((await s.snapshot(u.SALES)).notifications.filter(n=>n.entity_id===id).length,1,'Stale handoff sends no duplicate notification');
 await s.run("UPDATE users SET status='Suspended' WHERE role IN ('SALES','MANAGER')");
 await submitPublicEnquiry(db,publicEnquiry);
 await s.act(u.PARTNER,'lead.create',{...lead,mobile:'9876500001',email:'no-staff@example.test'});
 assert.equal((await s.all('SELECT * FROM leads')).length,3,'Intake does not depend on active sales staff');
 await s.run("UPDATE users SET status='Suspended' WHERE role='ADMIN'");
 await assert.rejects(submitPublicEnquiry(db,{...publicEnquiry,mobile:'9876500002'}),e=>e.status===503);
 await assert.rejects(s.act(u.PARTNER,'lead.create',{...lead,mobile:'9876500003',email:'no-admin@example.test'}),e=>e.status===503);
});
test('old website leads and their notifications stay private despite a legacy manager owner',async()=>{
 const {s,db,u}=await setup();
 await submitPublicEnquiry(db,publicEnquiry);const l=await s.one('SELECT * FROM leads WHERE mobile=?',publicEnquiry.mobile);
 assert.deepEqual((await s.all('SELECT user_id FROM notifications WHERE entity_id=?',l.id)).map(n=>n.user_id),[u.ADMIN.id]);
 await s.run('UPDATE leads SET owner_id=? WHERE id=?',u.MANAGER.id,l.id);
 for(const role of ['SALES','MANAGER']){
  await s.run('INSERT INTO notifications(id,user_id,message,entity_id,created_at) VALUES(?,?,?,?,?)',`old-${role}`,u[role].id,`New website enquiry from ${l.name}`,l.id,new Date().toISOString());
  const snap=await s.snapshot(u[role]);assert.equal(snap.leads.some(row=>row.id===l.id),false);assert.equal(snap.notifications.some(row=>row.entity_id===l.id),false);
  await assert.rejects(s.act(u[role],'project.create',{leadId:l.id}),e=>e.status===403);
 }
 const sales2=await s.user({userId:'sales2',email:'sales2@example.test',displayName:'Sales Two'});
 await s.act(u.ADMIN,'user.update',{id:sales2.id,role:'SALES',status:'Active'});
 await s.act(u.ADMIN,'lead.update',{id:l.id,status:'Assigned',assignedTo:u.SALES.id});
 await assert.rejects(s.act(u.SALES,'lead.update',{id:l.id,assignedTo:sales2.id}),e=>e.status===403);
 await s.act(u.ADMIN,'lead.update',{id:l.id,status:'Assigned',assignedTo:sales2.id});
 assert.equal((await s.snapshot(u.SALES)).leads.some(row=>row.id===l.id),false);
 assert.equal((await s.snapshot(u.SALES)).notifications.some(row=>row.entity_id===l.id),false);
 assert.ok((await s.snapshot({...sales2,role:'SALES'})).leads.some(row=>row.id===l.id));
 assert.equal((await s.snapshot(u.MANAGER)).leads.some(row=>row.id===l.id),false,'Legacy intake owner cannot regain access after assignment');
});

test('application tracking persists staff updates, protects roles and rejects stale changes',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 let p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const patch={id:projectId,version:p.version,stepId:'site_survey',status:'Completed',eventDate:'2026-01-01',reference:'REG-ACK-TEST',applicationNumber:'APP-TEST-001'};
 for(const role of ['PARTNER','CUSTOMER','TECHNICAL','VERIFIER','FINANCE'])await assert.rejects(s.act(u[role],'project.tracking',patch),e=>e.status===403);
 await s.act(u.SALES,'project.tracking',patch);
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(p.data.tracking.applicationNumber,'APP-TEST-001');assert.equal(p.data.tracking.steps.site_survey.status,'Completed');
 assert.equal(p.status,'Survey','Tracking does not override verified project completion');
 assert.ok(p.data.phases.every(phase=>phase.status==='Pending'));
 for(const role of ['ADMIN','PARTNER','CUSTOMER','SALES','MANAGER'])assert.equal((await s.snapshot(u[role])).projects.find(row=>row.id===projectId).data.tracking.applicationNumber,'APP-TEST-001');
 await assert.rejects(s.act(u.SALES,'project.tracking',patch),e=>e.status===409);
 assert.equal((await s.all("SELECT * FROM audit WHERE action='project.tracking'")).length,1);
 const other=await s.user({userId:'other-sales',email:'other-sales@example.test',displayName:'Other sales'});
 await s.act(u.ADMIN,'user.update',{id:other.id,role:'SALES',status:'Active'});
 await assert.rejects(s.act({...other,role:'SALES'},'project.tracking',{...patch,version:p.version}),e=>e.status===403);
 await s.act(u.MANAGER,'project.tracking',{id:projectId,version:p.version,stepId:'quotation',status:'In Progress',eventDate:'2026-01-02',note:'Application submitted'});
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.MANAGER,'project.tracking',{id:projectId,version:p.version,stepId:'quotation',status:'Hold / Rejected',eventDate:'2026-01-03',note:'Customer requested revised pricing',updatedBy:'Forged name',updatedById:'forged'});
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(p.data.tracking.steps.quotation.updatedById,u.MANAGER.id);
 assert.equal(p.data.tracking.steps.quotation.updatedBy,u.MANAGER.name);
 assert.equal(p.data.tracking.steps.quotation.history.length,2);
 assert.equal(p.data.tracking.steps.quotation.history[0].status,'In Progress');
 assert.equal((await s.snapshot(u.PARTNER)).projects.find(row=>row.id===projectId).data.tracking.steps.quotation.note,'Customer requested revised pricing');
 await assert.rejects(s.act(u.MANAGER,'project.tracking',{id:projectId,version:p.version,stepId:'order_confirmation',status:'Completed',eventDate:'2026-01-04',note:'Cannot skip hold',role:'ADMIN'}),/earlier tracking stages/);
 await s.run("UPDATE projects SET status='Completed' WHERE id=?",projectId);
 await s.act(u.ADMIN,'project.tracking',{id:projectId,version:p.version,applicationNumber:'APP-TEST-CORRECTED'});
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);assert.equal(p.status,'Completed');
 await s.run("UPDATE projects SET status='Cancelled' WHERE id=?",projectId);
 await assert.rejects(s.act(u.ADMIN,'project.tracking',{id:projectId,version:p.version,applicationNumber:'CANCELLED'}),/read-only/);
});

test('quotation terms and GST are computed server-side, resisting staff and admin payload overrides',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const productId=await s.act(u.ADMIN,'product.create',{name:'Panel',brand:'Test',category:'Solar panel',capacity:1,price:100,taxRate:5,system:'On-grid',warranty:'Test'});
 const values={projectId,items:[{productId,quantity:1}],validUntil:'2099-12-31',terms:'Injected staff terms',taxMode:'IGST'};
 const id=await s.act(u.SALES,'quote.create',values);
 const q=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.equal(q.data.terms,'Company-approved terms');assert.equal(q.data.taxMode,'CGST_SGST');assert.equal(q.data.placeOfSupply,'Rajasthan');
 await assert.rejects(s.act(u.SALES,'settings',{...DEFAULT_SETTINGS,quotationTerms:'Tampered'}),/permission/);
 await assert.rejects(s.act(u.PARTNER,'quote.create',values),/permission/);
 await s.act(u.ADMIN,'settings',{...DEFAULT_SETTINGS,state:'Odisha',quotationTerms:'Updated admin terms'});
 const next=await s.act(u.ADMIN,'quote.create',{...values,terms:'Per-quote override',taxMode:'CGST_SGST'});
 const nextQuote=await s.one('SELECT * FROM records WHERE id=?',next);
 assert.equal(nextQuote.data.terms,'Updated admin terms');assert.equal(nextQuote.data.taxMode,'IGST');
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).data.terms,'Company-approved terms');
 await s.act(u.ADMIN,'settings',{...DEFAULT_SETTINGS,state:''});
 await assert.rejects(s.act(u.ADMIN,'quote.create',values),/company state/);
});

test('quotation links require publication and project access, omit internal fields, expire and revoke',async()=>{
 const {createQuotationShare,getSharedQuotation,revokeQuotationShares}=await import('../lib/quotation-sharing.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const productId=await s.act(u.ADMIN,'product.create',{name:'Panel',brand:'Test',category:'Solar panel',capacity:1,price:100,taxRate:5,system:'On-grid',warranty:'Test'});
 const id=await s.act(u.SALES,'quote.create',{projectId,items:[{productId,quantity:1}],validUntil:'2099-12-31'});
 await assert.rejects(createQuotationShare(db,u.SALES,id),/approve and publish/);
 await s.act(u.ADMIN,'record.update',{id,status:'Approved'});
 await assert.rejects(createQuotationShare(db,u.ADMIN,id),/approve and publish/);
 await s.act(u.ADMIN,'record.update',{id,status:'Sent',note:'Private approval note'});
 const stranger={...u.SALES,id:'unassigned-sales'};
 await assert.rejects(createQuotationShare(db,stranger,id),/not assigned/);
 await assert.rejects(createQuotationShare(db,u.CUSTOMER,id),/permission/);
 const now=Date.now();const share=await createQuotationShare(db,u.SALES,id,now);const token=share.path.split('/').pop();
 const publicQuote=await getSharedQuotation(db,token,now);
 assert.equal(publicQuote.id,id);assert.equal(publicQuote.data.terms,'Company-approved terms');
 assert.equal(publicQuote.project_id,undefined);assert.equal(publicQuote.owner_id,undefined);assert.equal(publicQuote.data.remarks,undefined);
 assert.equal(JSON.stringify(publicQuote).includes('Private approval note'),false);
 assert.equal(JSON.stringify((await s.all('SELECT * FROM settings'))).includes(token),false);
 assert.equal(await getSharedQuotation(db,token,share.expiresAt),null);
 assert.equal(await getSharedQuotation(db,'a'.repeat(64)),null);
 assert.equal(await getSharedQuotation(db,'malformed'),null);
 await assert.rejects(revokeQuotationShares(db,u.SALES,id),/permission/);
 await revokeQuotationShares(db,u.ADMIN,id);assert.equal(await getSharedQuotation(db,token),null);
 const second=await createQuotationShare(db,u.PARTNER,id);
 await s.act(u.CUSTOMER,'record.update',{id,status:'Rejected',note:'Needs revision'});
 assert.equal(await getSharedQuotation(db,second.path.split('/').pop()),null);
});

test('inline installation statuses save history, enforce order and preserve completion checks', async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 const phase=async(index,status,evidence='')=>{const p=await get();return s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase:index,phaseStatus:status,evidence});};
 await phase(0,'Processing');let p=await get();assert.equal(p.data.phases[0].status,'Processing');assert.equal(p.status,'Installation');
 await assert.rejects(phase(1,'Processing'),/previous installation phase/);
 await phase(0,'Completed');await phase(1,'Processing');
 await assert.rejects(phase(0,'Pending'),/Reset later installation phases/);
 await phase(1,'Pending');await phase(0,'Pending');
 assert.deepEqual((await get()).data.phases[0].history.map(entry=>entry.status),['Processing','Completed','Pending']);
 for(let i=0;i<6;i++)await phase(i,'Completed');
 await assert.rejects(phase(6,'Completed'),/customer acknowledgement/);
 p=await get();await assert.rejects(s.act(u.TECHNICAL,'project.update',{id:projectId,version:p.version,phase:6,phaseStatus:'Completed',evidence:'Report'}),e=>e.status===403);
 await phase(6,'Completed','Customer signed HANDOVER-1');
 p=await get();assert.equal(p.data.handover,true);assert.equal(p.data.handoverEvidence,'Customer signed HANDOVER-1');
 await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,status:'Completed'}),/survey/);
 await phase(6,'Pending');assert.equal((await get()).data.handover,false);
});

test('quick tracking records the India date and employee without requiring another form',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const quick=async(stepId,status)=>{const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);return s.act(u.SALES,'project.tracking',{id:projectId,version:p.version,stepId,status,quick:true,eventDate:'2000-01-01',updatedBy:'Forged'});};
 await quick('site_survey','In Progress');await quick('site_survey','Completed');
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);const step=p.data.tracking.steps.site_survey;
 assert.equal(step.updatedBy,'SALES');assert.equal(step.eventDate,new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}));assert.equal(step.note,'');assert.equal(step.history.length,2);
 await assert.rejects(quick('registration','Completed'),/earlier tracking stages/);
 await quick('quotation','Completed');await quick('order_confirmation','Completed');await quick('registration','Completed');
 await assert.rejects(quick('installation','Completed'),/installation phases/);
});

test('inline approval saves one real approval with reference, history and stale-update protection',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const first={id:projectId,version:p.version,name:'Bank approval',status:'Processing'};
 for(const role of ['CUSTOMER','PARTNER','SALES','TECHNICAL','VERIFIER','FINANCE'])await assert.rejects(s.act(u[role],'project.approval',first),e=>e.status===403);
 const id=await s.act(u.MANAGER,'project.approval',first);
 await assert.rejects(s.act(u.MANAGER,'project.approval',first),e=>e.status===409);
 const fresh=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.MANAGER,'project.approval',{...first,version:fresh.version,status:'Approved'}),/approval reference/);
 await s.act(u.MANAGER,'project.approval',{...first,version:fresh.version,status:'Approved',reference:'BANK-ACK-1'});
 const approval=await s.one('SELECT * FROM records WHERE id=?',id);assert.equal(approval.status,'Approved');assert.equal(approval.data.reference,'BANK-ACK-1');assert.equal(approval.data.history.length,2);
 assert.equal((await s.all("SELECT * FROM records WHERE project_id=? AND kind='approval'",projectId)).length,1);
 const current=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.MANAGER,'project.approval',{...first,version:current.version,name:'Invented approval'}),/required project approval/);
 await s.act(u.MANAGER,'project.update',{id:projectId,version:current.version,status:'Cancelled',note:'Cancelled by customer'});
 const cancelled=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.MANAGER,'project.approval',{...first,version:cancelled.version}),/read-only/);
});

test('uploaded documents can move between pending, processing and completed with reviewer permissions',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.upload(u.MANAGER,{projectId,documentType:'Electricity bill',name:'bill.pdf',mime:'application/pdf',size:20,key:'bill-key'});
 await assert.rejects(s.act(u.MANAGER,'record.update',{id,status:'Verified'}),e=>e.status===403);
 for(const status of ['Under Review','Verified','Pending']){const r=await s.one('SELECT * FROM records WHERE id=?',id);await s.act(u.VERIFIER,'record.update',{id,version:r.version,status});assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,status);}
});

test('customer profile stays editable in every lead status without changing workflow or ownership',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 const originalProject=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 for(const status of ['New','Assigned','Contacted','Interested','Qualified','Site Survey','Quotation','Converted','Follow-up Required','On Hold','Lost','Rejected','Duplicate','Cancelled']){
  await s.run('UPDATE leads SET status=? WHERE id=?',status,leadId);
  const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
  await s.act(u.SALES,'lead.profile',{id:leadId,version:before.version,name:`Customer ${status}`,address:'Updated installation address',status:'New',assignedTo:u.ADMIN.id,partner_id:null,capacity:99,qualificationRequired:false});
  const after=await s.one('SELECT * FROM leads WHERE id=?',leadId);
  assert.equal(after.status,status);assert.equal(after.assigned_to,before.assigned_to);assert.equal(after.partner_id,before.partner_id);assert.equal(after.owner_id,before.owner_id);
  assert.equal(after.data.capacity,before.data.capacity);assert.equal(after.data.name,after.name);assert.equal(after.version,before.version+1);
  const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
  assert.equal(project.data.name,after.name);assert.equal(project.data.address,'Updated installation address');
  assert.equal(project.status,originalProject.status);assert.deepEqual(project.data.phases,originalProject.data.phases);
 }
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.profile'",leadId)).length,14);
});

test('profile corrections preserve quote snapshots and customer account access and reject stale saves',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 const oldQuote=await s.createRecord(u.ADMIN,'quote',projectId,'Draft',{customer:lead.name,customerDetails:{name:lead.name,email:lead.email}});
 const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.MANAGER,'lead.profile',{id:leadId,version:before.version,name:'Corrected Customer',mobile:'9876543222',email:'  corrected@example.test  ',city:'Udaipur',state:'Rajasthan',pin:'313001'});
 const after=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 assert.equal(after.customer_email,'corrected@example.test');assert.equal(after.data.email,after.customer_email);assert.equal(after.mobile,'9876543222');assert.equal(after.data.mobile,after.mobile);
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',oldQuote)).data.customer,lead.name);
 assert.ok((await s.snapshot(u.CUSTOMER)).leads.some(item=>item.id===leadId));
 const other=await s.user({userId:'corrected-contact',email:'corrected@example.test',displayName:'Different account'});
 await assert.rejects(s.access(other,projectId),e=>e.status===403);
 const savedProject=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.MANAGER,'lead.profile',{id:leadId,version:before.version,name:'Stale edit'}),e=>e.status===409);
 assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),savedProject);
});

test('customer profile enforces assignment, field validation and duplicate contact checks',async()=>{
 const {s,u}=await setup();const {leadId}=await createProject(s,u);
 const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 const patch={id:leadId,version:before.version,name:'Updated customer'};
 for(const role of ['CUSTOMER','PARTNER','TECHNICAL','VERIFIER','FINANCE'])await assert.rejects(s.act(u[role],'lead.profile',patch),e=>e.status===403);
 await assert.rejects(s.act({...u.SALES,id:'unassigned-sales'},'lead.profile',patch),e=>e.status===403);
 for(const values of [{mobile:'123'},{email:'invalid'},{pin:'123'},{name:''},{monthlyBill:-1},{address:''}])await assert.rejects(s.act(u.ADMIN,'lead.profile',{...patch,...values}));
 await s.act(u.ADMIN,'lead.create',{...lead,name:'Other customer',mobile:'9876543333',email:'other@example.test'});
 for(const values of [{mobile:'9876543333'},{email:'other@example.test'}])await assert.rejects(s.act(u.ADMIN,'lead.profile',{...patch,...values}),e=>e.status===409);
 assert.deepEqual(await s.one('SELECT * FROM leads WHERE id=?',leadId),before);
});

test('editing a website contact does not require missing survey details or qualify the lead',async()=>{
 const {s,db,u}=await setup();await submitPublicEnquiry(db,{...publicEnquiry,email:'',pin:''});
 const intake=await s.one('SELECT * FROM leads WHERE mobile=?',publicEnquiry.mobile);
 await s.act(u.ADMIN,'lead.update',{id:intake.id,status:'Assigned',assignedTo:u.SALES.id});
 const before=await s.one('SELECT * FROM leads WHERE id=?',intake.id);
 await s.act(u.SALES,'lead.profile',{id:before.id,version:before.version,name:'Corrected website name',email:'',address:'',state:'',pin:''});
 const after=await s.one('SELECT * FROM leads WHERE id=?',before.id);
 assert.equal(after.name,'Corrected website name');assert.equal(after.customer_email,'');assert.equal(after.data.qualificationRequired,true);assert.equal(after.data.capacity,null);
 await assert.rejects(s.act(u.SALES,'project.create',{leadId:before.id}),/Confirm site details/);
});

test('new lead edits save every intake field and conversion uses the updated requirements',async()=>{
 const {s,u}=await setup();
 const id=await s.act(u.SALES,'lead.create',lead);
 const before=await s.one('SELECT * FROM leads WHERE id=?',id);
 const changes={name:'Updated customer',mobile:'9876543222',email:'updated@example.test',customerBillNumber:'00123',applicationNumber:'APP-42',capacity:'5.5',monthlyBill:'3200',roofArea:'700',property:'Commercial',system:'Hybrid',address:'42 New Road',city:'Udaipur',state:'Rajasthan',pin:'313001',finance:'Cash',remarks:'Updated payment preference and site'};
 await s.act(u.SALES,'lead.edit',{...changes,id,version:before.version,status:'Converted',owner_id:u.ADMIN.id,assignedTo:u.ADMIN.id,qualificationRequired:false});
 const saved=await s.one('SELECT * FROM leads WHERE id=?',id);
 for(const [key,value] of Object.entries(changes))assert.equal(saved.data[key],['capacity','monthlyBill','roofArea'].includes(key)?Number(value):value);
 assert.equal(saved.name,changes.name);assert.equal(saved.mobile,changes.mobile);assert.equal(saved.customer_email,changes.email);
 assert.equal(saved.owner_id,before.owner_id);assert.equal(saved.assigned_to,before.assigned_to);assert.equal(saved.status,'New');assert.equal(saved.version,before.version+1);
 assert.match(saved.data.activities.at(-1).note,/capacity/);assert.match(saved.data.activities.at(-1).note,/finance/);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.edit'",id)).length,1);
 await assert.rejects(s.act(u.SALES,'lead.edit',{id,version:before.version,name:'Stale edit'}),error=>error.status===409);
 const projectId=await s.act(u.SALES,'project.create',{leadId:id});
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(project.data.name,changes.name);assert.equal(project.data.capacity,5.5);assert.equal(project.data.system,'Hybrid');assert.equal(project.data.finance,'Cash');assert.deepEqual(project.data.requiredApprovals,[]);
 await assert.rejects(s.act(u.SALES,'lead.edit',{id,version:saved.version+1,finance:'Finance'}),/has a project/);
 assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),project);
});

test('lead edits validate requirements and preserve access and duplicate-contact restrictions',async()=>{
 const {s,u}=await setup();const id=await s.act(u.SALES,'lead.create',lead);
 const before=await s.one('SELECT * FROM leads WHERE id=?',id),patch={id,version:before.version};
 for(const role of ['CUSTOMER','PARTNER','TECHNICAL','VERIFIER','FINANCE'])await assert.rejects(s.act(u[role],'lead.edit',{...patch,finance:'Cash'}),error=>error.status===403);
 await assert.rejects(s.act({...u.SALES,id:'unassigned'},'lead.edit',{...patch,finance:'Cash'}),error=>error.status===403);
 for(const values of [{capacity:0},{capacity:''},{capacity:10001},{system:'Other'},{finance:'Other'},{finance:''},{name:''},{mobile:'123'},{email:'invalid'},{monthlyBill:-1},{roofArea:-1}])await assert.rejects(s.act(u.SALES,'lead.edit',{...patch,...values}));
 await s.act(u.ADMIN,'lead.create',{...lead,mobile:'9876543333',email:'other@example.test'});
 for(const values of [{mobile:'9876543333'},{email:'other@example.test'}])await assert.rejects(s.act(u.SALES,'lead.edit',{...patch,...values}),error=>error.status===409);
 assert.deepEqual(await s.one('SELECT * FROM leads WHERE id=?',id),before);
 await s.act(u.SALES,'lead.edit',{...patch,finance:'Cash'});
 const cash=await s.one('SELECT * FROM leads WHERE id=?',id);
 await s.act(u.SALES,'lead.edit',{id,version:cash.version,finance:'Finance'});
 const projectId=await s.act(u.SALES,'project.create',{leadId:id});
 assert.deepEqual((await s.one('SELECT * FROM projects WHERE id=?',projectId)).data.requiredApprovals,['Bank approval']);
});

test('lead edits keep unconfirmed website requirements optional and allow returned leads to change',async()=>{
 const {s,db,u}=await setup();await submitPublicEnquiry(db,{...publicEnquiry,email:'',pin:''});
 const intake=await s.one('SELECT * FROM leads WHERE mobile=?',publicEnquiry.mobile);
 await s.act(u.ADMIN,'lead.update',{id:intake.id,status:'Assigned',assignedTo:u.SALES.id});
 const before=await s.one('SELECT * FROM leads WHERE id=?',intake.id);
 await s.act(u.SALES,'lead.edit',{id:before.id,version:before.version,name:'Corrected website name',capacity:'',system:'',finance:''});
 const after=await s.one('SELECT * FROM leads WHERE id=?',before.id);
 assert.equal(after.data.capacity,null);assert.equal(after.data.system,'To be confirmed');assert.equal(after.data.finance,'To be confirmed');assert.equal(after.data.qualificationRequired,true);
 await assert.rejects(s.act(u.SALES,'project.create',{leadId:before.id}),/Confirm site details/);
 const {leadId,projectId}=await createProject(s,u);
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 const returned=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.SALES,'lead.edit',{id:leadId,version:returned.version,capacity:7,system:'Off-grid',finance:'Cash'});
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).data.capacity,7);
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).data.capacity,project.data.capacity);
});

test('customer bill and application numbers save as text and carry into the converted project',async()=>{
 const {s,u}=await setup();
 const leadId=await s.act(u.ADMIN,'lead.create',{...lead,customerBillNumber:' 0012/BILL-9 ',applicationNumber:' 0007/APP-5 '});
 const saved=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 assert.equal(saved.data.customerBillNumber,'0012/BILL-9');assert.equal(saved.data.applicationNumber,'0007/APP-5');
 const projectId=await s.act(u.ADMIN,'project.create',{leadId});
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(project.data.customerBillNumber,'0012/BILL-9');assert.equal(project.data.tracking.applicationNumber,'0007/APP-5');
});

test('profile and tracking application numbers stay synchronized without replacing stage history',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 let project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.tracking',{id:projectId,version:project.version,stepId:'site_survey',status:'Completed',eventDate:'2026-01-01',note:'Survey recorded'});
 const before=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 let customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.SALES,'lead.profile',{id:leadId,version:customer.version,customerBillNumber:'00012345',applicationNumber:'APP-NEW'});
 project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(project.data.customerBillNumber,'00012345');assert.equal(project.data.tracking.applicationNumber,'APP-NEW');assert.deepEqual(project.data.tracking.steps,before.data.tracking.steps);
 customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.MANAGER,'project.tracking',{id:projectId,version:project.version,applicationNumber:'APP-CORRECTED'});
 let updated=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 assert.equal(updated.data.applicationNumber,'APP-CORRECTED');assert.equal(updated.version,customer.version+1);
 await assert.rejects(s.act(u.SALES,'lead.profile',{id:leadId,version:customer.version,applicationNumber:'STALE'}),e=>e.status===409);
 await s.act(u.SALES,'lead.profile',{id:leadId,version:updated.version,remarks:'Contact confirmed'});
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).data.tracking.applicationNumber,'APP-CORRECTED');
 updated=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await assert.rejects(s.act(u.SALES,'lead.profile',{id:leadId,version:updated.version,customerBillNumber:'1'.repeat(101)}));
 await s.act(u.SALES,'lead.profile',{id:leadId,version:updated.version,customerBillNumber:'',applicationNumber:''});
 project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(project.data.customerBillNumber,'');assert.equal(project.data.tracking.applicationNumber,'');assert.deepEqual(project.data.tracking.steps,before.data.tracking.steps);
});

test('bank approval Cash updates payment preference, keeps other approvals and can return to finance',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 await s.act(u.MANAGER,'project.update',{id:projectId,requiredApprovals:['Bank approval','DISCOM approval']});
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 let project=await get();
 const id=await s.act(u.MANAGER,'project.approval',{id:projectId,version:project.version,name:'Bank approval',status:'Approved',reference:'BANK-001'});
 project=await get();const version=project.version;
 await s.act(u.MANAGER,'project.approval',{id:projectId,version,name:'Bank approval',status:'Cash'});
 project=await get();assert.equal(project.data.finance,'Cash');assert.deepEqual(project.data.requiredApprovals,['DISCOM approval']);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).data.finance,'Cash');
 let approval=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.equal(approval.status,'Cash');assert.equal(approval.data.reference,'BANK-001');assert.deepEqual(approval.data.history.map(entry=>entry.status),['Approved','Cash']);
 assert.equal((await s.all("SELECT * FROM records WHERE project_id=? AND kind='payment'",projectId)).length,0);
 await assert.rejects(s.act(u.MANAGER,'project.approval',{id:projectId,version,name:'Bank approval',status:'Processing'}),e=>e.status===409);
 await s.act(u.MANAGER,'project.approval',{id:projectId,version:project.version,name:'Bank approval',status:'Processing'});
 project=await get();assert.equal(project.data.finance,'Finance');assert.deepEqual(project.data.requiredApprovals,['DISCOM approval','Bank approval']);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).data.finance,'Finance');
 await assert.rejects(s.act(u.MANAGER,'project.approval',{id:projectId,version:project.version,name:'Bank approval',status:'Approved'}),/approval reference/);
 await assert.rejects(s.act(u.MANAGER,'project.approval',{id:projectId,version:project.version,name:'DISCOM approval',status:'Cash'}),/only available for bank approval/);
});

test('Cash needs no approval reference and respects permissions and read-only projects',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 let p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const patch={id:projectId,version:p.version,name:'Bank approval',status:'Cash'};
 for(const role of ['SALES','CUSTOMER','PARTNER','TECHNICAL','VERIFIER','FINANCE'])await assert.rejects(s.act(u[role],'project.approval',patch),e=>e.status===403);
 await s.act(u.ADMIN,'project.approval',patch);
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(p.data.finance,'Cash');assert.deepEqual(p.data.requiredApprovals,[]);
 await s.act(u.ADMIN,'project.approval',{...patch,version:p.version,status:'Submitted'});
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(p.data.finance,'Finance');assert.deepEqual(p.data.requiredApprovals,['Bank approval']);
 await s.act(u.ADMIN,'project.update',{id:projectId,version:p.version,status:'Cancelled',note:'Customer cancelled'});
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.ADMIN,'project.approval',{...patch,version:p.version}),/read-only/);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).data.finance,'Finance');
});

test('legacy quality phase is preserved but no longer blocks handover, tracking or completion',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);await completeProject(s,u,projectId);
 let p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const legacyQuality={name:'Quality inspection',status:'Pending',evidence:'Old inspection record',history:[{status:'Processing',by:'previous-reviewer'}]};
 const phases=[...p.data.phases.slice(0,6),legacyQuality,{...p.data.phases[6],status:'Pending'}];
 await s.run('UPDATE projects SET status=?,data=? WHERE id=?','Installation',JSON.stringify({...p.data,phases,quality:'Failed',handover:false,handoverEvidence:''}),projectId);
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase:7,phaseStatus:'Processing'});
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase:7,phaseStatus:'Completed'}),/customer acknowledgement/);
 await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase:7,phaseStatus:'Completed',evidence:'Customer signed handover'});
 for(const stepId of ['site_survey','quotation','order_confirmation','registration','installation']){
  p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
  await s.act(u.SALES,'project.tracking',{id:projectId,version:p.version,stepId,status:'Completed',quick:true});
 }
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.deepEqual(p.data.phases[6],legacyQuality);assert.equal(p.data.phases[7].status,'Completed');
 await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,status:'Completed'});
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).status,'Completed');
});

test('new projects and legacy company settings use seven installation phases',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(p.data.phases.length,7);assert.equal(p.data.phases[6].name,'Customer handover');assert.ok(!p.data.phases.some(phase=>phase.name==='Quality inspection'));
 const legacySettings={...DEFAULT_SETTINGS,phases:[...PHASES.slice(0,6),'Quality inspection',PHASES[6]]};
 await s.run("UPDATE settings SET data=? WHERE key='company'",JSON.stringify(legacySettings));
 assert.deepEqual((await s.settings()).phases,PHASES);
 await s.act(u.ADMIN,'settings',legacySettings);assert.deepEqual((await s.settings()).phases,PHASES);
});

test('Subsidy tracks pending, processing and completed without changing saved installation phases',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 let p=await get();
 await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,subsidyStatus:'Processing'}),/previous installation phases/);
 for(let phase=0;phase<6;phase++)await s.act(u.TECHNICAL,'project.update',{id:projectId,phase,phaseStatus:'Completed'});
 p=await get();const originalPhases=structuredClone(p.data.phases);
 for(const subsidyStatus of ['Processing','Completed','Pending']){
  p=await get();await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,subsidyStatus,subsidyNote:'SUB-001'});
  const saved=await get();assert.equal(saved.data.subsidy.status,subsidyStatus);assert.equal(saved.data.subsidy.note,'SUB-001');assert.equal(saved.data.subsidy.updatedBy,'MANAGER');assert.deepEqual(saved.data.phases,originalPhases);
 }
 p=await get();assert.deepEqual(p.data.subsidy.history.map(entry=>entry.status),['Processing','Completed','Pending']);
 await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,version:p.version-1,subsidyStatus:'Completed'}),e=>e.status===409);
 await assert.rejects(s.act(u.CUSTOMER,'project.update',{id:projectId,version:p.version,subsidyStatus:'Completed'}),e=>e.status===403);
 await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,subsidyStatus:'Approved'}));
 const logs=await s.all("SELECT * FROM audit WHERE entity_id=? AND action='project.update'",projectId);
 assert.equal(logs.filter(log=>JSON.parse(log.detail).subsidyStatus).length,3);
});

test('Subsidy works on legacy projects with a hidden quality phase and an existing handover',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 let p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const phases=p.data.phases.map(phase=>({...phase,status:'Completed',evidence:'Original saved evidence'}));
 phases.splice(6,0,{name:'Quality inspection',status:'Pending'});
 await s.run('UPDATE projects SET data=? WHERE id=?',JSON.stringify({...p.data,phases,handover:true,handoverEvidence:'Original customer signature'}),projectId);
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,subsidyStatus:'Processing'});
 const saved=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.deepEqual(saved.data.phases,phases);assert.equal(saved.data.handoverEvidence,'Original customer signature');assert.equal(saved.data.subsidy.status,'Processing');
});

test('Documentation reviews required uploads together and preserves files and unrelated records',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const update=async(status,documents)=>{const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);return s.act(u.VERIFIER,'project.documentation',{id:projectId,version:p.version,status,documents});};
 await update('Processing',[]);
 await assert.rejects(update('Completed',[]),/Upload all required documents/);
 const ids=[];for(const documentType of DEFAULT_SETTINGS.requiredDocuments)ids.push(await s.upload(u.CUSTOMER,{projectId,documentType,name:'file.pdf',mime:'application/pdf',size:30,key:`private-${documentType}`}));
 const unrelated=await s.upload(u.MANAGER,{projectId,documentType:'Payment evidence',name:'payment.pdf',mime:'application/pdf',size:30,key:'payment-key'});
 const snapshots=await Promise.all(ids.map(id=>s.one('SELECT * FROM records WHERE id=?',id)));
 await update('Completed',snapshots.map(record=>({id:record.id,version:record.version})));
 for(const original of snapshots){const saved=await s.one('SELECT * FROM records WHERE id=?',original.id);assert.equal(saved.status,'Verified');assert.equal(saved.data.fileKey,original.data.fileKey);assert.equal(saved.data.review.by,u.VERIFIER.id);}
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',unrelated)).status,'Submitted');
 let p=await s.one('SELECT * FROM projects WHERE id=?',projectId);assert.equal(p.data.documentation.status,'Completed');assert.deepEqual(p.data.documentation.history.map(entry=>entry.status),['Processing','Completed']);
 const latest=await Promise.all(ids.map(id=>s.one('SELECT * FROM records WHERE id=?',id)));
 await update('Pending',latest.map(record=>({id:record.id,version:record.version})));
 for(const id of ids)assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Pending');
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);assert.equal(p.data.documentation.status,'Pending');
});

test('Documentation rejects stale document reviews without partially updating other files',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const ids=[];for(const documentType of DEFAULT_SETTINGS.requiredDocuments)ids.push(await s.upload(u.CUSTOMER,{projectId,documentType,name:'file.pdf',mime:'application/pdf',size:30,key:'private-file'}));
 const originals=await Promise.all(ids.map(id=>s.one('SELECT * FROM records WHERE id=?',id)));
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const patch={id:projectId,version:p.version,status:'Completed',documents:originals.map(record=>({id:record.id,version:record.version}))};
 for(const role of ['CUSTOMER','PARTNER','MANAGER','TECHNICAL','SALES','FINANCE'])await assert.rejects(s.act(u[role],'project.documentation',patch),e=>e.status===403);
 await s.act(u.VERIFIER,'record.update',{id:ids[0],version:originals[0].version,status:'Rejected',note:'Unreadable file'});
 await assert.rejects(s.act(u.VERIFIER,'project.documentation',patch),e=>e.status===409);
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',ids[0])).status,'Rejected');assert.equal((await s.one('SELECT * FROM records WHERE id=?',ids[1])).status,'Submitted');
 assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),p);
});

test('Documentation completion follows the latest uploaded file instead of an older verified copy',async()=>{
 const {requiredProjectDocuments,documentationStatus}=await import('../lib/documentation.mjs');
 const {s,u}=await setup();const {projectId}=await createProject(s,u);await completeProject(s,u,projectId);
 let p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.run('UPDATE projects SET status=? WHERE id=?','Installation',projectId);
 const name=DEFAULT_SETTINGS.requiredDocuments[0];
 const id=await s.upload(u.CUSTOMER,{projectId,documentType:name,name:'replacement.pdf',mime:'application/pdf',size:30,key:'replacement-key'});
 await s.run('UPDATE records SET created_at=? WHERE id=?','2099-01-01T00:00:00.000Z',id);
 const records=await s.all('SELECT * FROM records WHERE project_id=?',projectId);
 assert.equal(documentationStatus(requiredProjectDocuments(DEFAULT_SETTINGS.requiredDocuments,records),{status:'Completed'}),'Pending');
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,status:'Completed'}),/Verify the required document/);
});

test('project home status follows timeline saves, document reviews and approval changes',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 const progress=async(role='ADMIN')=>(await s.snapshot(u[role])).projects.find(project=>project.id===projectId).progress;
 const track=async(stepId,status)=>{const p=await get();await s.act(u.ADMIN,'project.tracking',{id:projectId,version:p.version,stepId,status,quick:true});};
 assert.equal((await progress()).text,'Site Survey · Pending');
 await track('site_survey','In Progress');assert.equal((await progress()).text,'Site Survey · Processing');
 await track('site_survey','Completed');assert.equal((await progress()).text,'Quotation · Pending');
 await track('quotation','Completed');await track('order_confirmation','Completed');assert.equal((await progress()).text,'Documentation · Pending');
 let p=await get();await s.act(u.VERIFIER,'project.documentation',{id:projectId,version:p.version,status:'Processing',documents:[]});
 assert.equal((await progress()).text,'Documentation · Processing');
 const documents=[];for(const documentType of DEFAULT_SETTINGS.requiredDocuments){const id=await s.upload(u.CUSTOMER,{projectId,documentType,name:'file.pdf',mime:'application/pdf',size:30,key:'test-private'});documents.push({id,version:1});}
 p=await get();await s.act(u.VERIFIER,'project.documentation',{id:projectId,version:p.version,status:'Completed',documents});
 assert.equal((await progress()).text,'Customer Registration · Pending');
 await track('registration','Completed');assert.equal((await progress()).text,'Bank approval · Pending');
 p=await get();await s.act(u.MANAGER,'project.approval',{id:projectId,version:p.version,name:'Bank approval',status:'Cash'});
 assert.equal((await progress()).text,'Site preparation · Pending');
 for(let phase=0;phase<6;phase++){p=await get();await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase,phaseStatus:'Completed'});}
 assert.equal((await progress()).text,'Material Dispatch · Pending');
 p=await get();await s.act(u.MANAGER,'project.materials',{id:projectId,version:p.version,itemId:'solar_panel',checked:true,status:'Completed'});
 assert.equal((await progress()).text,'Subsidy · Pending');
 p=await get();await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,subsidyStatus:'Processing'});
 assert.equal((await progress()).text,'Subsidy · Processing');
 assert.equal((await progress('PARTNER')).text,'Subsidy · Processing');
 p=await get();await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,subsidyStatus:'Completed'});
 assert.equal((await progress()).text,'Customer handover · Pending');
 p=await get();await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase:6,phaseStatus:'Completed',evidence:'Customer signature'});
 assert.equal((await progress()).label,'Ready to complete');assert.equal((await get()).status,'Installation');
});

test('retired application installation status cannot block edits to the shared installation timeline',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 let p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const legacy={status:'Completed',eventDate:'2026-01-01',reference:'OLD-INSTALLATION',updatedBy:'Previous team'};
 await s.run('UPDATE projects SET data=? WHERE id=?',JSON.stringify({...p.data,tracking:{workflowVersion:2,steps:{installation:legacy}}}),projectId);
 await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase:0,phaseStatus:'Processing',evidence:'Current work in progress'});
 p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(p.data.phases[0].status,'Processing');assert.deepEqual(p.data.tracking.steps.installation,legacy);
 const snapshot=await s.snapshot(u.ADMIN);
 assert.equal(snapshot.projects.find(project=>project.id===projectId).progress.text,'Site preparation · Processing');
});


test('admin can delete and restore a project without losing its lead, timeline or documents',async()=>{
 const {s,u}=await setup();const {projectId,leadId}=await createProject(s,u);
 const docId=await s.upload(u.CUSTOMER,{projectId,documentType:'Electricity bill',name:'bill.pdf',mime:'application/pdf',size:10,key:'retained-document'});
 const before=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const documentBefore=await s.one('SELECT * FROM records WHERE id=?',docId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:before.version});
 for(const user of Object.values(u)){
  const snapshot=await s.snapshot(user);
  assert.equal(snapshot.projects.some(p=>p.id===projectId),false);
  assert.equal(snapshot.records.some(r=>r.project_id===projectId),false);
  assert.equal(snapshot.deletedProjects.length,user.role==='ADMIN'?1:0);
  await assert.rejects(s.access(user,projectId),/Project not found/);
 }
 const deleted=(await s.snapshot(u.ADMIN)).deletedProjects[0];
 assert.equal(deleted.data.deletedBy,u.ADMIN.id);
 assert.ok(deleted.data.deletedAt);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).status,'Project Back');
 assert.deepEqual(await s.one('SELECT * FROM records WHERE id=?',docId),documentBefore);
 await assert.rejects(s.fileAccess(u.CUSTOMER,docId),/Project not found/);
 await assert.rejects(s.act(u.ADMIN,'project.update',{id:projectId,status:'Installation'}),/Project not found/);
 await s.act(u.ADMIN,'project.restore',{id:projectId,version:deleted.version});
 const restored=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const {deletionChangeId,...restoredData}=restored.data;
 assert.ok(deletionChangeId);assert.deepEqual(restoredData,before.data);
 assert.equal(restored.status,before.status);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).status,'Converted');
 assert.equal((await s.snapshot(u.ADMIN)).deletedProjects.length,0);
 assert.equal((await s.snapshot(u.CUSTOMER)).projects[0].id,projectId);
 assert.equal((await s.fileAccess(u.CUSTOMER,docId)).data.fileKey,'retained-document');
 const audit=await s.all("SELECT * FROM audit WHERE entity_id=? AND action IN ('project.delete','project.restore')",projectId);
 assert.deepEqual(audit.map(a=>a.action).sort(),['project.delete','project.restore']);
});

test('project deletion and restoration require admin and the current version',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 for(const user of Object.values(u).filter(user=>user.role!=='ADMIN')){
  for(const action of ['project.delete','project.restore'])await assert.rejects(s.act(user,action,{id:projectId,version:p.version}),/permission/);
 }
 for(const version of [undefined,p.version-1])await assert.rejects(s.act(u.ADMIN,'project.delete',{id:projectId,version}),/Project changed/);
 await assert.rejects(s.act(u.ADMIN,'project.restore',{id:projectId,version:p.version}),/not deleted/);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:p.version});
 await assert.rejects(s.act(u.ADMIN,'project.restore',{id:projectId,version:p.version}),/Project changed/);
 await assert.rejects(s.act(u.ADMIN,'project.delete',{id:projectId,version:p.version+1}),/already deleted/);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action IN ('project.delete','project.restore')",projectId)).length,1);
});

test('public quotation links stop working while a project is deleted',async()=>{
 const {createQuotationShare,getSharedQuotation}=await import('../lib/quotation-sharing.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const quoteId=await s.createRecord(u.ADMIN,'quote',projectId,'Sent',{customerDetails:{mobile:'9876543210'},validUntil:'2099-12-31'});
 const share=await createQuotationShare(db,u.ADMIN,quoteId);const token=share.path.split('/').pop();
 assert.ok(await getSharedQuotation(db,token));
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:p.version});
 assert.equal(await getSharedQuotation(db,token),null);
 await assert.rejects(createQuotationShare(db,u.ADMIN,quoteId),/Project not found/);
 await s.act(u.ADMIN,'project.restore',{id:projectId,version:p.version+1});
 assert.ok(await getSharedQuotation(db,token));
});

test('product tax pricing is validated, enforced by quotations and preserved when shared',async()=>{
 const {createQuotationShare,getSharedQuotation}=await import('../lib/quotation-sharing.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const productInput={name:'Tax option kit',brand:'Test',category:'Solar kit',capacity:1,price:118,system:'On-grid',warranty:'Test',taxRate:18,priceTaxMode:'inclusive'};
 await assert.rejects(s.act(u.ADMIN,'product.create',{...productInput,priceTaxMode:'invalid'}),/Invalid enum/);
 const productId=await s.act(u.ADMIN,'product.create',productInput);
 const input={projectId,items:[{productId,quantity:2,unitPrice:1,taxRate:0}],validUntil:'2099-12-31'};
 const inclusiveId=await s.act(u.SALES,'quote.create',{...input,priceTaxMode:'exclusive',items:[{productId,quantity:2,priceTaxMode:'exclusive',unitPrice:1,taxRate:0}]});
 const inclusive=await s.one('SELECT * FROM records WHERE id=?',inclusiveId);
 assert.equal(inclusive.amount,23600);assert.equal(inclusive.data.subtotal,20000);assert.equal(inclusive.data.tax,3600);
 assert.equal(inclusive.data.priceTaxMode,'inclusive');assert.equal(inclusive.data.items[0].unitPrice,11800);
 const exclusiveProduct=await s.act(u.ADMIN,'product.create',{...productInput,priceTaxMode:'exclusive'});
 const exclusiveId=await s.act(u.SALES,'quote.create',{...input,priceTaxMode:'inclusive',items:[{productId:exclusiveProduct,quantity:2}]});
 const exclusive=await s.one('SELECT * FROM records WHERE id=?',exclusiveId);
 assert.equal(exclusive.data.priceTaxMode,'exclusive');assert.equal(exclusive.amount,27848);
 await s.act(u.ADMIN,'record.update',{id:inclusiveId,status:'Approved'});
 await s.act(u.ADMIN,'record.update',{id:inclusiveId,status:'Sent'});
 const share=await createQuotationShare(db,u.ADMIN,inclusiveId);
 const shared=await getSharedQuotation(db,share.path.split('/').pop());
 assert.equal(shared.data.priceTaxMode,'inclusive');assert.equal(shared.data.items[0].priceTaxMode,'inclusive');assert.equal(shared.data.total,23600);assert.equal(shared.data.tax,3600);
 const savedData=(await s.one('SELECT * FROM records WHERE id=?',inclusiveId)).data;
 const product=await s.one('SELECT * FROM records WHERE id=?',productId);
 await s.act(u.ADMIN,'product.update',{...product.data,id:productId,version:product.version,price:999,taxRate:5});
 assert.deepEqual((await s.one('SELECT * FROM records WHERE id=?',inclusiveId)).data,savedData);
 const legacyId=await s.act(u.SALES,'quote.create',{projectId,productId,priceTaxMode:'inclusive',validUntil:'2099-12-31'});
 const legacy=await s.one('SELECT * FROM records WHERE id=?',legacyId);
 assert.equal(legacy.data.priceTaxMode,'inclusive');assert.equal(legacy.amount,299700);
 assert.equal(legacy.data.subtotal+legacy.data.tax,legacy.amount);
});


test('WhatsApp recipient, message and link come from the same saved quotation, never the sender or another customer',async()=>{
 const {createQuotationShare,getSharedQuotation}=await import('../lib/quotation-sharing.mjs');
 const {db,s,u}=await setup();const {projectId,leadId}=await createProject(s,u);
 const productId=await s.act(u.ADMIN,'product.create',{name:'Panel',brand:'Test',category:'Solar panel',capacity:1,price:100,taxRate:5,system:'On-grid',warranty:'Test'});
 const first=await s.act(u.SALES,'quote.create',{projectId,items:[{productId,quantity:1}],validUntil:'2099-12-31'});
 const secondLead=await s.act(u.ADMIN,'lead.create',{...lead,name:'Second Customer',email:'second@example.test',mobile:'8765432109'});
 const second=await s.act(u.ADMIN,'quote.create',{customerId:secondLead,items:[{productId,quantity:2}],validUntil:'2099-12-31'});
 for(const id of [first,second]){
  await s.act(u.ADMIN,'record.update',{id,status:'Approved'});
  await s.act(u.ADMIN,'record.update',{id,status:'Sent'});
 }
 // Contact changes must not redirect a quotation away from the number printed on it.
 await s.run('UPDATE leads SET mobile=? WHERE id=?','7654321098',leadId);
 const sender={...u.ADMIN,profile:{mobile:'6543210987'}};
 for(const [id,phone,name,total] of [[first,'919876543210','Test Customer','105.00'],[second,'918765432109','Second Customer','210.00']]){
  const share=await createQuotationShare(db,sender,id,Date.now(),'https://solar.example.test');
  const whatsapp=new URL(share.whatsapp);const message=whatsapp.searchParams.get('text');
  assert.equal(whatsapp.origin,'https://wa.me');assert.equal(whatsapp.pathname,'/'+phone);
  assert.deepEqual(share.recipient,{name,phone});assert.equal(share.url,'https://solar.example.test'+share.pdfPath);
  assert.ok(message.includes(id));assert.ok(message.includes(name));assert.ok(message.includes(total));assert.ok(message.includes(share.url));
  assert.equal(message.includes('6543210987'),false);assert.equal(message.includes(id===first?second:first),false);
  assert.equal((await getSharedQuotation(db,share.path.split('/').pop())).id,id);
 }
 const invalid=await s.one('SELECT * FROM records WHERE id=?',first);
 await s.run('UPDATE records SET data=? WHERE id=?',JSON.stringify({...invalid.data,customerDetails:{...invalid.data.customerDetails,mobile:''}}),first);
 await assert.rejects(createQuotationShare(db,u.ADMIN,first,Date.now(),'https://solar.example.test'),/valid customer mobile/);
});

test('admin can publish and share a draft in one click with a real PDF; other roles cannot bypass approval',async()=>{
 const {createQuotationShare,revokeQuotationShares}=await import('../lib/quotation-sharing.mjs');
 const {sharedQuotationPdfResponse}=await import('../lib/quotation-pdf.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const productId=await s.act(u.ADMIN,'product.create',{name:'Panel',brand:'Test',category:'Solar panel',capacity:1,price:100,taxRate:5,system:'On-grid',warranty:'Test'});
 const id=await s.act(u.SALES,'quote.create',{projectId,items:[{productId,quantity:1}],validUntil:'2099-12-31'});
 for(const user of [u.SALES,u.MANAGER,u.PARTNER])await assert.rejects(createQuotationShare(db,user,id,Date.now(),'https://solar.example.test',{publish:true}),/permission/);
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Draft');
 const share=await createQuotationShare(db,u.ADMIN,id,Date.now(),'https://solar.example.test',{publish:true});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Sent');
 assert.ok(share.url.endsWith('/pdf'));assert.ok(new URL(share.whatsapp).searchParams.get('text').includes(share.url));
 const token=share.path.split('/').pop();const response=await sharedQuotationPdfResponse(db,token);
 assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'application/pdf');
 assert.ok(response.headers.get('Content-Disposition').includes(id+'.pdf'));assert.ok(response.headers.get('Cache-Control').includes('no-store'));
 const pdf=Buffer.from(await response.arrayBuffer());assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.length>1000);
 const audit=await s.one("SELECT * FROM audit WHERE entity_id=? AND action='quote.approved_and_published'",id);
 assert.equal(JSON.parse(audit.detail).delivery,'Not confirmed');
 await revokeQuotationShares(db,u.ADMIN,id);assert.equal((await sharedQuotationPdfResponse(db,token)).status,404);
 assert.equal((await sharedQuotationPdfResponse(db,'invalid')).status,404);
});

test('private quotation downloads require access, work without a phone and do not publish drafts',async()=>{
 const {privateQuotationPdfResponse}=await import('../lib/quotation-pdf.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const productId=await s.act(u.ADMIN,'product.create',{name:'Panel',brand:'Test',category:'Solar panel',capacity:1,price:100,taxRate:5,system:'On-grid',warranty:'Test'});
 const id=await s.act(u.SALES,'quote.create',{projectId,items:[{productId,quantity:1}],validUntil:'2099-12-31'});
 const quote=await s.one('SELECT * FROM records WHERE id=?',id);
 await s.run('UPDATE records SET data=? WHERE id=?',JSON.stringify({...quote.data,customerDetails:{...quote.data.customerDetails,mobile:''}}),id);
 await assert.rejects(privateQuotationPdfResponse(db,null,id),e=>e.status===401);
 await assert.rejects(privateQuotationPdfResponse(db,{...u.SALES,id:'unassigned'},id),e=>e.status===403);
 for(const user of [u.CUSTOMER,u.PARTNER])await assert.rejects(privateQuotationPdfResponse(db,user,id),e=>e.status===403);
 for(const user of [u.ADMIN,u.SALES,u.MANAGER]){
  const response=await privateQuotationPdfResponse(db,user,id);
  assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'application/pdf');
  assert.match(response.headers.get('Content-Disposition'),/^attachment;/);
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
 }
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Draft');
 assert.equal(await s.one("SELECT * FROM settings WHERE key LIKE 'quotation-share:%'"),null);
 await s.act(u.ADMIN,'record.update',{id,status:'Approved'});
 await s.act(u.ADMIN,'record.update',{id,status:'Sent'});
 for(const user of [u.CUSTOMER,u.PARTNER])assert.equal((await privateQuotationPdfResponse(db,user,id)).status,200);
 await s.run('UPDATE projects SET data=json_set(data,\'$.deletedAt\',?) WHERE id=?',new Date().toISOString(),projectId);
 await assert.rejects(privateQuotationPdfResponse(db,u.ADMIN,id),e=>e.status===404);
});

test('APK WhatsApp recipient selection retains approval, expiry and share revocation rules',async()=>{
 const {createQuotationShare,getSharedQuotation,revokeQuotationShares}=await import('../lib/quotation-sharing.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.createRecord(u.ADMIN,'quote',projectId,'Draft',{customer:'Test Customer',customerDetails:{mobile:''},total:10000,validUntil:'2099-12-31'});
 const options={publish:true,chooseRecipient:true};
 await assert.rejects(createQuotationShare(db,u.SALES,id,Date.now(),'https://solar.example.test',options),e=>e.status===403);
 const share=await createQuotationShare(db,u.ADMIN,id,Date.now(),'https://solar.example.test',options);
 assert.equal(new URL(share.whatsapp).pathname,'/');assert.equal(share.recipient.phone,null);
 assert.ok(new URL(share.whatsapp).searchParams.get('text').includes(share.url));
 const token=share.path.split('/').pop();assert.equal((await getSharedQuotation(db,token)).id,id);
 await revokeQuotationShares(db,u.ADMIN,id);assert.equal(await getSharedQuotation(db,token),null);
 const expired=await s.createRecord(u.ADMIN,'quote',projectId,'Draft',{customerDetails:{mobile:''},validUntil:'2000-01-01'});
 await assert.rejects(createQuotationShare(db,u.ADMIN,expired,Date.now(),'https://solar.example.test',options),/expired/);
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',expired)).status,'Draft');
});

test('direct WhatsApp publication validates phone and expiry before changing the quotation',async()=>{
 const {createQuotationShare}=await import('../lib/quotation-sharing.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 for(const data of [{customerDetails:{mobile:''},validUntil:'2099-12-31'},{customerDetails:{mobile:'9876543210'},validUntil:'2000-01-01'}]){
  const id=await s.createRecord(u.ADMIN,'quote',projectId,'Draft',data);
  await assert.rejects(createQuotationShare(db,u.ADMIN,id,Date.now(),'https://solar.example.test',{publish:true}),/mobile|expired/);
  assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Draft');
 }
});


test('deleted project returns its customer to a new follow-up and allows a fresh project',async()=>{
 const {s,u}=await setup();const {projectId,leadId}=await createProject(s,u);
 const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 let customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 assert.equal(customer.status,'Project Back');assert.equal(customer.data.activities.at(-1).status,'Project Back');assert.equal(customer.data.followUp,'');
 assert.equal(customer.assigned_to,before.assigned_to);assert.equal(customer.partner_id,before.partner_id);
 assert.deepEqual(customer.data.activities.slice(0,-1),before.data.activities);
 assert.match(customer.data.activities.at(-1).note,new RegExp(projectId));
 assert.equal(customer.data.activities.at(-1).by,u.ADMIN.name);
 await s.act(u.SALES,'lead.update',{id:leadId,version:customer.version,status:'Contacted',note:'Customer is ready again',followUp:'2099-02-01'});
 const freshId=await s.act(u.SALES,'project.create',{leadId});
 assert.notEqual(freshId,projectId);
 const snapshot=await s.snapshot(u.ADMIN);assert.deepEqual(snapshot.projects.map(p=>p.id),[freshId]);
 assert.equal(snapshot.deletedProjects[0].id,projectId);
 assert.ok(snapshot.projects[0].data.phases.every(phase=>phase.status==='Pending'));
 await assert.rejects(s.act(u.ADMIN,'project.restore',{id:projectId,version:project.version+1}),/already has an active project/);
 await assert.rejects(s.act(u.SALES,'project.create',{leadId}),/already has a project/);
 customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.SALES,'lead.profile',{id:leadId,version:customer.version,name:'Updated after follow-up'});
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',freshId)).data.name,'Updated after follow-up');
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).data.name,project.data.name);
});

test('a new quotation after project deletion uses a fresh project and retains archived records',async()=>{
 const {s,u}=await setup();const {projectId,leadId}=await createProject(s,u);
 const oldQuote=await s.createRecord(u.ADMIN,'quote',projectId,'Draft',{customer:lead.name});
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 const productId=await s.act(u.ADMIN,'product.create',{name:'New kit',brand:'Test',category:'Solar kit',capacity:3,price:100,system:'On-grid',warranty:'Test'});
 const id=await s.act(u.SALES,'quote.create',{customerId:leadId,items:[{productId,quantity:1}],validUntil:'2099-12-31'});
 const quote=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.notEqual(quote.project_id,projectId);
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',oldQuote)).project_id,projectId);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).status,'Converted');
});


test('migration reopens previously deleted customers once and preserves their activity',async()=>{
 const {s,u,db}=await setup();const {projectId,leadId}=await createProject(s,u);
 const customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.run("UPDATE projects SET data=json_set(data,'$.deletedAt',?) WHERE id=?",new Date().toISOString(),projectId);
 await s.run("DELETE FROM solaris_migrations WHERE name IN ('0005_confused_cammi.sql','0006_project_back_status.sql')");
 await migrate(db.client);
 const reopened=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 assert.equal(reopened.status,'Project Back');assert.equal(reopened.data.followUp,'');
 assert.deepEqual(reopened.data.activities.slice(0,-1),customer.data.activities);
 assert.match(reopened.data.activities.at(-1).note,/returned to Leads/);
 await migrate(db.client);
 assert.deepEqual(await s.one('SELECT * FROM leads WHERE id=?',leadId),reopened);
});


test('lead inbox moves customers to projects and returns deleted customers for conversion again',async()=>{
 const {s,u}=await setup();
 const leadId=await s.act(u.ADMIN,'lead.create',lead);
 const inbox=async()=>{const snapshot=await s.snapshot(u.ADMIN);return leadInbox(snapshot.leads,snapshot.projects);};
 assert.deepEqual((await inbox()).map(item=>item.id),[leadId]);
 const projectId=await s.act(u.ADMIN,'project.create',{leadId});
 assert.equal((await inbox()).length,0);
 let snapshot=await s.snapshot(u.ADMIN);
 assert.ok(snapshot.leads.some(item=>item.id===leadId),'Customer profile remains available to the project and quotations');
 const project=snapshot.projects.find(item=>item.id===projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 const returned=(await inbox())[0];assert.equal(returned.id,leadId);assert.equal(returned.status,'Project Back');
 await s.act(u.ADMIN,'lead.update',{id:leadId,version:returned.version,status:'Contacted',note:'Follow-up after project deletion'});
 snapshot=await s.snapshot(u.ADMIN);
 await s.act(u.ADMIN,'project.restore',{id:projectId,version:snapshot.deletedProjects[0].version});
 assert.equal((await inbox()).length,0);
 snapshot=await s.snapshot(u.ADMIN);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:snapshot.projects[0].version});
 const nextProjectId=await s.act(u.ADMIN,'project.create',{leadId});
 assert.notEqual(nextProjectId,projectId);assert.equal((await inbox()).length,0);
});


test('Project Back migration relabels returned New leads without changing fresh enquiries or follow-ups',async()=>{
 const {s,u,db}=await setup();const {leadId,projectId}=await createProject(s,u);
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 await s.run("UPDATE leads SET status='New' WHERE id=?",leadId);
 const freshId=await s.act(u.ADMIN,'lead.create',{...lead,email:'fresh@example.test',mobile:'9876543999'});
 const apply=async()=>{await s.run("DELETE FROM solaris_migrations WHERE name='0006_project_back_status.sql'");await migrate(db.client);};
 await apply();
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).status,'Project Back');
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',freshId)).status,'New');
 const returned=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.SALES,'lead.update',{id:leadId,version:returned.version,note:'Follow-up while keeping Project Back status'});
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).status,'Project Back');
 await s.act(u.SALES,'lead.update',{id:leadId,status:'Contacted',note:'Spoke with customer'});
 await apply();
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',leadId)).status,'Contacted');
});

for(const legacy of [false,true])test(`delete and convert works for 25 successive cycles with ${legacy?'the legacy':'the current'} project index`,async()=>{
 const {s,u}=await setup();
 if(legacy)await s.db.batch([s.stmt('DROP INDEX projects_lead_id_unique'),s.stmt('CREATE UNIQUE INDEX projects_lead_id_unique ON projects(lead_id)')]);
 const {leadId}=await createProject(s,u);
 const originalLead=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 const archived=[],documents=[];
 for(let cycle=0;cycle<25;cycle++){
  const snapshot=await s.snapshot(u.ADMIN),project=snapshot.projects.find(p=>p.lead_id===leadId);
  assert.ok(project);assert.equal(leadInbox(snapshot.leads,snapshot.projects).some(l=>l.id===leadId),false);
  const docId=await s.createRecord(u.ADMIN,'document',project.id,'Pending',{name:`cycle-${cycle}.pdf`,fileKey:`archive-${cycle}`});documents.push({id:docId,projectId:project.id});
  await s.act(u.ADMIN,'project.delete',{id:project.id,version:project.version});archived.push(project.id);
  const returned=await s.one('SELECT * FROM leads WHERE id=?',leadId);
  assert.equal(returned.status,'Project Back');
  const nextId=await s.act(u.SALES,'project.create',{leadId});
  assert.ok(!archived.includes(nextId));
  const next=await s.one('SELECT * FROM projects WHERE id=?',nextId);
  assert.ok(next.data.phases.every(phase=>phase.status==='Pending'));
 }
 const final=await s.snapshot(u.ADMIN);
 assert.equal(final.projects.filter(p=>p.lead_id===leadId).length,1);assert.equal(final.deletedProjects.length,25);
 for(const doc of documents){const stored=await s.one('SELECT * FROM records WHERE id=?',doc.id);assert.equal(stored.project_id,doc.projectId);assert.ok(stored.data.fileKey);assert.equal(final.records.some(r=>r.id===doc.id),false);}
 const customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 assert.equal(customer.assigned_to,originalLead.assigned_to);assert.equal(customer.partner_id,originalLead.partner_id);
 assert.equal(customer.data.activities.filter(a=>a.status==='Project Back').length,25);
 await assert.rejects(s.act(u.SALES,'project.create',{leadId}),/Delete the active project/);
 assert.match((await s.one("SELECT sql FROM sqlite_master WHERE name='projects_lead_id_unique'")).sql,/WHERE/i);
});

test('quotation reconversion repairs the legacy index and keeps its project and quote atomic',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 await s.db.batch([s.stmt('DROP INDEX projects_lead_id_unique'),s.stmt('CREATE UNIQUE INDEX projects_lead_id_unique ON projects(lead_id)')]);
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 const productId=await s.act(u.ADMIN,'product.create',{name:'Reconversion kit',brand:'Test',category:'Solar kit',capacity:3,price:100,system:'On-grid',warranty:'Test'});
 const id=await s.act(u.SALES,'quote.create',{customerId:leadId,items:[{productId,quantity:1}],validUntil:'2099-12-31'});
 const quote=await s.one('SELECT * FROM records WHERE id=?',id),snapshot=await s.snapshot(u.ADMIN);
 assert.notEqual(quote.project_id,projectId);assert.equal(snapshot.projects.length,1);
 assert.equal(snapshot.projects[0].id,quote.project_id);assert.equal(snapshot.records.filter(r=>r.kind==='quote').length,1);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='quote.created'",id)).length,1);
});

test('simultaneous reconversions cannot create duplicate active projects',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 await s.db.batch([s.stmt('DROP INDEX projects_lead_id_unique'),s.stmt('CREATE UNIQUE INDEX projects_lead_id_unique ON projects(lead_id)')]);
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 const results=await Promise.allSettled([s.act(u.SALES,'project.create',{leadId}),s.act(u.SALES,'project.create',{leadId})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.filter(r=>r.status==='rejected'&&r.reason.status===409).length,1);
 const snapshot=await s.snapshot(u.ADMIN);assert.equal(snapshot.projects.length,1);assert.equal(snapshot.deletedProjects.length,1);
 assert.equal((await s.all("SELECT * FROM audit WHERE action='project.create'")).length,2);
});

const deletionProduct={name:'Catalogue kit',brand:'Test',category:'Solar kit',capacity:3,price:150000,system:'On-grid',warranty:'25 years'};
test('only an active company administrator can delete products',async()=>{
 const {s,u}=await setup();const id=await s.act(u.ADMIN,'product.create',deletionProduct);
 const product=await s.one('SELECT * FROM records WHERE id=?',id);
 for(const user of Object.values(u).filter(user=>user.role!=='ADMIN')){
  await assert.rejects(s.act(user,'product.delete',{id,version:product.version}),/permission/);
 }
 await assert.rejects(s.act({...u.ADMIN,status:'Suspended'},'product.delete',{id,version:product.version}),/permission/);
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Active');
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='product.delete'",id)).length,0);
});

test('product deletion hides the catalogue item for every role and preserves existing quotations',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.act(u.ADMIN,'product.create',deletionProduct);
 const legacy=await s.act(u.ADMIN,'quote.create',{projectId,productId:id,validUntil:'2099-12-31'});
 const itemized=await s.act(u.ADMIN,'quote.create',{projectId,items:[{productId:id,quantity:2}],validUntil:'2099-12-31'});
 const before=await Promise.all([legacy,itemized].map(id=>s.one('SELECT * FROM records WHERE id=?',id)));
 const product=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.equal(await s.act(u.ADMIN,'product.delete',{id,version:product.version}),id);
 const deleted=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.equal(deleted.status,'Deleted');assert.ok(deleted.data.deletedAt);assert.equal(deleted.data.deletedBy,u.ADMIN.id);
 assert.equal(deleted.version,product.version+1);
 for(const user of Object.values(u))assert.equal((await s.snapshot(user)).records.some(record=>record.id===id),false,user.role);
 assert.deepEqual(await Promise.all([legacy,itemized].map(id=>s.one('SELECT * FROM records WHERE id=?',id))),before);
 await assert.rejects(s.act(u.ADMIN,'quote.create',{projectId,productId:id,validUntil:'2099-12-31'}),/available solar kit/);
 await assert.rejects(s.act(u.ADMIN,'quote.create',{projectId,items:[{productId:id,quantity:1}],validUntil:'2099-12-31'}),/unavailable/);
 await assert.rejects(s.act(u.ADMIN,'product.update',{...deletionProduct,id,version:deleted.version}),/Product not found/);
 await assert.rejects(s.act(u.ADMIN,'record.update',{id,version:deleted.version,status:'Active'}),/Product not found/);
 await assert.rejects(s.act(u.ADMIN,'product.delete',{id,version:deleted.version}),/Product not found/);
 const audit=await s.all("SELECT * FROM audit WHERE entity_id=? AND action='product.delete'",id);
 assert.equal(audit.length,1);assert.equal(audit[0].actor_id,u.ADMIN.id);
});

test('product deletion rejects missing or stale versions and supports archived products',async()=>{
 const {s,u}=await setup();const id=await s.act(u.ADMIN,'product.create',deletionProduct);
 const product=await s.one('SELECT * FROM records WHERE id=?',id);
 await s.act(u.ADMIN,'record.update',{id,version:product.version,status:'Archived'});
 for(const version of [undefined,product.version,String(product.version+1)]){
  await assert.rejects(s.act(u.ADMIN,'product.delete',{id,version}),/Product changed/);
 }
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='product.delete'",id)).length,0);
 const archived=await s.one('SELECT * FROM records WHERE id=?',id);
 await s.act(u.ADMIN,'product.delete',{id,version:archived.version});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Deleted');
});

test('simultaneous product deletion records one successful deletion and one audit event',async()=>{
 const {s,u}=await setup();const id=await s.act(u.ADMIN,'product.create',deletionProduct);
 const product=await s.one('SELECT * FROM records WHERE id=?',id);
 const results=await Promise.allSettled([1,2].map(()=>s.act(u.ADMIN,'product.delete',{id,version:product.version})));
 assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
 assert.equal(results.filter(result=>result.status==='rejected').length,1);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='product.delete'",id)).length,1);
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).version,product.version+1);
});

test('stored company spelling is corrected across the administrator profile and workspace without renaming customers',async()=>{
 const {s,u}=await setup();
 await s.run('UPDATE users SET name=? WHERE id=?','semrika',u.ADMIN.id);
 await s.run('UPDATE users SET name=? WHERE id=?','Semrika',u.CUSTOMER.id);
 await s.run("UPDATE settings SET data=json_set(data,'$.company',?) WHERE key='company'",'Semrika Power Private Limited');
 const admin=await s.user({userId:u.ADMIN.id});
 assert.equal(admin.name,'Samerika');
 const snapshot=await s.snapshot(admin);
 assert.equal(snapshot.user.name,'Samerika');
 assert.equal(snapshot.users.find(user=>user.id===admin.id).name,'Samerika');
 assert.equal(snapshot.users.find(user=>user.id===u.CUSTOMER.id).name,'Semrika');
 assert.equal(snapshot.settings.company,'Samerika Power Private Limited');
 assert.ok(snapshot.audit.filter(log=>log.actor_id===admin.id).every(log=>log.actor_name==='Samerika'));
 await s.act(admin,'profile',{name:'semrika'});
 assert.equal((await s.db.prepare('SELECT name FROM users WHERE id=?').bind(admin.id).first()).name,'Samerika');
 await s.act(admin,'settings',{...snapshot.settings,company:'semrika Power Private Limited'});
 assert.equal((await s.one("SELECT * FROM settings WHERE key='company'")).data.company,'Samerika Power Private Limited');
});

test('manual customer requirements accept omitted, empty and whitespace email with distinct mobile numbers',async()=>{
 const {s,u}=await setup();
 const roles=['ADMIN','SALES','MANAGER','PARTNER'];
 for(let index=0;index<roles.length;index++){
  const role=roles[index],mobile=`987654340${index}`;
  const id=await s.act(u[role],'lead.create',{...lead,mobile,email:[undefined,'','   ',''][index]});
  const saved=await s.one('SELECT * FROM leads WHERE id=?',id);
  assert.equal(saved.customer_email,'');assert.equal(saved.data.email,'');assert.equal(saved.mobile,mobile);
  assert.ok((await s.snapshot(u[role])).leads.some(item=>item.id===id));
  assert.equal((await s.snapshot(u.CUSTOMER)).leads.some(item=>item.id===id),false);
 }
 await assert.rejects(s.act(u.ADMIN,'lead.create',{...lead,mobile:'9876543400',email:''}),/already exists/);
});

test('optional lead email still validates supplied addresses and prevents duplicate nonempty emails',async()=>{
 const {s,u}=await setup();
 await assert.rejects(s.act(u.ADMIN,'lead.create',{...lead,email:'not-an-email'}),/email/i);
 const id=await s.act(u.ADMIN,'lead.create',{...lead,email:' CUSTOMER@EXAMPLE.TEST '});
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',id)).customer_email,'customer@example.test');
 await assert.rejects(s.act(u.ADMIN,'lead.create',{...lead,mobile:'9876543411'}),/already exists/);
});

test('customers can omit enquiry email while retaining signed-in ownership and cannot impersonate another email',async()=>{
 const {s,u}=await setup();
 const id=await s.act(u.CUSTOMER,'lead.create',{...lead,email:''});
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',id)).customer_email,u.CUSTOMER.email);
 assert.equal((await s.snapshot(u.CUSTOMER)).leads.some(item=>item.id===id),false,'Unassigned website intake is admin-only');
 const projectId=await s.act(u.ADMIN,'project.create',{leadId:id});
 assert.equal((await s.access(u.CUSTOMER,projectId)).lead.id,id);
 await assert.rejects(s.act(u.CUSTOMER,'lead.create',{...lead,mobile:'9876543412',email:'other@example.test'}),/signed-in email/);
});

test('mixed catalogue tax settings survive sharing and later product changes; legacy products default to excluded',async()=>{
 const {createQuotationShare,getSharedQuotation}=await import('../lib/quotation-sharing.mjs');
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const inclusiveId=await s.act(u.ADMIN,'product.create',{...deletionProduct,price:118,taxRate:18,priceTaxMode:'inclusive'});
 const exclusiveId=await s.act(u.ADMIN,'product.create',{...deletionProduct,capacity:1,price:100,taxRate:5});
 await s.run("UPDATE records SET data=json_remove(data,'$.priceTaxMode') WHERE id=?",exclusiveId);
 const id=await s.act(u.SALES,'quote.create',{projectId,items:[{productId:inclusiveId,quantity:1},{productId:exclusiveId,quantity:1}],priceTaxMode:'inclusive',validUntil:'2099-12-31'});
 const quote=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.equal(quote.data.priceTaxMode,'mixed');assert.equal(quote.amount,22300);
 assert.equal(quote.data.subtotal,20000);assert.equal(quote.data.tax,2300);
 assert.deepEqual(quote.data.items.map(item=>item.priceTaxMode),['inclusive','exclusive']);
 await s.act(u.ADMIN,'record.update',{id,status:'Approved'});await s.act(u.ADMIN,'record.update',{id,status:'Sent'});
 const share=await createQuotationShare(db,u.ADMIN,id);
 const shared=await getSharedQuotation(db,share.path.split('/').pop());
 assert.deepEqual(shared.data.items.map(item=>item.priceTaxMode),['inclusive','exclusive']);
 assert.equal(shared.data.priceTaxMode,'mixed');assert.equal(shared.data.total,22300);
 const savedData=(await s.one('SELECT * FROM records WHERE id=?',id)).data;
 const product=await s.one('SELECT * FROM records WHERE id=?',inclusiveId);
 // Old edit clients must preserve the saved inclusive setting when omitting the new field.
 const oldEdit={...product.data};delete oldEdit.priceTaxMode;
 await s.act(u.ADMIN,'product.update',{...oldEdit,id:inclusiveId,version:product.version,price:236});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',inclusiveId)).data.priceTaxMode,'inclusive');
 await s.act(u.ADMIN,'product.update',{...product.data,id:inclusiveId,version:product.version+1,priceTaxMode:'exclusive'});
 assert.deepEqual((await s.one('SELECT * FROM records WHERE id=?',id)).data,savedData);
 const next=await s.act(u.SALES,'quote.create',{projectId,items:[{productId:inclusiveId,quantity:1}],validUntil:'2099-12-31'});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',next)).amount,13924);
 const legacy=await s.act(u.SALES,'quote.create',{projectId,productId:exclusiveId,priceTaxMode:'inclusive',validUntil:'2099-12-31'});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',legacy)).data.priceTaxMode,'exclusive');
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',legacy)).amount,31500);
});

test('document and KYC uploads accept exactly 2 MB and reject oversized files without creating records',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 for(const input of [{user:u.CUSTOMER,projectId,documentType:'Electricity bill'},{user:u.PARTNER,projectId:'',documentType:'Partner KYC'}]){
  const {user,...fields}=input;
  const file={...fields,name:'limit.pdf',mime:'application/pdf',size:2*1024*1024,key:'test-limit'};
  const id=await s.upload(user,file);
  assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).data.size,2*1024*1024);
  const before=(await s.all('SELECT id FROM records')).length;
  await assert.rejects(s.upload(user,{...file,size:2*1024*1024+1}),error=>error.status===413&&/2 MB/.test(error.message));
  await assert.rejects(s.upload(user,{...file,size:0}),/non-empty/);
  assert.equal((await s.all('SELECT id FROM records')).length,before);
 }
});

test('quote enquiry stores the selected bill range, consent and planner context for staff follow-up',async()=>{
 const {s,db}=await setup();
 await submitPublicEnquiry(db,{...publicEnquiry,email:'',monthlyBillRange:'4000-8000',monthlyBill:4500,contactConsent:true,property:'Commercial'});
 const saved=await s.one('SELECT * FROM leads WHERE mobile=?',publicEnquiry.mobile);
 assert.equal(saved.customer_email,'');assert.equal(saved.data.monthlyBillRange,'4000-8000');assert.equal(saved.data.monthlyBill,4500);
 assert.equal(saved.data.property,'Commercial');assert.equal(saved.data.pin,'302001');
 assert.equal(saved.data.contactConsent.accepted,true);assert.ok(saved.data.contactConsent.at);
 assert.match(saved.data.remarks,/₹4000 – ₹8000/);assert.match(saved.data.remarks,/₹4,500/);
 assert.equal(saved.data.qualificationRequired,true);
 await submitPublicEnquiry(db,{...publicEnquiry,mobile:'9876501235',email:'',monthlyBillRange:'over-8000',monthlyBill:4500,contactConsent:true});
 assert.equal((await s.one('SELECT * FROM leads WHERE mobile=?','9876501235')).data.monthlyBill,0);
});

test('quote enquiry rejects invalid bill ranges, amounts and explicitly declined contact consent',async()=>{
 const {s,db}=await setup();
 for(const patch of [{monthlyBillRange:'invalid'},{monthlyBill:-1},{monthlyBill:100000001},{contactConsent:false}]){
  await assert.rejects(submitPublicEnquiry(db,{...publicEnquiry,...patch}));
 }
 assert.equal((await s.all('SELECT * FROM leads')).length,0);
});

test('quotation terms CMS is admin-only, preserves settings and snapshots terms for every quotation author',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const productId=await s.act(u.ADMIN,'product.create',{name:'CMS test panel',brand:'Test',category:'Solar panel',capacity:1,price:100,taxRate:5,system:'On-grid',warranty:'Test'});
 const values={projectId,items:[{productId,quantity:1}],validUntil:'2099-12-31'};
 const previousId=await s.act(u.SALES,'quote.create',values);
 const before=await s.settings();
 for(const [role,user] of Object.entries(u))if(role!=='ADMIN')await assert.rejects(s.act(user,'quotation.terms',{quotationTerms:'Unauthorized'}),/permission/);
 for(const quotationTerms of ['', '   ', 'x'.repeat(4001)])await assert.rejects(s.act(u.ADMIN,'quotation.terms',{quotationTerms}));
 const approved='1. Company-approved payment schedule.\n2. Final scope is agreed in writing.';
 await s.act(u.ADMIN,'quotation.terms',{quotationTerms:approved,company:'Ignored override',taxRate:99});
 assert.deepEqual(await s.settings(),{...before,quotationTerms:approved});
 for(const user of [u.ADMIN,u.SALES,u.MANAGER,u.PARTNER])assert.equal((await s.snapshot(user)).settings.quotationTerms,approved);
 for(const user of [u.ADMIN,u.SALES,u.MANAGER]){
  const id=await s.act(user,'quote.create',{...values,terms:'Client override'});
  const quote=await s.one('SELECT * FROM records WHERE id=?',id);
  assert.equal(quote.data.terms,approved);
 }
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',previousId)).data.terms,'Company-approved terms');
 const general={...await s.settings(),tagline:'Updated tagline'};delete general.quotationTerms;
 await s.act(u.ADMIN,'settings',general);
 assert.equal((await s.settings()).quotationTerms,approved);
 assert.equal((await s.settings()).tagline,'Updated tagline');
 assert.equal((await s.one("SELECT * FROM audit WHERE action='quotation.terms' AND actor_id=?",u.ADMIN.id)).entity_id,'company');
 await assert.rejects(s.act(u.SALES,'quote.create',{...values,validUntil:''}));
});

test('only active admins can delete leads; deleted leads disappear and cannot be edited or converted',async()=>{
 const {s,u}=await setup();const id=await s.act(u.PARTNER,'lead.create',lead);
 const before=await s.one('SELECT * FROM leads WHERE id=?',id);
 for(const user of Object.values(u).filter(user=>user.role!=='ADMIN'))await assert.rejects(s.act(user,'lead.delete',{id,version:before.version}),error=>error.status===403);
 await assert.rejects(s.act({...u.ADMIN,status:'Suspended'},'lead.delete',{id,version:before.version}),error=>error.status===403);
 for(const version of [undefined,0,'1'])await assert.rejects(s.act(u.ADMIN,'lead.delete',{id,version}),error=>error.status===409);
 await s.act(u.ADMIN,'lead.delete',{id,version:before.version});
 const deleted=await s.one('SELECT * FROM leads WHERE id=?',id);
 assert.equal(deleted.data.deletedBy,u.ADMIN.id);assert.ok(deleted.data.deletedAt);
 assert.equal(deleted.version,before.version+1);assert.equal(deleted.partner_id,before.partner_id);
 assert.deepEqual(deleted.data.activities,before.data.activities);
 for(const user of Object.values(u)){
  const snapshot=await s.snapshot(user);
  assert.ok(!snapshot.leads.some(row=>row.id===id));
  assert.ok(!snapshot.notifications.some(row=>row.entity_id===id));
 }
 for(const [action,input] of [['lead.update',{id,status:'Contacted'}],['lead.profile',{id,version:deleted.version,name:'Changed'}],['project.create',{leadId:id}],['quote.create',{customerId:id}],['lead.delete',{id,version:deleted.version}]])await assert.rejects(s.act(u.ADMIN,action,input),error=>error.status===404);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.delete'",id)).length,1);
 // Deletion must not silently transfer the original referral to another account.
 await assert.rejects(s.act(u.ADMIN,'lead.create',lead),error=>error.status===409);
});

test('lead deletion protects active projects and retains deleted project history and documents',async()=>{
 const {s,u}=await setup();const {leadId:id,projectId}=await createProject(s,u);
 const docId=await s.upload(u.CUSTOMER,{projectId,documentType:'Electricity bill',name:'bill.pdf',mime:'application/pdf',size:10,key:'retained-lead-document'});
 const document=await s.one('SELECT * FROM records WHERE id=?',docId);
 let customer=await s.one('SELECT * FROM leads WHERE id=?',id);
 await assert.rejects(s.act(u.ADMIN,'lead.delete',{id,version:customer.version}),/Delete the active project/);
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 customer=await s.one('SELECT * FROM leads WHERE id=?',id);
 await s.act(u.ADMIN,'lead.delete',{id,version:customer.version});
 assert.deepEqual(await s.one('SELECT * FROM records WHERE id=?',docId),document);
 assert.equal((await s.snapshot(u.ADMIN)).deletedProjects[0].id,projectId);
 await assert.rejects(s.fileAccess(u.CUSTOMER,docId),/Project not found/);
 await s.act(u.ADMIN,'project.restore',{id:projectId,version:project.version+1});
 assert.ok((await s.snapshot(u.ADMIN)).leads.some(row=>row.id===id));
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',id)).data.deletedAt,undefined);
 assert.equal((await s.fileAccess(u.CUSTOMER,docId)).data.fileKey,'retained-lead-document');
});

test('a concurrent lead edit prevents deletion, notification removal and deletion audit',async()=>{
 const {db,s,u}=await setup();const id=await s.act(u.PARTNER,'lead.create',lead);
 const before=await s.one('SELECT * FROM leads WHERE id=?',id);
 const notifications=await s.all('SELECT * FROM notifications WHERE entity_id=?',id);
 const batch=db.batch.bind(db);let raced=false;
 db.batch=async statements=>{
  if(!raced&&statements[0].sql.startsWith('UPDATE leads SET data=?')){
   raced=true;await s.run('UPDATE leads SET version=version+1 WHERE id=?',id);
  }
  return batch(statements);
 };
 await assert.rejects(s.act(u.ADMIN,'lead.delete',{id,version:before.version}),error=>error.status===409);
 assert.equal((await s.one('SELECT * FROM leads WHERE id=?',id)).data.deletedAt,undefined);
 assert.deepEqual(await s.all('SELECT * FROM notifications WHERE entity_id=?',id),notifications);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.delete'",id)).length,0);
});

test('lead deletion racing with project or first quotation creation rolls back all new records',async()=>{
 for(const action of ['project.create','quote.create']){
  const {db,s,u}=await setup();const id=await s.act(u.ADMIN,'lead.create',lead);
  const customer=await s.one('SELECT * FROM leads WHERE id=?',id);
  const productId=await s.act(u.ADMIN,'product.create',{name:'Kit',brand:'Test',category:'Solar kit',capacity:3,price:150000,system:'On-grid',warranty:'As quoted'});
  const batch=db.batch.bind(db);let raced=false;
  db.batch=async statements=>{
   if(!raced&&statements[0].sql.startsWith('INSERT INTO projects')){
    raced=true;await s.act(u.ADMIN,'lead.delete',{id,version:customer.version});
   }
   return batch(statements);
  };
  await assert.rejects(s.act(u.ADMIN,action,{leadId:id,customerId:id,productId,validUntil:'2099-12-31'}),error=>error.status===409);
  assert.ok(raced);assert.equal((await s.all('SELECT * FROM projects WHERE lead_id=?',id)).length,0);
  assert.equal((await s.all("SELECT * FROM records WHERE kind='quote'")).length,0);
  assert.ok((await s.one('SELECT * FROM leads WHERE id=?',id)).data.deletedAt);
 }
});

test('document deletion is admin-only and hides files, previews and reviews for every role',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.upload(u.CUSTOMER,{projectId,documentType:'Electricity bill',name:'bill.pdf',mime:'application/pdf',size:10,key:'private-bill'});
 const before=await s.one('SELECT * FROM records WHERE id=?',id);
 for(const user of Object.values(u).filter(user=>user.role!=='ADMIN'))await assert.rejects(s.act(user,'document.delete',{id,version:before.version}),error=>error.status===403);
 await assert.rejects(s.act({...u.ADMIN,status:'Suspended'},'document.delete',{id,version:before.version}),error=>error.status===403);
 for(const version of [undefined,0,'1'])await assert.rejects(s.act(u.ADMIN,'document.delete',{id,version}),error=>error.status===409);
 await s.act(u.ADMIN,'document.delete',{id,version:before.version});
 const deleted=await s.one('SELECT * FROM records WHERE id=?',id);
 assert.equal(deleted.status,'Deleted');assert.equal(deleted.data.deletedBy,u.ADMIN.id);assert.ok(deleted.data.deletedAt);
 assert.equal(deleted.data.fileKey,'private-bill');
 for(const user of Object.values(u)){
  assert.ok(!(await s.snapshot(user)).records.some(record=>record.id===id));
  await assert.rejects(s.fileAccess(user,id),error=>error.status===404);
 }
 await assert.rejects(s.act(u.ADMIN,'record.update',{id,status:'Verified'}),error=>error.status===404);
 await assert.rejects(s.act(u.ADMIN,'document.delete',{id,version:deleted.version}),error=>error.status===404);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='document.delete'",id)).length,1);
 const kyc=await s.one("SELECT * FROM records WHERE kind='kyc'");
 await assert.rejects(s.act(u.ADMIN,'document.delete',{id:kyc.id,version:kyc.version}),error=>error.status===404);
});

test('deleted required documents stop counting toward Documentation and can be replaced',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const docs=[];
 for(const documentType of DEFAULT_SETTINGS.requiredDocuments){
  const id=await s.upload(u.CUSTOMER,{projectId,documentType,name:'document.pdf',mime:'application/pdf',size:10,key:documentType});
  await s.act(u.VERIFIER,'record.update',{id,status:'Verified'});docs.push(await s.one('SELECT * FROM records WHERE id=?',id));
 }
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'document.delete',{id:docs[0].id,version:docs[0].version});
 const {requiredProjectDocuments,documentationStatus}=await import('../lib/documentation.mjs');
 const raw=await s.all('SELECT * FROM records WHERE project_id=?',projectId);
 assert.equal(documentationStatus(requiredProjectDocuments(DEFAULT_SETTINGS.requiredDocuments,raw)),'Pending');
 await assert.rejects(s.act(u.ADMIN,'project.documentation',{id:projectId,version:project.version,status:'Completed',documents:docs.map(({id,version})=>({id,version}))}),error=>error.status===409);
 const replacement=await s.upload(u.CUSTOMER,{projectId,documentType:DEFAULT_SETTINGS.requiredDocuments[0],name:'replacement.pdf',mime:'application/pdf',size:10,key:'replacement'});
 const current=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const replacementDoc=await s.one('SELECT * FROM records WHERE id=?',replacement);
 await s.act(u.ADMIN,'project.documentation',{id:projectId,version:current.version,status:'Completed',documents:[replacementDoc,docs[1]].map(({id,version})=>({id,version}))});
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',docs[0].id)).status,'Deleted');
 assert.equal((await s.one('SELECT * FROM records WHERE id=?',replacement)).status,'Verified');
});

test('documents used as payment evidence are retained and deleted evidence cannot be reused',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.upload(u.ADMIN,{projectId,documentType:'Payment evidence',name:'receipt.pdf',mime:'application/pdf',size:10,key:'receipt'});
 const doc=await s.one('SELECT * FROM records WHERE id=?',id);
 await s.act(u.FINANCE,'payment.create',{projectId,evidenceId:id,amount:100,reference:'PAY-1'});
 await assert.rejects(s.act(u.ADMIN,'document.delete',{id,version:doc.version}),/retained as evidence/);
 const unused=await s.upload(u.ADMIN,{projectId,documentType:'Payment evidence',name:'wrong.pdf',mime:'application/pdf',size:10,key:'wrong'});
 await s.act(u.ADMIN,'document.delete',{id:unused,version:1});
 await assert.rejects(s.act(u.FINANCE,'payment.create',{projectId,evidenceId:unused,amount:100,reference:'PAY-2'}),/Upload payment evidence/);
});

test('document deletion racing with payment creation rolls back the payment and its audit',async()=>{
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.upload(u.ADMIN,{projectId,documentType:'Payment evidence',name:'receipt.pdf',mime:'application/pdf',size:10,key:'receipt'});
 const batch=db.batch.bind(db);let raced=false;
 db.batch=async statements=>{
  if(!raced&&statements[0].sql.startsWith('INSERT INTO records')&&statements[0].args[1]==='payment'){
   raced=true;await s.act(u.ADMIN,'document.delete',{id,version:1});
  }
  return batch(statements);
 };
 await assert.rejects(s.act(u.FINANCE,'payment.create',{projectId,evidenceId:id,amount:100,reference:'PAY-RACE'}),error=>error.status===409);
 assert.ok(raced);assert.equal((await s.all("SELECT * FROM records WHERE kind='payment'")).length,0);
 assert.equal((await s.all("SELECT * FROM audit WHERE action='payment.created'")).length,0);
});

test('document deletion racing with a review does not remove the reviewed document or create a deletion audit',async()=>{
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.upload(u.ADMIN,{projectId,documentType:'Electricity bill',name:'bill.pdf',mime:'application/pdf',size:10,key:'bill'});
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const batch=db.batch.bind(db);let raced=false;
 db.batch=async statements=>{
  if(!raced&&statements[0].sql.startsWith("UPDATE records SET status='Deleted'")){
   raced=true;await s.act(u.VERIFIER,'record.update',{id,status:'Verified'});
  }
  return batch(statements);
 };
 await assert.rejects(s.act(u.ADMIN,'document.delete',{id,version:1}),error=>error.status===409);
 assert.ok(raced);assert.equal((await s.one('SELECT * FROM records WHERE id=?',id)).status,'Verified');
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).version,project.version);
 assert.equal((await s.all("SELECT * FROM audit WHERE action='document.delete'")).length,0);
});

test('document deletion racing with a paid payout rolls back the payout and payment reference',async()=>{
 const {db,s,u}=await setup();const {projectId}=await createProject(s,u);
 const id=await s.upload(u.ADMIN,{projectId,documentType:'Payment evidence',name:'receipt.pdf',mime:'application/pdf',size:10,key:'receipt'});
 const payout=await s.createRecord(u.ADMIN,'payout',projectId,'Pending',{},10000);
 const batch=db.batch.bind(db);let raced=false;
 db.batch=async statements=>{
  if(!raced&&statements[0].sql.startsWith('UPDATE records SET status=?')&&statements[0].args[0]==='Paid'){
   raced=true;await s.act(u.ADMIN,'document.delete',{id,version:1});
  }
  return batch(statements);
 };
 await assert.rejects(s.act(u.FINANCE,'record.update',{id:payout,status:'Paid',reference:'PAYOUT-RACE',evidenceId:id}),error=>error.status===409);
 assert.ok(raced);assert.equal((await s.one('SELECT * FROM records WHERE id=?',payout)).status,'Pending');
 assert.equal((await s.all("SELECT * FROM payment_references WHERE reference='PAYOUT-RACE'")).length,0);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='payout.updated'",payout)).length,0);
});


test('customer payment mode is editable after conversion and completion, retaining payments and history',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 await s.act(u.MANAGER,'project.update',{id:projectId,requiredApprovals:['DISCOM approval','Bank approval']});
 const approvalId=await s.createRecord(u.MANAGER,'approval',projectId,'Approved',{name:'Bank approval',reference:'BANK-EXISTING',history:[{status:'Approved'}]});
 const evidenceId=await s.upload(u.FINANCE,{projectId,documentType:'Payment evidence',name:'receipt.pdf',mime:'application/pdf',size:100,key:'payment-mode-test'});
 const paymentId=await s.act(u.FINANCE,'payment.create',{projectId,amount:1000,reference:'MODE-PAYMENT',method:'Bank transfer',evidenceId});
 const payment=await s.one('SELECT * FROM records WHERE id=?',paymentId);
 const approval=await s.one('SELECT * FROM records WHERE id=?',approvalId);
 for(const status of ['Survey','Completed','Cancelled']){
  await s.run('UPDATE projects SET status=? WHERE id=?',status,projectId);
  for(const [index,finance] of ['Cash','Finance'].entries()){
   const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
   const projectBefore=await s.one('SELECT * FROM projects WHERE id=?',projectId);
   await s.act(index?u.MANAGER:u.SALES,'lead.profile',{id:leadId,version:before.version,finance});
   const saved=await s.one('SELECT * FROM leads WHERE id=?',leadId);
   const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
   assert.equal(saved.data.finance,finance);assert.equal(project.data.finance,finance);
   assert.equal(project.status,status);assert.deepEqual(project.data.phases,projectBefore.data.phases);
   assert.deepEqual(project.data.requiredApprovals,finance==='Cash'?['DISCOM approval']:['DISCOM approval','Bank approval']);
   assert.equal(saved.status,'Converted');assert.equal(saved.assigned_to,before.assigned_to);
   assert.equal(saved.version,before.version+1);assert.equal(project.version,projectBefore.version+1);
   assert.match(saved.data.activities.at(-1).note,new RegExp(`→ ${finance}`));
   assert.deepEqual(await s.one('SELECT * FROM records WHERE id=?',paymentId),payment);
   assert.deepEqual(await s.one('SELECT * FROM records WHERE id=?',approvalId),approval);
   const audit=await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.profile'",leadId);
   assert.ok(audit.some(row=>JSON.parse(row.detail).paymentMode.to===finance));
   const timeline=(await s.snapshot(u.ADMIN)).projects.find(row=>row.id===projectId);
   assert.equal(timeline.data.finance,finance);
  }
 }
});

test('switching a legacy Cash waiver to Finance resumes pending bank review with its history',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 let project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const approvalId=await s.act(u.MANAGER,'project.approval',{id:projectId,version:project.version,name:'Bank approval',status:'Cash'});
 const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 const approval=await s.one('SELECT * FROM records WHERE id=?',approvalId);
 await s.act(u.ADMIN,'lead.profile',{id:leadId,version:before.version,finance:'Finance'});
 project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const updated=await s.one('SELECT * FROM records WHERE id=?',approvalId);
 assert.equal(project.data.finance,'Finance');assert.deepEqual(project.data.requiredApprovals,['Bank approval']);
 assert.equal(updated.status,'Submitted');assert.equal(updated.data.reference,approval.data.reference);
 assert.deepEqual(updated.data.history.slice(0,-1),approval.data.history);
 assert.equal(updated.data.history.at(-1).status,'Submitted');assert.equal(updated.version,approval.version+1);
 const {projectTimelineSteps}=await import('../lib/project-progress.mjs');
 assert.equal(projectTimelineSteps(project,[updated]).find(step=>step.id==='approval-Bank approval').status,'Pending');
});

test('payment mode edits validate values, enforce access and leave all records unchanged on stale saves',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 for(const finance of ['', 'Other', null, 1])await assert.rejects(s.act(u.ADMIN,'lead.profile',{id:leadId,version:before.version,finance}));
 for(const role of ['CUSTOMER','PARTNER','TECHNICAL','VERIFIER','FINANCE'])await assert.rejects(s.act(u[role],'lead.profile',{id:leadId,version:before.version,finance:'Cash'}),error=>error.status===403);
 await assert.rejects(s.act({...u.SALES,id:'unassigned'},'lead.profile',{id:leadId,version:before.version,finance:'Cash'}),error=>error.status===403);
 await s.act(u.ADMIN,'lead.profile',{id:leadId,version:before.version,finance:'Cash'});
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await assert.rejects(s.act(u.ADMIN,'lead.profile',{id:leadId,version:before.version,finance:'Finance'}),error=>error.status===409);
 assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),project);
 const saved=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.ADMIN,'lead.profile',{id:leadId,version:saved.version,finance:'Cash'});
 assert.deepEqual(await s.one('SELECT * FROM leads WHERE id=?',leadId),saved);
});

test('a concurrent profile save cannot partially change payment mode, approvals or audit',async()=>{
 const {db,s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 const project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const approvalId=await s.act(u.MANAGER,'project.approval',{id:projectId,version:project.version,name:'Bank approval',status:'Cash'});
 const before=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 const savedProject=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const approval=await s.one('SELECT * FROM records WHERE id=?',approvalId);
 const batch=db.batch.bind(db);let raced=false;
 db.batch=async statements=>{
  if(!raced&&statements[0].sql.startsWith('UPDATE leads SET name=')){
   raced=true;await s.run('UPDATE leads SET version=version+1 WHERE id=?',leadId);
  }
  return batch(statements);
 };
 await assert.rejects(s.act(u.ADMIN,'lead.profile',{id:leadId,version:before.version,finance:'Finance'}),error=>error.status===409);
 assert.ok(raced);assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),savedProject);
 assert.deepEqual(await s.one('SELECT * FROM records WHERE id=?',approvalId),approval);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.profile'",leadId)).length,0);
});

test('payment mode corrections leave archived projects intact and reconcile older project mismatches',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 let project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.act(u.ADMIN,'project.delete',{id:projectId,version:project.version});
 project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 let customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.ADMIN,'lead.edit',{id:leadId,version:customer.version,finance:'Cash'});
 assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),project);
 const activeId=await s.act(u.ADMIN,'project.create',{leadId});
 await s.run("UPDATE projects SET data=json_set(data,'$.finance','Finance','$.requiredApprovals',json('[\"Bank approval\"]')) WHERE id=?",activeId);
 customer=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 await s.act(u.ADMIN,'lead.profile',{id:leadId,version:customer.version,finance:'Cash'});
 const active=await s.one('SELECT * FROM projects WHERE id=?',activeId);
 assert.equal(active.data.finance,'Cash');assert.deepEqual(active.data.requiredApprovals,[]);
 assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),project);
});


test('material dispatch saves individual ticks, unchecks, explicit completion and history',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 let p=await get();assert.equal(p.data.materialDispatch,undefined);
 await assert.rejects(s.act(u.TECHNICAL,'project.materials',{id:projectId,version:p.version,status:'Completed'}),/Select the materials/);
 await s.act(u.TECHNICAL,'project.materials',{id:projectId,version:p.version,itemId:'solar_panel',checked:true});
 p=await get();assert.deepEqual(p.data.materialDispatch.items,{solar_panel:true});assert.equal(p.data.materialDispatch.status,'Processing');
 await s.act(u.MANAGER,'project.materials',{id:projectId,version:p.version,itemId:'earthing',checked:true});
 p=await get();await s.act(u.MANAGER,'project.materials',{id:projectId,version:p.version,status:'Completed'});
 p=await get();assert.equal(p.data.materialDispatch.status,'Completed');assert.equal(p.data.materialDispatch.items.battery,undefined);
 await s.act(u.TECHNICAL,'project.materials',{id:projectId,version:p.version,itemId:'solar_panel',checked:false});
 p=await get();assert.deepEqual(p.data.materialDispatch.items,{solar_panel:false,earthing:true});assert.equal(p.data.materialDispatch.status,'Processing');
 await s.act(u.TECHNICAL,'project.materials',{id:projectId,version:p.version,itemId:'earthing',checked:false});
 p=await get();assert.equal(p.data.materialDispatch.status,'Pending');assert.equal(p.data.materialDispatch.history.length,5);
 assert.equal(p.data.materialDispatch.history.at(-1).updatedBy,'TECHNICAL');
 const {projectTimelineHistory}=await import('../lib/project-history.mjs');assert.equal(projectTimelineHistory(p).find(group=>group.id==='material-dispatch').entries.length,5);
 for(const role of ['SALES','CUSTOMER','PARTNER','FINANCE','VERIFIER'])await assert.rejects(s.act(u[role],'project.materials',{id:projectId,version:p.version,itemId:'battery',checked:true}),error=>error.status===403);
 for(const values of [{itemId:'unknown',checked:true},{itemId:'pipe',checked:'true'},{itemId:'pipe'},{checked:true},{}])await assert.rejects(s.act(u.ADMIN,'project.materials',{id:projectId,version:p.version,...values}));
 await assert.rejects(s.act(u.ADMIN,'project.materials',{id:projectId,version:p.version-1,itemId:'pipe',checked:true}),error=>error.status===409);
 assert.deepEqual(await get(),p);
});

test('payment schedule records receipt amounts and dates in paise with a calculated balance and no ledger changes',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const records=await s.all('SELECT * FROM records WHERE project_id=?',projectId);
 const input={financeAmount:'100000.50',firstAmount:'10000.25',firstDate:'2026-01-01',secondAmount:'20000.10',secondDate:'2026-01-02'};
 await s.act(u.FINANCE,'project.finance',{id:projectId,version:p.version,...input,balance:0,history:[],updatedBy:'Forged'});
 const saved=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 assert.equal(saved.data.paymentSchedule.financeAmount,10000050);assert.equal(saved.data.paymentSchedule.firstAmount,1000025);assert.equal(saved.data.paymentSchedule.secondAmount,2000010);assert.equal(saved.data.paymentSchedule.balance,7000015);
 assert.equal(saved.data.paymentSchedule.updatedBy,'FINANCE');assert.equal(saved.data.paymentSchedule.history.length,1);
 assert.deepEqual(await s.all('SELECT * FROM records WHERE project_id=?',projectId),records);
 assert.equal(saved.data.finance,p.data.finance);assert.deepEqual(saved.data.phases,p.data.phases);
 await assert.rejects(s.act(u.FINANCE,'project.finance',{id:projectId,version:p.version,...input}),error=>error.status===409);
 await s.run("UPDATE projects SET status='Completed' WHERE id=?",projectId);
 await s.act(u.MANAGER,'project.finance',{id:projectId,version:saved.version,...input,secondAmount:'90000.25'});
 const completed=await s.one('SELECT * FROM projects WHERE id=?',projectId);assert.equal(completed.status,'Completed');assert.equal(completed.data.paymentSchedule.balance,0);assert.equal(completed.data.paymentSchedule.history.length,2);
});

test('payment schedule rejects invalid amounts, incomplete dates, overpayments and unauthorized writes',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const base={id:projectId,version:p.version,financeAmount:100,firstAmount:20,firstDate:'2026-01-01',secondAmount:30,secondDate:'2026-01-02'};
 for(const patch of [{financeAmount:-1},{financeAmount:'bad'},{firstAmount:0.001},{firstDate:''},{firstDate:'2026-02-30'},{secondDate:'2025-01-01'},{secondDate:'2999-01-01'},{firstAmount:90},{firstAmount:0,firstDate:''},{firstAmount:0}])await assert.rejects(s.act(u.FINANCE,'project.finance',{...base,...patch}));
 for(const role of ['SALES','TECHNICAL','VERIFIER','PARTNER','CUSTOMER'])await assert.rejects(s.act(u[role],'project.finance',base),error=>error.status===403);
 await assert.rejects(s.act({...u.MANAGER,id:'unassigned'},'project.finance',base),error=>error.status===403);
 assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),p);
 await s.run("UPDATE projects SET status='Cancelled' WHERE id=?",projectId);
 await assert.rejects(s.act(u.FINANCE,'project.finance',base),/read-only/);
});

test('off-grid skips the sheet exemptions in server gates and preserves their historical data',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const before=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 await s.run("UPDATE projects SET data=json_set(data,'$.system','Off-grid') WHERE id=?",projectId);
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 let p=await get();
 await assert.rejects(s.act(u.ADMIN,'project.documentation',{id:projectId,version:p.version,status:'Processing',documents:[]}),/not applicable/);
 await assert.rejects(s.act(u.ADMIN,'project.tracking',{id:projectId,version:p.version,stepId:'registration',status:'Completed',quick:true}),/not applicable/);
 await assert.rejects(s.act(u.ADMIN,'project.update',{id:projectId,version:p.version,subsidyStatus:'Completed'}),/not applicable/);
 for(const phase of [4,5])await assert.rejects(s.act(u.ADMIN,'project.update',{id:projectId,version:p.version,phase,phaseStatus:'Completed'}),/not applicable/);
 for(const phase of [0,1,2,3,6]){p=await get();await s.act(u.MANAGER,'project.update',{id:projectId,version:p.version,phase,phaseStatus:'Completed',evidence:phase===6?'Customer signature':''});}
 p=await get();assert.equal(p.data.handover,true);assert.deepEqual(p.data.phases[4],before.data.phases[4]);assert.deepEqual(p.data.phases[5],before.data.phases[5]);
 const {assertCompletion}=await import('../lib/policy.mjs');
 const records=[{kind:'survey',status:'Approved'},{kind:'quote',status:'Accepted'},{kind:'approval',status:'Approved',data:{name:'Bank approval'}}];
 assert.doesNotThrow(()=>assertCompletion(p,records,DEFAULT_SETTINGS));
 for(const system of ['On-grid','Hybrid'])assert.throws(()=>assertCompletion({...p,data:{...p.data,system}},records,DEFAULT_SETTINGS),/Verify the required document/);
 const snapshot=await s.snapshot(u.ADMIN);const saved=snapshot.projects.find(project=>project.id===projectId);assert.equal(saved.data.system,'Off-grid');
});

test('concurrent timeline edits cannot save partial financial details, dispatch ticks or audit entries',async()=>{
 for(const [action,values] of [['project.finance',{financeAmount:100,firstAmount:0,firstDate:'',secondAmount:0,secondDate:''}],['project.materials',{itemId:'pipe',checked:true}]]){
  const {db,s,u}=await setup();const {projectId}=await createProject(s,u);const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
  const batch=db.batch.bind(db);let raced=false;db.batch=async statements=>{if(!raced&&statements[0].sql.startsWith('UPDATE projects SET data=')){raced=true;await s.run('UPDATE projects SET version=version+1 WHERE id=?',projectId);}return batch(statements);};
  await assert.rejects(s.act(u.ADMIN,action,{id:projectId,version:p.version,...values}),error=>error.status===409);
  assert.ok(raced);assert.deepEqual((await s.one('SELECT * FROM projects WHERE id=?',projectId)).data,p.data);
  assert.equal((await s.all('SELECT * FROM audit WHERE entity_id=? AND action=?',projectId,action)).length,0);
 }
});


test('Cash bank approval without a reference works for multiple customers',async()=>{
 const {s,u}=await setup();
 for(const [index,status] of ['Cash','Cash','Processing'].entries()){
  const leadId=await s.act(u.ADMIN,'lead.create',{...lead,mobile:`987654321${index}`,email:`bank-${index}@example.test`});
  const projectId=await s.act(u.ADMIN,'project.create',{leadId});const p=await s.one('SELECT * FROM projects WHERE id=?',projectId);
  const id=await s.act(u.ADMIN,'project.approval',{id:projectId,version:p.version,name:'Bank approval',status});
  const record=await s.one('SELECT * FROM records WHERE id=?',id);assert.equal(record.reference,null);assert.equal(record.data.reference,'');assert.equal(record.status,status);
 }
});


test('converted customer profile switches system type and restores hidden workflow data unchanged',async()=>{
 const {s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 await s.run("UPDATE projects SET data=json_set(data,'$.tracking',json(?),'$.documentation',json(?),'$.subsidy',json(?)) WHERE id=?",JSON.stringify({workflowVersion:2,steps:{registration:{status:'Completed',reference:'REG-KEPT'}}}),JSON.stringify({status:'Processing',history:[{status:'Processing'}]}),JSON.stringify({status:'Completed',note:'SUB-KEPT'}),projectId);
 const before=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const docId=await s.upload(u.ADMIN,{projectId,documentType:'Electricity bill',name:'bill.pdf',mime:'application/pdf',size:100,key:'system-type-keep'});
 const document=await s.one('SELECT * FROM records WHERE id=?',docId);
 for(const [index,system] of ['Off-grid','Hybrid','On-grid'].entries()){
  const leadBefore=await s.one('SELECT * FROM leads WHERE id=?',leadId);
  await s.act(index===0?u.SALES:u.MANAGER,'lead.profile',{id:leadId,version:leadBefore.version,system});
  const customer=await s.one('SELECT * FROM leads WHERE id=?',leadId),project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
  assert.equal(customer.data.system,system);assert.equal(project.data.system,system);assert.equal(customer.status,'Converted');
  for(const key of ['tracking','documentation','subsidy','phases','finance','requiredApprovals'])assert.deepEqual(project.data[key],before.data[key]);
  assert.deepEqual(await s.one('SELECT * FROM records WHERE id=?',docId),document);
  const {projectTimelineSteps}=await import('../lib/project-progress.mjs');
  const steps=projectTimelineSteps(project,[document],DEFAULT_SETTINGS.requiredDocuments);
  for(const label of ['Documentation','Customer Registration','Net Metering','DCR Registration','Subsidy'])assert.equal(steps.some(step=>step.label===label),system!=='Off-grid');
  assert.ok(steps.some(step=>step.label==='Bank approval'));
  assert.match(customer.data.activities.at(-1).note,new RegExp(`System type: .* → ${system}`));
 }
 const logs=await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.profile'",leadId);assert.equal(logs.length,3);assert.ok(logs.some(log=>JSON.parse(log.detail).systemType.to==='Off-grid'));
 const saved=await s.one('SELECT * FROM leads WHERE id=?',leadId);
 for(const system of ['',null,'Other'])await assert.rejects(s.act(u.ADMIN,'lead.profile',{id:leadId,version:saved.version,system}));
 await assert.rejects(s.act(u.PARTNER,'lead.profile',{id:leadId,version:saved.version,system:'Off-grid'}),error=>error.status===403);
 await assert.rejects(s.act(u.ADMIN,'lead.profile',{id:leadId,version:saved.version-1,system:'Off-grid'}),error=>error.status===409);
 await s.run("UPDATE projects SET status='Completed' WHERE id=?",projectId);
 await s.act(u.ADMIN,'lead.profile',{id:leadId,version:saved.version,system:'Off-grid'});
 assert.equal((await s.one('SELECT * FROM projects WHERE id=?',projectId)).status,'Completed');
});

test('system type profile changes are atomic during a concurrent customer edit',async()=>{
 const {db,s,u}=await setup();const {leadId,projectId}=await createProject(s,u);
 const customer=await s.one('SELECT * FROM leads WHERE id=?',leadId),project=await s.one('SELECT * FROM projects WHERE id=?',projectId);
 const batch=db.batch.bind(db);let raced=false;
 db.batch=async statements=>{if(!raced&&statements[0].sql.startsWith('UPDATE leads SET name=')){raced=true;await s.run('UPDATE leads SET version=version+1 WHERE id=?',leadId);}return batch(statements);};
 await assert.rejects(s.act(u.ADMIN,'lead.profile',{id:leadId,version:customer.version,system:'Off-grid'}),error=>error.status===409);
 assert.ok(raced);assert.deepEqual(await s.one('SELECT * FROM projects WHERE id=?',projectId),project);
 assert.equal((await s.all("SELECT * FROM audit WHERE entity_id=? AND action='lead.profile'",leadId)).length,0);
});

test('customer names accompany project approvals, timeline and completion notifications without expanding access',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 await s.run('DELETE FROM notifications');
 const get=()=>s.one('SELECT * FROM projects WHERE id=?',projectId);
 let p=await get();await s.act(u.ADMIN,'project.approval',{id:projectId,version:p.version,name:'Bank approval',status:'Approved'});
 const approvalMessages=await s.all('SELECT * FROM notifications WHERE entity_id=?',projectId);
 assert.ok(approvalMessages.length);assert.ok(approvalMessages.every(row=>row.message===`Customer: ${lead.name}\nBank approval: Approved`));
 assert.ok(approvalMessages.some(row=>row.user_id===u.MANAGER.id));assert.ok(!approvalMessages.some(row=>row.user_id===u.FINANCE.id));
 const before=approvalMessages.length;
 await assert.rejects(s.act(u.ADMIN,'project.approval',{id:projectId,version:p.version,name:'Bank approval',status:'Submitted'}),e=>e.status===409);
 assert.equal((await s.all('SELECT * FROM notifications WHERE entity_id=?',projectId)).length,before);
 p=await get();await s.act(u.ADMIN,'project.tracking',{id:projectId,version:p.version,stepId:'site_survey',status:'Completed',quick:true});
 assert.ok((await s.snapshot(u.MANAGER)).notifications.some(n=>n.message===`Customer: ${lead.name}\nSite Survey: Completed`));
 p=await get();await s.act(u.ADMIN,'project.update',{id:projectId,version:p.version,status:'Completed'});
 p=await get();assert.equal(p.status,'Completed');const completedAt=p.data.completedAt;assert.ok(completedAt);
 for(const role of ['ADMIN','PARTNER','CUSTOMER','SALES','MANAGER','TECHNICAL','VERIFIER'])assert.ok((await s.snapshot(u[role])).projects.some(project=>project.id===projectId&&project.status==='Completed'));
 assert.ok((await s.snapshot(u.MANAGER)).notifications.some(n=>n.message.includes(`Customer: ${lead.name}\nProject updated: Completed`)));
 // Repeated completion does not rewrite the completion date; reopening exits the completed collection.
 await s.act(u.ADMIN,'project.update',{id:projectId,version:p.version,status:'Completed'});p=await get();assert.equal(p.data.completedAt,completedAt);
 await s.act(u.ADMIN,'project.update',{id:projectId,version:p.version,status:'Installation'});
 assert.equal((await get()).data.completedAt,undefined);assert.ok(!(await s.snapshot(u.PARTNER)).projects.some(project=>project.id===projectId&&project.status==='Completed'));
});

test('customer-linked task notifications and reminders retain context without granting project access',async()=>{
 const {s,u}=await setup();const {projectId}=await createProject(s,u);
 const employee={...u.TECHNICAL,id:'other-tech',email:'other-tech@example.test',name:'Other technician'};
 await s.run("INSERT INTO users(id,email,name,role,status,profile,created_at) VALUES(?,?,?,?,?,'{}',?)",employee.id,employee.email,employee.name,employee.role,'Active',new Date().toISOString());
 const id=await s.act(u.ADMIN,'task.create',{projectId,title:'Follow up on approval',description:'Call the bank',assigneeId:employee.id,dueDate:'2000-01-01',priority:'High'});
 let task=await s.one('SELECT * FROM records WHERE id=?',id);assert.equal(task.data.customerName,lead.name);assert.equal(task.data.projectId,projectId);
 const assigned=await s.snapshot(employee);const notices=assigned.notifications.filter(n=>n.entity_id===id);
 assert.equal(notices.length,2);assert.ok(notices.every(n=>n.message.startsWith(`Customer: ${lead.name}\nTask `)));
 assert.ok(assigned.records.some(row=>row.id===id));assert.ok(!assigned.projects.some(row=>row.id===projectId));
 await assert.rejects(s.act(employee,'task.update',{id,version:task.version,projectId:''}));
 await s.act(employee,'task.update',{id,version:task.version,status:'In Progress'});
 assert.ok((await s.snapshot(u.ADMIN)).notifications.some(n=>n.entity_id===id&&n.message===`Customer: ${lead.name}\nTask updated: Follow up on approval`));
 task=await s.one('SELECT * FROM records WHERE id=?',id);await s.act(u.ADMIN,'task.update',{id,version:task.version,projectId:''});
 task=await s.one('SELECT * FROM records WHERE id=?',id);assert.equal(task.data.customerName,'');assert.equal(task.data.projectId,'');
 await assert.rejects(s.act(u.ADMIN,'task.create',{projectId:'missing',title:'Invalid',description:'',assigneeId:u.SALES.id,dueDate:'2000-01-01',priority:'Normal'}),e=>e.status===404);
});

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import { adaptDatabase } from '../lib/database.mjs';
import { migrate } from '../lib/migrations.mjs';
import { Business } from '../lib/business.mjs';
import { submitPartnerEnquiry } from '../lib/partner-enquiries.mjs';
import { submitPublicEnquiry } from '../lib/enquiries.mjs';
import { notificationDetails } from '../lib/notification-context.mjs';
import { createAccount } from '../lib/accounts.mjs';

const clients = [];
after(() => clients.forEach(client => client.close()));
async function setup() {
  const client = createClient({ url: ':memory:' }); clients.push(client); await migrate(client);
  const db = adaptDatabase(client), service = new Business(db), users = {};
  for (const role of ['ADMIN', 'SALES', 'MANAGER', 'PARTNER', 'CUSTOMER', 'FINANCE', 'TECHNICAL', 'VERIFIER']) {
    await service.run('INSERT INTO users(id,email,name,role,status,profile,created_at) VALUES(?,?,?,?,?, ?,?)', role, `${role.toLowerCase()}@example.test`, role, role, 'Active', '{}', new Date().toISOString());
    users[role] = await service.one('SELECT * FROM users WHERE id=?', role);
  }
  return { db, service, users };
}
const enquiry = { name: 'Test Partner', mobile: '+91 98765 43210', email: 'PARTNER@example.test', city: 'Lucknow', state: 'Uttar Pradesh', company: 'Test business', occupation: 'Shop owner', partnerType: 'Agent / Referral partner', message: 'Please explain the partnership.', contactConsent: true };

test('public B2B enquiry persists independently, notifies administrators and is private to them', async () => {
  const { db, service, users } = await setup();
  await submitPublicEnquiry(db, { name: enquiry.name, mobile: enquiry.mobile, email: enquiry.email, city: enquiry.city, property: 'Residential' });
  assert.deepEqual(await submitPartnerEnquiry(service, { ...enquiry, status: 'Onboarded', ownerId: 'PARTNER', role: 'ADMIN' }), { ok: true });
  const admin = await service.snapshot(users.ADMIN), record = admin.records.find(row => row.kind === 'partner-enquiry');
  assert.equal(record.status, 'New'); assert.equal(record.owner_id, 'ADMIN'); assert.equal(record.project_id, null);
  assert.equal(record.data.mobile, '9876543210'); assert.equal(record.data.email, 'partner@example.test'); assert.equal(record.data.role, undefined);
  assert.equal(record.data.contactConsent.accepted, true); assert.ok(record.data.contactConsent.at);
  assert.equal(admin.leads.length, 1, 'B2B application must not become a customer lead');
  const notifications = admin.notifications.filter(row => row.entity_id === record.id); assert.equal(notifications.length, 1);
  assert.equal(notificationDetails(notifications[0], admin).partnerEnquiry.id, record.id);
  assert.equal(admin.audit.find(row => row.entity_id === record.id).actor_name, 'Website visitor');
  for (const role of Object.keys(users).filter(role => role !== 'ADMIN')) {
    const snapshot = await service.snapshot(users[role]);
    assert.equal(snapshot.records.some(row => row.id === record.id), false, role);
    assert.equal(snapshot.notifications.some(row => row.entity_id === record.id), false, role);
    assert.deepEqual(snapshot.peopleProfiles, [], role);
    await assert.rejects(service.act(users[role], 'partner-enquiry.update', { id: record.id, version: 1, status: 'Contacted' }), error => error.status === 403);
    await assert.rejects(service.act(users[role], 'record.update', { id: record.id, version: 1, status: 'Approved' }));
  }
});

test('creating a partner from an enquiry links both records atomically and preserves contact details', async()=>{
  const {db,service,users}=await setup();await submitPartnerEnquiry(service,enquiry);
  const record=(await service.all("SELECT * FROM records WHERE kind='partner-enquiry'"))[0];
  const input={name:'Accepted agent',email:'new-agent@example.test',role:'PARTNER',password:'Test-account-password-2026!',enquiryId:record.id,enquiryVersion:record.version};
  const id=await createAccount(db,users.ADMIN,input), account=await service.one('SELECT * FROM users WHERE id=?',id), saved=await service.one('SELECT * FROM records WHERE id=?',record.id);
  assert.equal(account.status,'Pending');assert.equal(account.profile.mobile,'9876543210');assert.equal(account.profile.company,enquiry.company);assert.equal(account.profile.partnerEnquiryId,record.id);
  assert.equal(saved.data.accountId,id);assert.equal(saved.status,'Onboarded');assert.equal(saved.version,2);assert.equal(saved.data.history.at(-1).status,'Onboarded');
  assert.ok((await service.snapshot(users.ADMIN)).peopleProfiles.some(p=>p.id===id&&p.stats.total===0));
  await assert.rejects(createAccount(db,users.ADMIN,{...input,email:'another@example.test',enquiryVersion:2}),e=>e.status===409);
  await assert.rejects(service.act(users.ADMIN,'user.update',{id,role:'PARTNER',status:'Active'}),/KYC/);
  assert.equal((await service.all('SELECT * FROM local_credentials WHERE user_id=?',id)).length,1);
});

test('stale, unauthorized and wrong-role enquiry account creation leaves no partial records',async()=>{
  const {db,service,users}=await setup();await submitPartnerEnquiry(service,enquiry);
  const record=(await service.all("SELECT * FROM records WHERE kind='partner-enquiry'"))[0];
  const input={name:'Agent',email:'new-agent@example.test',role:'PARTNER',password:'Test-account-password-2026!',enquiryId:record.id,enquiryVersion:record.version};
  await assert.rejects(createAccount(db,users.SALES,input),e=>e.status===403);
  await assert.rejects(createAccount(db,users.ADMIN,{...input,role:'ADMIN'}));
  await service.act(users.ADMIN,'partner-enquiry.update',{id:record.id,version:1,status:'Contacted'});
  await assert.rejects(createAccount(db,users.ADMIN,input),e=>e.status===409);
  await assert.rejects(createAccount(db,users.ADMIN,{...input,enquiryVersion:2,email:users.PARTNER.email}));
  assert.equal((await service.all('SELECT * FROM users')).length,8);
  assert.equal((await service.all('SELECT * FROM local_credentials')).length,0);
  assert.equal((await service.one('SELECT * FROM records WHERE id=?',record.id)).data.accountId,undefined);
});

test('two admins racing to create an account produce only one linked account',async()=>{
  const {db,service,users}=await setup();await submitPartnerEnquiry(service,enquiry);
  const record=(await service.all("SELECT * FROM records WHERE kind='partner-enquiry'"))[0];
  const input={name:'Agent',role:'PARTNER',password:'Test-account-password-2026!',enquiryId:record.id,enquiryVersion:1};
  const results=await Promise.allSettled(['one','two'].map(name=>createAccount(db,users.ADMIN,{...input,email:`${name}@example.test`})));
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  assert.equal((await service.all('SELECT * FROM users')).length,9);
  assert.equal((await service.all('SELECT * FROM local_credentials')).length,1);
  assert.equal((await service.one('SELECT * FROM records WHERE id=?',record.id)).data.history.length,1);
});

test('B2B retries do not duplicate records or notifications, and cannot overwrite applicant information', async () => {
  const { service } = await setup();
  await Promise.all([submitPartnerEnquiry(service, enquiry), submitPartnerEnquiry(service, { ...enquiry, mobile: '9876543210' })]);
  await submitPartnerEnquiry(service, { ...enquiry, name: 'Changed name', message: 'Overwrite' });
  const records = await service.all("SELECT * FROM records WHERE kind='partner-enquiry'"); assert.equal(records.length, 1);
  assert.equal(records[0].data.name, enquiry.name);
  assert.equal((await service.all('SELECT * FROM notifications')).length, 1);
  assert.equal((await service.all("SELECT * FROM audit WHERE action='partner-enquiry.received'")).length, 1);
});

test('B2B validation, consent, honeypot, active admin requirement and rate limits are enforced', async () => {
  const { service } = await setup();
  for (const invalid of [{ mobile: '1234567890' }, { contactConsent: false }, { contactConsent: undefined }, { website: 'bot' }, { partnerType: 'Admin' }, { name: ' ' }, { city: '' }, { state: '' }, { message: 'x'.repeat(2001) }]) await assert.rejects(submitPartnerEnquiry(service, { ...enquiry, ...invalid }));
  assert.equal((await service.all('SELECT * FROM records')).length, 0);
  await service.run("UPDATE users SET status='Suspended' WHERE role='ADMIN'");
  await assert.rejects(submitPartnerEnquiry(service, enquiry), error => error.status === 503);
  await service.run("UPDATE users SET status='Active' WHERE role='ADMIN'");
  for (let i = 0; i < 4; i++) await submitPartnerEnquiry(service, enquiry);
  await assert.rejects(submitPartnerEnquiry(service, enquiry), error => error.status === 429);
});

test('admin follow-up retains history, rejects stale writes, and does not create or activate accounts', async () => {
  const { service, users } = await setup();
  await submitPartnerEnquiry(service, enquiry);
  const record = (await service.all("SELECT * FROM records WHERE kind='partner-enquiry'"))[0];
  const action = { id: record.id, version: record.version, status: 'Contacted', note: 'Called; awaiting details.' };
  await service.act(users.ADMIN, 'partner-enquiry.update', action);
  await assert.rejects(service.act(users.ADMIN, 'partner-enquiry.update', action), error => error.status === 409);
  await assert.rejects(service.act(users.ADMIN, 'partner-enquiry.update', { ...action, version: 2, status: 'Active' }));
  await service.act(users.ADMIN, 'partner-enquiry.update', { ...action, version: 2, status: 'Under Review', note: 'Reviewing business information.' });
  const saved = await service.one('SELECT * FROM records WHERE id=?', record.id);
  assert.equal(saved.version, 3); assert.equal(saved.data.history.length, 2); assert.equal(saved.data.message, enquiry.message);
  assert.equal(saved.data.history[0].note, action.note);
  assert.equal((await service.all("SELECT * FROM audit WHERE action='partner-enquiry.updated'")).length, 2);
  assert.equal((await service.all('SELECT * FROM users')).length, 8);
});

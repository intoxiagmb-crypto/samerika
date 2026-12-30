import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { assert, requireRole } from './policy.mjs';
import { PARTNER_TYPES, PARTNER_ENQUIRY_STATUSES } from './partner-options.mjs';

export const partnerEnquirySchema = z.object({
  name: z.string().trim().min(2).max(120),
  mobile: z.string().transform(value => value.replace(/[\s()+-]/g, '').replace(/^91(?=\d{10}$)/, '')).refine(value => /^[6-9]\d{9}$/.test(value), 'Enter a valid 10-digit Indian mobile number.'),
  email: z.union([z.string().trim().email().max(254), z.literal('')]).default('').transform(value => value.toLowerCase()),
  company: z.string().trim().max(150).default(''),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  partnerType: z.enum(PARTNER_TYPES),
  occupation: z.string().trim().max(120).default(''),
  message: z.string().trim().max(2000).default(''),
  contactConsent: z.literal(true),
  website: z.string().max(0).default(''),
});

// Partner recruitment is independent of customer leads and their referral ownership.
export async function submitPartnerEnquiry(service, input) {
  const data = partnerEnquirySchema.parse(input);
  const time = Date.now(), expires = time + 15 * 60 * 1000;
  const digest = createHash('sha256').update(data.mobile).digest('hex');
  const buckets = [[`b2b:phone:${digest}`, 5], ['b2b:global', 150]];
  await service.db.batch([
    service.stmt("DELETE FROM request_limits WHERE key LIKE 'b2b:%' AND expires_at<?", time),
    ...buckets.map(([key]) => service.stmt('INSERT INTO request_limits(key,count,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires_at<=? THEN 1 ELSE count+1 END,expires_at=CASE WHEN expires_at<=? THEN ? ELSE expires_at END', key, expires, time, time, expires)),
  ]);
  for (const [key, maximum] of buckets) {
    const limit = await service.one('SELECT count FROM request_limits WHERE key=?', key);
    assert(limit && limit.count <= maximum, 'Too many enquiries. Please try again in 15 minutes.', 429);
  }
  const admins = await service.all("SELECT id FROM users WHERE role='ADMIN' AND status='Active' ORDER BY created_at");
  assert(admins.length, 'Enquiries are temporarily unavailable. Please try again later.', 503);
  const id = `B2B-${randomUUID()}`, at = new Date().toISOString();
  const contact = { ...data };
  delete contact.website;
  delete contact.contactConsent;
  const details = { ...contact, source: 'B2B Semrika', contactConsent: { accepted: true, at }, history: [] };
  await service.db.batch([
    service.stmt("INSERT INTO records(id,kind,project_id,owner_id,status,amount,reference,data,created_at,updated_at,version) VALUES(?,'partner-enquiry',NULL,?,'New',0,?,?,?,?,1) ON CONFLICT(kind,reference) DO NOTHING", id, admins[0].id, digest, JSON.stringify(details), at, at),
    service.stmt("INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) SELECT ?,?,?,'partner-enquiry.received',?,? WHERE EXISTS(SELECT 1 FROM records WHERE id=?)", randomUUID(), admins[0].id, id, JSON.stringify({ source: 'B2B Semrika', actor: 'Website visitor' }), at, id),
    ...admins.map(admin => service.stmt('INSERT INTO notifications(id,user_id,message,entity_id,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE id=?)', randomUUID(), admin.id, `New B2B partner enquiry from ${data.name}`, id, at, id)),
  ]);
  return { ok: true };
}

export async function updatePartnerEnquiry(service, user, input) {
  requireRole(user, ['ADMIN']);
  const data = z.object({ id: z.string().min(1), version: z.number().int().positive(), status: z.enum(PARTNER_ENQUIRY_STATUSES), note: z.string().trim().max(2000).default('') }).parse(input);
  const record = await service.one("SELECT * FROM records WHERE id=? AND kind='partner-enquiry'", data.id);
  assert(record, 'Partner enquiry not found.', 404);
  assert(record.version === data.version, 'Enquiry changed. Refresh and try again.', 409);
  const at = new Date().toISOString(), changeId = randomUUID();
  const details = { ...record.data, changeId, history: [...record.data.history, { status: data.status, note: data.note, by: user.name, at }] };
  const result = await service.db.batch([
    service.stmt("UPDATE records SET status=?,data=?,updated_at=?,version=version+1 WHERE id=? AND kind='partner-enquiry' AND version=?", data.status, JSON.stringify(details), at, record.id, record.version),
    service.stmt("INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) SELECT ?,?,?,'partner-enquiry.updated',?,? WHERE EXISTS(SELECT 1 FROM records WHERE id=? AND json_extract(data,'$.changeId')=?)", randomUUID(), user.id, record.id, JSON.stringify({ from: record.status, to: data.status, note: data.note }), at, record.id, changeId),
  ]);
  assert(result[0].meta.changes === 1, 'Enquiry changed. Refresh and try again.', 409);
  return record.id;
}

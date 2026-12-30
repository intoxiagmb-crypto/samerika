import { accountName } from './brand-name.mjs';
import { z } from 'zod';
import { hashPasswordAsync } from './local-auth.mjs';
import { ROLES, requireRole, assert } from './policy.mjs';

const accountSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  name: z.string().trim().min(1).max(120),
  role: z.enum(ROLES),
  password: z.string().min(12, 'Use at least 12 characters.').max(256),
  enquiryId: z.string().min(1).optional(),
  enquiryVersion: z.number().int().positive().optional(),
});

export async function createAccount(db, actor, input) {
  requireRole(actor, ['ADMIN']);
  const data = accountSchema.parse(input);
  let enquiry;
  if (data.enquiryId) {
    assert(data.role === 'PARTNER', 'A partner enquiry can only create a partner account.');
    enquiry = await db.prepare("SELECT * FROM records WHERE id=? AND kind='partner-enquiry'").bind(data.enquiryId).first();
    assert(enquiry, 'Partner enquiry not found.', 404);
    enquiry = { ...enquiry, data: JSON.parse(enquiry.data) };
    assert(!enquiry.data.accountId, 'This enquiry already has an account. Open its profile.', 409);
    assert(enquiry.version === data.enquiryVersion, 'Enquiry changed. Refresh and try again.', 409);
  }
  const id = crypto.randomUUID(), at = new Date().toISOString();
  const { salt, hash } = await hashPasswordAsync(data.password);
  if (enquiry) {
    const profile = { mobile: enquiry.data.mobile, company: enquiry.data.company, city: enquiry.data.city, state: enquiry.data.state, partnerEnquiryId: enquiry.id };
    const details = { ...enquiry.data, accountId: id, accountCreatedAt: at, accountCreatedBy: actor.id, history: [...enquiry.data.history, { status: 'Onboarded', note: 'Partner account created. KYC verification and activation are pending.', by: actor.name, at }] };
    // The version check and every related write share one atomic transaction.
    // A second administrator cannot create another account for this enquiry.
    const result = await db.batch([
      db.prepare("INSERT INTO users(id,email,name,role,status,profile,created_at) SELECT ?,?,?,'PARTNER','Pending',?,? FROM records WHERE id=? AND kind='partner-enquiry' AND version=? AND json_extract(data,'$.accountId') IS NULL").bind(id, data.email, accountName(data.name, data.role), JSON.stringify(profile), at, enquiry.id, data.enquiryVersion),
      db.prepare('INSERT INTO local_credentials(user_id,salt,password_hash) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM users WHERE id=?)').bind(id, salt, hash, id),
      db.prepare('INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM users WHERE id=?)').bind(crypto.randomUUID(), actor.id, id, 'user.created', JSON.stringify({ role: data.role, enquiryId: enquiry.id }), at, id),
      db.prepare("UPDATE records SET status='Onboarded',data=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND EXISTS(SELECT 1 FROM users WHERE id=?)").bind(JSON.stringify(details), at, enquiry.id, data.enquiryVersion, id),
      db.prepare('INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM users WHERE id=?)').bind(crypto.randomUUID(), actor.id, enquiry.id, 'partner-enquiry.account_created', JSON.stringify({ accountId: id }), at, id),
    ]);
    assert(result[0].meta.changes === 1, 'Enquiry changed or already has an account. Refresh and try again.', 409);
    return id;
  }
  await db.batch([
    db.prepare("INSERT INTO users(id,email,name,role,status,profile,created_at) VALUES(?,?,?,?,?,'{}',?)").bind(id, data.email, accountName(data.name,data.role), data.role, data.role === 'PARTNER' ? 'Pending' : 'Active', at),
    db.prepare('INSERT INTO local_credentials(user_id,salt,password_hash) VALUES(?,?,?)').bind(id, salt, hash),
    db.prepare('INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(), actor.id, id, 'user.created', JSON.stringify({ role: data.role }), at),
  ]);
  return id;
}

export async function resetAccountPassword(db, actor, { id, password }) {
  requireRole(actor, ['ADMIN']);
  z.string().min(12).max(256).parse(password);
  assert(await db.prepare('SELECT id FROM users WHERE id=?').bind(id).first(), 'User not found.', 404);
  const { salt, hash } = await hashPasswordAsync(password);
  await db.batch([
    db.prepare('INSERT INTO local_credentials(user_id,salt,password_hash) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash').bind(id, salt, hash),
    db.prepare('DELETE FROM local_sessions WHERE user_id=?').bind(id),
    db.prepare('INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(), actor.id, id, 'user.password_reset', '{}', new Date().toISOString()),
  ]);
  return id;
}

export async function bootstrapAdministrator(client, input) {
  const data = accountSchema.parse({ ...input, role: 'ADMIN' });
  const tx = await client.transaction('write');
  try {
    assert(!(await tx.execute("SELECT id FROM users WHERE role='ADMIN' LIMIT 1")).rows.length, 'An administrator already exists. Use People & partners to manage accounts.', 409);
    const id = crypto.randomUUID(), { salt, hash } = await hashPasswordAsync(data.password);
    await tx.execute({ sql: "INSERT INTO users(id,email,name,role,status,profile,created_at) VALUES(?,?,?,'ADMIN','Active','{}',?)", args: [id, data.email, accountName(data.name,data.role), new Date().toISOString()] });
    await tx.execute({ sql: 'INSERT INTO local_credentials(user_id,salt,password_hash) VALUES(?,?,?)', args: [id, salt, hash] });
    await tx.commit();
    return id;
  } catch (error) { await tx.rollback(); throw error; }
  finally { tx.close(); }
}

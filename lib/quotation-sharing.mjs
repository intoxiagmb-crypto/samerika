import {randomBytes, createHash} from 'node:crypto';
import {Business} from './business.mjs';
import {assert,requireRole} from './policy.mjs';
import {whatsappNumber,quotationWhatsAppUrl} from './quotation-policy.mjs';
const prefix='quotation-share:';
const keyFor=token=>prefix+createHash('sha256').update(token).digest('hex');
const shareable=quote=>['Sent','Accepted'].includes(quote.status);
async function authorizedQuote(db,user,id){
 requireRole(user,['ADMIN','SALES','MANAGER','PARTNER']);
 assert(typeof id==='string'&&id.length>0&&id.length<=100,'Select a quotation.');
 const service=new Business(db);
 const quote=await service.one("SELECT * FROM records WHERE id=? AND kind='quote'",id);
 assert(quote,'Quotation not found.',404);
 await service.access(user,quote.project_id);
 return {service,quote};
}
export async function createQuotationShare(db,user,id,now=Date.now(),origin,{publish=false,chooseRecipient=false}={}){
 const {service,quote}=await authorizedQuote(db,user,id);
 await service.limit(user.id);
 const publishing=!shareable(quote)&&publish;
 if(publishing){requireRole(user,['ADMIN']);assert(['Draft','Approved'].includes(quote.status),'Only draft or approved quotations can be published.');}
 else assert(shareable(quote),'The company administrator must approve and publish this quotation before sharing.');
 const phone=whatsappNumber(quote.data.customerDetails?.mobile);
 assert(phone||chooseRecipient,'The quotation needs a valid customer mobile number before WhatsApp sharing.');
 const expiresAt=Math.min(now+30*86400000,Date.parse(quote.data.validUntil+'T23:59:59+05:30'));
 assert(Number.isFinite(expiresAt)&&expiresAt>now,'This quotation has expired. Create a new quotation before sharing.');
 const token=randomBytes(32).toString('hex');
 const path='/quotation/'+token;
 const pdfPath=path+'/pdf';
 const url=origin?new URL(pdfPath,origin).href:undefined;
 const whatsapp=url?quotationWhatsAppUrl(quote,url,{chooseRecipient}):undefined;
 const recipient={name:quote.data.customerDetails?.name||quote.data.customer,phone};
 if(publishing){
  const changeId=randomBytes(16).toString('hex'),at=new Date(now).toISOString();
  const marker="EXISTS(SELECT 1 FROM records WHERE id=? AND version=? AND json_extract(data,'$.publicationChangeId')=?)";
  const result=await db.batch([
   service.stmt("UPDATE records SET status='Sent',data=?,updated_at=?,version=version+1 WHERE id=? AND version=?",JSON.stringify({...quote.data,publicationChangeId:changeId}),at,quote.id,quote.version),
   service.stmt(`INSERT INTO settings(key,data) SELECT ?,? WHERE ${marker}`,keyFor(token),JSON.stringify({quoteId:id,createdBy:user.id,expiresAt}),id,quote.version+1,changeId),
   service.stmt(`INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) SELECT ?,?,?,?,?,? WHERE ${marker}`,crypto.randomUUID(),user.id,id,'quote.approved_and_published',JSON.stringify({from:quote.status,channel:'WhatsApp',delivery:'Not confirmed'}),at,id,quote.version+1,changeId)
  ]);
  assert(result[0].meta.changes===1,'Quotation changed. Refresh and try again.',409);
 }else await db.batch([
  db.prepare('INSERT INTO settings(key,data) VALUES(?,?)').bind(keyFor(token),JSON.stringify({quoteId:id,createdBy:user.id,expiresAt})),
  service.audit(user,id,'quote.share_created',{expiresAt,channel:'WhatsApp',delivery:'Not confirmed'}),
 ]);
 return {path,pdfPath,expiresAt,url,whatsapp,recipient};
}
export async function revokeQuotationShares(db,user,id){
 const {service}=await authorizedQuote(db,user,id);
 requireRole(user,['ADMIN']);
 await db.batch([
  db.prepare("DELETE FROM settings WHERE key LIKE 'quotation-share:%' AND json_extract(data,'$.quoteId')=?").bind(id),
  service.audit(user,id,'quote.shares_revoked',{}),
 ]);
}
// File sharing has the same publication gate as WhatsApp links, without creating
// a public token. The authenticated PDF endpoint returns the actual attachment.
export async function prepareQuotationFileShare(db,user,id,{publish=false}={}){
 const {service,quote}=await authorizedQuote(db,user,id);
 await service.limit(user.id);
 const now=Date.now(),expiresAt=Date.parse(quote.data.validUntil+'T23:59:59+05:30');
 assert(Number.isFinite(expiresAt)&&expiresAt>now,'This quotation has expired. Create a new quotation before sharing.');
 if(!shareable(quote)){
  requireRole(user,['ADMIN']);
  assert(publish&&['Draft','Approved'].includes(quote.status),'The company administrator must approve and publish this quotation before sharing.');
  const changeId=randomBytes(16).toString('hex'),at=new Date(now).toISOString();
  const result=await db.batch([
   service.stmt("UPDATE records SET status='Sent',data=?,updated_at=?,version=version+1 WHERE id=? AND version=?",JSON.stringify({...quote.data,publicationChangeId:changeId}),at,quote.id,quote.version),
   service.stmt("INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE id=? AND version=? AND json_extract(data,'$.publicationChangeId')=?)",crypto.randomUUID(),user.id,id,'quote.approved_and_published',JSON.stringify({from:quote.status,channel:'PDF file share',delivery:'Not confirmed'}),at,id,quote.version+1,changeId)
  ]);
  assert(result[0].meta.changes===1,'Quotation changed. Refresh and try again.',409);
 }else await service.run('INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) VALUES(?,?,?,?,?,?)',crypto.randomUUID(),user.id,id,'quote.file_share_prepared',JSON.stringify({delivery:'Not confirmed'}),new Date(now).toISOString());
 return {pdfPath:`/api/quotations/${encodeURIComponent(id)}/pdf`,fileName:`quotation-${id.replace(/[^a-zA-Z0-9-]/g,'')}.pdf`};
}
const pick=(object,keys)=>Object.fromEntries(keys.filter(key=>object?.[key]!==undefined).map(key=>[key,object[key]]));
export async function getSharedQuotation(db,token,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const row=await db.prepare('SELECT data FROM settings WHERE key=?').bind(keyFor(token)).first();
 if(!row)return null;
 const share=JSON.parse(row.data);
 if(share.expiresAt<=now)return null;
 const quote=await new Business(db).one("SELECT r.*,p.data AS project_data FROM records r JOIN projects p ON p.id=r.project_id WHERE r.id=? AND r.kind='quote'",share.quoteId);
 if(!quote||!shareable(quote))return null;
 if(JSON.parse(quote.project_data).deletedAt)return null;
 const data=pick(quote.data,['customer','validUntil','terms','priceTaxMode','taxMode','supplierState','supplierStateCode','placeOfSupply','placeOfSupplyCode','capacity','unitPrice','installation','discount','itemsSubtotal','discountAmount','subtotal','taxRate','tax','total']);
 data.company=pick(quote.data.company,['name','tagline','address','gstin','state','phone','email','bankDetails']);
 data.customerDetails=pick(quote.data.customerDetails,['name','address','city','state','pin','mobile','email']);
 if(quote.data.items)data.items=quote.data.items.map(line=>pick(line,['name','description','warranty','hsn','quantity','unit','unitPrice','priceTaxMode','taxRate','taxableAmount','amount','tax','total']));
 if(quote.data.product)data.product=pick(quote.data.product,['name','description','warranty']);
 return {id:quote.id,status:quote.status,created_at:quote.created_at,data};
}

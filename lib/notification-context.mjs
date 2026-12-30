// Keep messages readable by older clients while preserving customer names verbatim.
export const notificationCustomerName=value=>String(value||'').replace(/\s+/g,' ').trim();
export function customerNotification(name,message){
 const customer=notificationCustomerName(name);
 return customer?`Customer: ${customer}\n${message}`:message;
}
/** @param {Record<string, any>} notification
 * @param {{projects?: Array<Record<string, any>>, leads?: Array<Record<string, any>>, records?: Array<Record<string, any>>}} context
 */
export function notificationDetails(notification,{projects=[],leads=[],records=[]}={}){
 const saved=/^Customer: ([^\n]+)\n([\s\S]*)$/.exec(notification.message||'');
 const record=records.find(row=>row.id===notification.entity_id);
 const project=projects.find(row=>row.id===notification.entity_id||row.id===record?.project_id||row.id===record?.data?.projectId);
 const lead=leads.find(row=>row.id===notification.entity_id||row.id===project?.lead_id);
 return {customerName:saved?.[1]||lead?.name||project?.data?.name||record?.data?.customerName||'',message:saved?.[2]||notification.message||'',project,lead,task:record?.kind==='task'?record:null,partnerEnquiry:record?.kind==='partner-enquiry'?record:null};
}

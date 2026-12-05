import {customerNotification,notificationCustomerName} from './notification-context.mjs';
import {z} from 'zod';
import {assert,requireRole} from './policy.mjs';
export const TASK_ROLES=['ADMIN','PARTNER','SALES','MANAGER','TECHNICAL','VERIFIER','FINANCE'];
export const TASK_STATUSES=['Pending','In Progress','Completed','Cancelled'];
const text=z.string().trim().min(1);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value,'Enter a valid due date.');
const fields={projectId:z.string().trim().max(120).default(''),title:text.max(200),description:z.string().trim().max(4000),assigneeId:text.max(120),dueDate:day,priority:z.enum(['Normal','High','Urgent'])};
const id=prefix=>`${prefix}-${crypto.randomUUID()}`;
export const taskToday=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
export function taskTiming(task,today=taskToday()){
 if(['Completed','Cancelled'].includes(task.status))return task.status;
 return task.data.dueDate<today?'Overdue':task.data.dueDate===today?'Due today':'Upcoming';
}
export async function taskAction(service,user,action,input){
 requireRole(user,TASK_ROLES);
 const at=new Date().toISOString();
 if(action==='task.create'){
  requireRole(user,['ADMIN']);
  const data=z.object(fields).strict().parse(input);
  const assignee=await service.one("SELECT * FROM users WHERE id=? AND status='Active'",data.assigneeId);
  assert(assignee&&TASK_ROLES.includes(assignee.role),'Choose an active employee or agent.');
  const linked=data.projectId?await service.access(user,data.projectId):null;
  const customerName=notificationCustomerName(linked?.lead.name||linked?.project.data.name);
  const taskId=id('TASK');
  const entry={status:'Pending',by:user.id,updatedBy:user.name,at,note:'Task assigned',assigneeId:assignee.id,assigneeName:assignee.name};
  const saved={...data,customerName,assigneeName:assignee.name,assignedBy:user.id,assignedByName:user.name,history:[entry]};
  await service.db.batch([
   service.stmt("INSERT INTO records(id,kind,project_id,owner_id,status,amount,reference,data,created_at,updated_at,version) VALUES(?,'task',NULL,?,'Pending',0,NULL,?,?,?,1)",taskId,user.id,JSON.stringify(saved),at,at),
   service.stmt('INSERT INTO notifications(id,user_id,message,entity_id,created_at) VALUES(?,?,?,?,?)',id('N'),assignee.id,customerNotification(customerName,`Task assigned: ${data.title}`),taskId,at),
   service.audit(user,taskId,action,{...data,status:'Pending'})
  ]);
  return taskId;
 }
 const schema=user.role==='ADMIN'?z.object({id:text,version:z.number().int(),...Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,value.optional()])),status:z.enum(TASK_STATUSES).optional(),comment:z.string().trim().max(2000).optional()}).strict():z.object({id:text,version:z.number().int(),status:z.enum(['Pending','In Progress','Completed']).optional(),comment:z.string().trim().max(2000).optional()}).strict();
 const patch=schema.parse(input);
 const task=await service.one("SELECT * FROM records WHERE id=? AND kind='task'",patch.id);
 assert(task&&(user.role==='ADMIN'||task.data.assigneeId===user.id),'Task access denied.',403);
 assert(user.role==='ADMIN'||task.status!=='Cancelled','This task has been cancelled.');
 assert(task.version===patch.version,'Task changed. Refresh and try again.',409);
 assert(Object.keys(patch).some(key=>!['id','version','comment'].includes(key))||patch.comment,'Choose a task update.');
 const next={...task.data};
 for(const key of Object.keys(fields))if(patch[key]!==undefined)next[key]=patch[key];
 if(patch.projectId!==undefined){const linked=patch.projectId?await service.access(user,patch.projectId):null;next.customerName=notificationCustomerName(linked?.lead.name||linked?.project.data.name);}
 const reassigned=next.assigneeId!==task.data.assigneeId;
 if(patch.assigneeId!==undefined){
  const assignee=await service.one("SELECT * FROM users WHERE id=? AND status='Active'",next.assigneeId);
  assert(assignee&&TASK_ROLES.includes(assignee.role),'Choose an active employee or agent.');next.assigneeName=assignee.name;
 }
 const status=patch.status||(reassigned?'Pending':task.status);
 next.completedAt=status==='Completed'?(task.status==='Completed'&&!reassigned?task.data.completedAt:at):null;
 const changeId=id('CHANGE');next.changeId=changeId;
 const entry={status,by:user.id,updatedBy:user.name,at,note:patch.comment||'',assigneeId:next.assigneeId,assigneeName:next.assigneeName,dueDate:next.dueDate,priority:next.priority};
 next.history=[...(task.data.history||[]),entry];
 const marker="EXISTS(SELECT 1 FROM records WHERE id=? AND version=? AND json_extract(data,'$.changeId')=?)";
 const recipients=new Set([next.assigneeId,task.data.assignedBy]);recipients.delete(user.id);
 const message=customerNotification(next.customerName,reassigned?`Task assigned: ${next.title}`:`Task updated: ${next.title}`);
 const results=await service.db.batch([
  service.stmt('UPDATE records SET status=?,data=?,updated_at=?,version=version+1 WHERE id=? AND version=?',status,JSON.stringify(next),at,task.id,task.version),
  ...[...recipients].map(recipient=>service.stmt(`INSERT INTO notifications(id,user_id,message,entity_id,created_at) SELECT ?,?,?,?,? WHERE ${marker} AND EXISTS(SELECT 1 FROM users WHERE id=? AND status='Active')`,id('N'),recipient,message,task.id,at,task.id,task.version+1,changeId,recipient)),
  service.stmt(`INSERT INTO audit(id,actor_id,entity_id,action,detail,created_at) SELECT ?,?,?,?,?,? WHERE ${marker}`,id('LOG'),user.id,task.id,action,JSON.stringify({from:task.status,...entry}),at,task.id,task.version+1,changeId)
 ]);
 assert(results[0].meta.changes===1,'Task changed. Refresh and try again.',409);return task.id;
}
// In-app reminders are delivered on the next workspace refresh, once per due date/assignee.
export async function deliverTaskReminders(service,user){
 if(user.status!=='Active'||!TASK_ROLES.includes(user.role))return;
 await service.run(`INSERT OR IGNORE INTO notifications(id,user_id,message,entity_id,created_at)
 SELECT 'TASK-DUE-'||id||'-'||?||'-'||json_extract(data,'$.dueDate'),?,
 CASE WHEN COALESCE(json_extract(data,'$.customerName'),'')<>'' THEN 'Customer: '||json_extract(data,'$.customerName')||char(10) ELSE '' END||'Task due: '||json_extract(data,'$.title')||' · '||json_extract(data,'$.dueDate'),id,?
 FROM records WHERE kind='task' AND status NOT IN ('Completed','Cancelled')
 AND json_extract(data,'$.assigneeId')=? AND json_extract(data,'$.dueDate')<=?`,user.id,user.id,new Date().toISOString(),user.id,taskToday());
}

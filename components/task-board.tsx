'use client';
import {CrmContent,CrmRaw,useCrmLanguage} from '@/components/crm-language';

import {useEffect,useRef,useState} from 'react';
import {Plus,ClipboardList,Clock,CheckCircle2,Search,X,Bell,UserRound,CalendarDays,Flag,Pencil,Send,SlidersHorizontal} from 'lucide-react';
import {translateCrm} from '@/lib/crm-language.mjs';
import {TASK_ROLES,TASK_STATUSES,taskTiming} from '@/lib/tasks.mjs';
// The business API returns versioned record snapshots.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
type Props={projects?:Row[];tasks:Row[];users:Row[];user:Row;saving:boolean;selectedId?:string;onUpdate:(action:string,data:Row,message?:string)=>Promise<unknown>};
export default function TaskBoard({projects=[],tasks,users,user,saving,selectedId,onUpdate}:Props){
 const {language}=useCrmLanguage();
 const [filter,setFilter]=useState('Open');const [search,setSearch]=useState('');const [editor,setEditor]=useState<Row|null>(null);
 const [error,setError]=useState('');const [comment,setComment]=useState<Record<string,string>>({});
 const root=useRef<HTMLDivElement>(null);
 const editorOpen=Boolean(editor);
 useEffect(()=>{
  if(!editorOpen)return;const previous=document.activeElement as HTMLElement|null;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  const frame=requestAnimationFrame(()=>root.current?.querySelector<HTMLInputElement>('.task-modal input')?.focus());
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!saving){event.stopPropagation();setEditor(null);}if(event.key==='Tab'){const fields=Array.from(root.current?.querySelectorAll<HTMLElement>('.task-modal button:not(:disabled),.task-modal input:not(:disabled),.task-modal select:not(:disabled),.task-modal textarea:not(:disabled)')||[]);const first=fields[0],last=fields.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}};
  document.addEventListener('keydown',key);return()=>{cancelAnimationFrame(frame);document.removeEventListener('keydown',key);document.body.style.overflow=overflow;previous?.focus();};
 },[editorOpen,saving]);
 const admin=user.role==='ADMIN';const employees=users.filter(employee=>employee.status==='Active'&&TASK_ROLES.includes(employee.role));
 useEffect(()=>{if(!selectedId)return;const frame=requestAnimationFrame(()=>{setFilter('All tasks');setSearch('');root.current?.querySelector(`[data-task-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({block:'center'});});return()=>cancelAnimationFrame(frame);},[selectedId]);
 const startTask=()=>{setEditor({});setError('');};
 const open=tasks.filter(task=>!['Completed','Cancelled'].includes(task.status));
 const rows=tasks.filter(task=>(filter==='All tasks'||filter==='Open'&& !['Completed','Cancelled'].includes(task.status)||filter==='Overdue'&&taskTiming(task)==='Overdue'||task.status===filter)&&`${task.data.title} ${task.data.description} ${task.data.assigneeName}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>a.data.dueDate.localeCompare(b.data.dueDate));
 async function update(task:Row,values:Row){const result=await onUpdate('task.update',{id:task.id,version:task.version,...values},'Task updated');if(result)setComment(current=>({...current,[task.id]:''}));}
 return <CrmContent><div className="task-board" ref={root}>
  <div className="task-summary" aria-label="Task overview">
   <div className="task-stat task-stat-open"><span className="task-stat-icon"><ClipboardList aria-hidden="true"/></span><div><span>Open tasks</span><strong>{open.length}</strong></div></div>
   <div className="task-stat task-stat-overdue"><span className="task-stat-icon"><Clock aria-hidden="true"/></span><div><span>Overdue</span><strong>{open.filter(task=>taskTiming(task)==='Overdue').length}</strong></div></div>
   <div className="task-stat task-stat-completed"><span className="task-stat-icon"><CheckCircle2 aria-hidden="true"/></span><div><span>Completed</span><strong>{tasks.filter(task=>task.status==='Completed').length}</strong></div></div>
  </div>
  <section className="task-controls" aria-label="Task filters">
   <div className="task-search"><Search size={19} aria-hidden="true"/><input aria-label="Search tasks" placeholder="Search tasks or employee…" value={search} onChange={event=>setSearch(event.target.value)}/></div>
   <label className="task-filter"><span><SlidersHorizontal size={15} aria-hidden="true"/>Show</span><select aria-label="Task filter" value={filter} onChange={event=>setFilter(event.target.value)}>{['Open','All tasks','Overdue','Pending','In Progress','Completed','Cancelled'].map(value=><option key={value} value={value}>{value==='Open'?'Open tasks':value}</option>)}</select></label>
   {admin&&<button className="button task-primary" disabled={saving} onClick={startTask}><Plus size={18} aria-hidden="true"/>Assign task</button>}
  </section>
  <div className="task-help"><Bell size={17} aria-hidden="true"/><p>{admin?'Assign work to an employee or agent. They receive an in-app notification immediately.':'Your assigned work appears here. Update the status and add a progress note.'}</p></div>
  {selectedId&&!tasks.some(task=>task.id===selectedId)&&<p role="status">This task is no longer assigned to you.</p>}
  {!rows.length&&<section className="task-empty"><div className="task-empty-icon">{search||filter!=='Open'?<Search aria-hidden="true"/>:<ClipboardList aria-hidden="true"/>}</div><h3>{search||filter!=='Open'?'No matching tasks':'No tasks to show'}</h3><p>{search||filter!=='Open'?'Try another search or change the filter.':admin?'Assign the first task to your team.':'New assignments will appear here with a notification.'}</p>{search||filter!=='Open'?<button className="button task-secondary" onClick={()=>{setSearch('');setFilter('Open');}}>Reset filters</button>:admin&&<button className="button task-secondary" disabled={saving} onClick={startTask}><Plus size={17} aria-hidden="true"/>Assign task</button>}</section>}
  <div className="task-list">{rows.map(task=><article className={`surface task-card ${selectedId===task.id?'task-highlight':''}`} data-task-id={task.id} key={task.id}>
   <header><div><span className={`task-priority priority-${task.data.priority.toLowerCase()}`}><Flag size={12} aria-hidden="true"/>{task.data.priority}</span><h3 translate="no"><CrmRaw>{task.data.title}</CrmRaw></h3></div><label>Status<select aria-label={`Task status: ${task.id}`} disabled={saving||(!admin&&task.status==='Cancelled')} value={task.status} onChange={event=>void update(task,{status:event.target.value})}>{(admin?TASK_STATUSES:task.status==='Cancelled'?['Cancelled']:TASK_STATUSES.filter(status=>status!=='Cancelled')).map(status=><option key={status} value={status}>{status}</option>)}</select></label></header>
   {task.data.customerName&&<p className="task-customer"><UserRound size={15} aria-hidden="true"/><span>Customer</span>: <strong translate="no"><CrmRaw>{task.data.customerName}</CrmRaw></strong></p>}
   <p className="preserve-lines" translate="no"><CrmRaw>{task.data.description}</CrmRaw></p>
   <dl><div><dt><UserRound size={14} aria-hidden="true"/>Assigned to</dt><dd translate="no">{task.data.assigneeName}</dd></div><div><dt><UserRound size={14} aria-hidden="true"/>Assigned by</dt><dd translate="no">{task.data.assignedByName}</dd></div><div><dt><CalendarDays size={14} aria-hidden="true"/>Due date</dt><dd>{task.data.dueDate} <span className={taskTiming(task)==='Overdue'?'task-overdue':''}>{taskTiming(task)}</span></dd></div></dl>
   {admin&&<button className="button task-secondary" disabled={saving} onClick={()=>{setEditor(task);setError('');}}><Pencil size={15} aria-hidden="true"/>Edit / reassign</button>}
   <details><summary>Progress notes & history ({task.data.history?.length||0})</summary><ol className="task-history">{(task.data.history||[]).slice().reverse().map((entry:Row,index:number)=><li key={index}><strong>{entry.status}</strong><span translate="no"><CrmRaw>{entry.updatedBy}</CrmRaw> · {entry.at?new Date(entry.at).toLocaleString(language==='hi'?'hi-IN':'en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}</span><p translate="no"><CrmRaw>{entry.note}</CrmRaw></p>{entry.assigneeName&&<small><span>Assigned to</span>: <span translate="no">{entry.assigneeName}</span></small>}</li>)}</ol></details>
   {(admin||task.status!=='Cancelled')&&<form className="task-comment" onSubmit={event=>{event.preventDefault();void update(task,{comment:comment[task.id]||''});}}><label>Progress note<textarea aria-label={`Progress note: ${task.id}`} maxLength={2000} value={comment[task.id]||''} onChange={event=>setComment(current=>({...current,[task.id]:event.target.value}))} required disabled={saving}/></label><button className="button task-secondary" disabled={saving||!comment[task.id]?.trim()}>Add note</button></form>}
  </article>)}</div>
  {editor&&admin&&<div className="modal-backdrop task-backdrop"><section className="form-modal task-modal" role="dialog" aria-modal="true" aria-labelledby="task-editor-title" aria-describedby="task-editor-description">
   <header className="task-modal-header"><div className="task-modal-heading"><span className="task-heading-icon"><ClipboardList aria-hidden="true"/></span><div><h2 id="task-editor-title">{editor.id?'Edit task':'Assign task'}</h2><p id="task-editor-description">Set the details. Keep your team on track.</p></div></div><button className="task-close" aria-label="Close task editor" disabled={saving} onClick={()=>setEditor(null)}><X size={20}/></button></header>
   <form onSubmit={async event=>{event.preventDefault();setError('');const values=Object.fromEntries(new FormData(event.currentTarget));const result=await onUpdate(editor.id?'task.update':'task.create',{...values,...(editor.id?{id:editor.id,version:editor.version}:{})},editor.id?'Task updated':'Task assigned');if(result)setEditor(null);else setError('Could not save task. Check the message and try again.');}}>
    <div className="task-modal-body">
     <label><span>Task title <span className="task-required" aria-hidden="true">*</span></span><input name="title" placeholder="e.g. Schedule a customer site survey" required maxLength={200} defaultValue={editor.data?.title||''}/></label>
     <label><span>Work instructions <span className="task-optional">(optional)</span></span><textarea name="description" placeholder={translateCrm("Add the steps and details your teammate needs…",language)} maxLength={4000} rows={3} defaultValue={editor.data?.description||''}/></label>
     <label><span className="task-field-label"><ClipboardList size={15} aria-hidden="true"/>Customer / project <span className="task-optional">(optional)</span></span><select name="projectId" defaultValue={editor.data?.projectId||''}><option value="">General task — no customer</option>{projects.map(project=><option key={project.id} value={project.id} translate="no"><CrmRaw>{project.data.name||project.id}</CrmRaw> · {project.id}</option>)}{editor.data?.projectId&&!projects.some(project=>project.id===editor.data.projectId)&&<option value={editor.data.projectId} translate="no"><CrmRaw>{editor.data.customerName||editor.data.projectId}</CrmRaw></option>}</select><span className="task-optional">The customer name will appear in task notifications.</span></label>
     <label><span className="task-field-label"><UserRound size={15} aria-hidden="true"/>Assign to employee / agent <span className="task-required" aria-hidden="true">*</span></span><select name="assigneeId" required defaultValue={editor.data?.assigneeId||''}><option value="">Choose employee / agent</option>{employees.map(employee=><option key={employee.id} value={employee.id} translate="no"><CrmRaw>{employee.name}</CrmRaw> · {translateCrm(employee.role,language)}</option>)}</select></label>
     {!employees.length&&<p className="task-form-error" role="status">No active employees or agents available.</p>}
     <div className="task-form-grid"><label><span className="task-field-label"><CalendarDays size={15} aria-hidden="true"/>Due date <span className="task-required" aria-hidden="true">*</span></span><input name="dueDate" type="date" required defaultValue={editor.data?.dueDate||''}/></label><label><span className="task-field-label"><Flag size={15} aria-hidden="true"/>Priority</span><select name="priority" defaultValue={editor.data?.priority||'Normal'}>{['Normal','High','Urgent'].map(value=><option key={value} value={value}>{value}</option>)}</select></label></div>
     <div className="task-reminder"><Bell size={18} aria-hidden="true"/><p>A reminder appears in the workspace when the task is due or overdue.</p></div>
     {error&&<p className="task-form-error" role="alert">{error}</p>}
    </div>
    <footer className="task-modal-footer"><button className="button task-secondary" type="button" disabled={saving} onClick={()=>setEditor(null)}>Cancel</button><button className="button task-primary" disabled={saving||!employees.length} type="submit"><Send size={16} aria-hidden="true"/>{saving?'Saving…':editor.id?'Save task':'Assign task'}</button></footer>
   </form>
  </section></div>}
 </div></CrmContent>;
}

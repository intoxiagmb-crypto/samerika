'use client';
import {CrmContent,CrmRaw,useCrmLanguage} from '@/components/crm-language';

import {useEffect,useRef,useState} from 'react';
import {Plus,ClipboardList,Clock,CheckCircle2,Search,X} from 'lucide-react';
import {translateCrm} from '@/lib/crm-language.mjs';
import {TASK_ROLES,TASK_STATUSES,taskTiming} from '@/lib/tasks.mjs';
// The business API returns versioned record snapshots.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
type Props={tasks:Row[];users:Row[];user:Row;saving:boolean;selectedId?:string;onUpdate:(action:string,data:Row,message?:string)=>Promise<unknown>};
export default function TaskBoard({tasks,users,user,saving,selectedId,onUpdate}:Props){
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
 const open=tasks.filter(task=>!['Completed','Cancelled'].includes(task.status));
 const rows=tasks.filter(task=>(filter==='All tasks'||filter==='Open'&& !['Completed','Cancelled'].includes(task.status)||filter==='Overdue'&&taskTiming(task)==='Overdue'||task.status===filter)&&`${task.data.title} ${task.data.description} ${task.data.assigneeName}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>a.data.dueDate.localeCompare(b.data.dueDate));
 async function update(task:Row,values:Row){const result=await onUpdate('task.update',{id:task.id,version:task.version,...values},'Task updated');if(result)setComment(current=>({...current,[task.id]:''}));}
 return <CrmContent><div className="task-board" ref={root}>
  <div className="task-summary"><div><ClipboardList/><strong>{open.length}</strong><span>Open tasks</span></div><div><Clock/><strong>{open.filter(task=>taskTiming(task)==='Overdue').length}</strong><span>Overdue</span></div><div><CheckCircle2/><strong>{tasks.filter(task=>task.status==='Completed').length}</strong><span>Completed</span></div></div>
  <section className="surface task-controls"><div className="search-field"><Search size={18}/><input aria-label="Search tasks" placeholder="Search tasks or employee…" value={search} onChange={event=>setSearch(event.target.value)}/></div><label>Show<select aria-label="Task filter" value={filter} onChange={event=>setFilter(event.target.value)}>{['Open','All tasks','Overdue','Pending','In Progress','Completed','Cancelled'].map(value=><option key={value} value={value}>{value==='Open'?'Open tasks':value}</option>)}</select></label>{admin&&<button className="button button-glow" disabled={saving} onClick={()=>{setEditor({});setError('');}}><Plus size={16}/>Assign task</button>}</section>
  <p className="muted">{admin?'Assign work to an employee or agent. They receive an in-app notification immediately.':'Your assigned work appears here. Update the status and add a progress note.'}</p>
  {selectedId&&!tasks.some(task=>task.id===selectedId)&&<p role="status">This task is no longer assigned to you.</p>}
  {!rows.length&&<section className="surface task-empty"><ClipboardList size={32}/><h3>No tasks to show</h3><p>{admin?'Assign the first task to your team.':'New assignments will appear here with a notification.'}</p></section>}
  <div className="task-list">{rows.map(task=><article className={`surface task-card ${selectedId===task.id?'task-highlight':''}`} data-task-id={task.id} key={task.id}>
   <header><div><span className={`task-priority priority-${task.data.priority.toLowerCase()}`}>{task.data.priority}</span><h3 translate="no"><CrmRaw>{task.data.title}</CrmRaw></h3></div><label>Status<select aria-label={`Task status: ${task.id}`} disabled={saving||(!admin&&task.status==='Cancelled')} value={task.status} onChange={event=>void update(task,{status:event.target.value})}>{(admin?TASK_STATUSES:task.status==='Cancelled'?['Cancelled']:TASK_STATUSES.filter(status=>status!=='Cancelled')).map(status=><option key={status} value={status}>{status}</option>)}</select></label></header>
   <p className="preserve-lines" translate="no"><CrmRaw>{task.data.description}</CrmRaw></p>
   <dl><div><dt>Assigned to</dt><dd translate="no">{task.data.assigneeName}</dd></div><div><dt>Assigned by</dt><dd translate="no">{task.data.assignedByName}</dd></div><div><dt>Due date</dt><dd>{task.data.dueDate} <span className={taskTiming(task)==='Overdue'?'task-overdue':''}>{taskTiming(task)}</span></dd></div></dl>
   {admin&&<button className="button button-secondary" disabled={saving} onClick={()=>{setEditor(task);setError('');}}>Edit / reassign</button>}
   <details><summary>Progress notes & history ({task.data.history?.length||0})</summary><ol className="task-history">{(task.data.history||[]).slice().reverse().map((entry:Row,index:number)=><li key={index}><strong>{entry.status}</strong><span translate="no"><CrmRaw>{entry.updatedBy}</CrmRaw> · {entry.at?new Date(entry.at).toLocaleString(language==='hi'?'hi-IN':'en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}</span><p translate="no"><CrmRaw>{entry.note}</CrmRaw></p>{entry.assigneeName&&<small><span>Assigned to</span>: <span translate="no">{entry.assigneeName}</span></small>}</li>)}</ol></details>
   {(admin||task.status!=='Cancelled')&&<form className="task-comment" onSubmit={event=>{event.preventDefault();void update(task,{comment:comment[task.id]||''});}}><label>Progress note<textarea aria-label={`Progress note: ${task.id}`} maxLength={2000} value={comment[task.id]||''} onChange={event=>setComment(current=>({...current,[task.id]:event.target.value}))} required disabled={saving}/></label><button className="button button-secondary" disabled={saving||!comment[task.id]?.trim()}>Add note</button></form>}
  </article>)}</div>
  {editor&&admin&&<div className="modal-backdrop"><section className="form-modal task-modal" role="dialog" aria-modal="true" aria-labelledby="task-editor-title"><header><h2 id="task-editor-title">{editor.id?'Edit task':'Assign task'}</h2><button className="icon-button" aria-label="Close task editor" disabled={saving} onClick={()=>setEditor(null)}><X/></button></header><form onSubmit={async event=>{event.preventDefault();setError('');const values=Object.fromEntries(new FormData(event.currentTarget));const result=await onUpdate(editor.id?'task.update':'task.create',{...values,...(editor.id?{id:editor.id,version:editor.version}:{})},editor.id?'Task updated':'Task assigned');if(result)setEditor(null);else setError('Could not save task. Check the message and try again.');}}>
   <label>Task title<input name="title" required maxLength={200} defaultValue={editor.data?.title||''}/></label>
   <label>Work instructions<textarea name="description" maxLength={4000} rows={4} defaultValue={editor.data?.description||''}/></label>
   <label>Assign to employee / agent<select name="assigneeId" required defaultValue={editor.data?.assigneeId||''}><option value="">Choose employee / agent</option>{employees.map(employee=><option key={employee.id} value={employee.id} translate="no"><CrmRaw>{employee.name}</CrmRaw> · {translateCrm(employee.role,language)}</option>)}</select></label>
   <div className="task-form-grid"><label>Due date<input name="dueDate" type="date" required defaultValue={editor.data?.dueDate||''}/></label><label>Priority<select name="priority" defaultValue={editor.data?.priority||'Normal'}>{['Normal','High','Urgent'].map(value=><option key={value} value={value}>{value}</option>)}</select></label></div>
   <p className="muted">A reminder appears in the workspace when the task is due or overdue.</p>{error&&<p role="alert">{error}</p>}
   <button className="button button-glow" disabled={saving||!employees.length} type="submit">{saving?'Saving…':editor.id?'Save task':'Assign task'}</button>
  </form></section></div>}
 </div></CrmContent>;
}

'use client';
import {useState} from 'react';
import {CheckCircle2,Search,ArrowUpRight,CalendarDays,MapPin,Sun,FolderCheck,Trash2} from 'lucide-react';
import {CrmContent,CrmRaw,useCrmLanguage} from '@/components/crm-language';
// Versioned project snapshots from the existing, role-scoped business API.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
export default function CompletionBoard({projects,leads,onDetails,onDelete,saving=false}:{projects:Row[];leads:Row[];onDetails:(project:Row)=>void;onDelete?:(project:Row)=>void;saving?:boolean}){
 const [search,setSearch]=useState('');const {language}=useCrmLanguage();
 const completed=projects.filter(project=>project.status==='Completed'&&!project.data?.deletedAt);
 const rows=completed.map((project):Row=>({...project,customer:leads.find(lead=>lead.id===project.lead_id)})).filter(project=>[project.id,project.customer?.name,project.customer?.mobile,project.data.name,project.data.city,project.data.system].some(value=>String(value||'').toLowerCase().includes(search.trim().toLowerCase()))).sort((a,b)=>String(b.data.completedAt||'').localeCompare(String(a.data.completedAt||'')));
 const date=(value:string)=>value&&!Number.isNaN(Date.parse(value))?new Date(value).toLocaleDateString(language==='hi'?'hi-IN':'en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):null;
 return <CrmContent><div className="completion-board">
  <section className="completion-banner"><span className="completion-emblem"><FolderCheck aria-hidden="true"/></span><div><h2>Completed projects</h2><p>Projects appear here automatically when marked Completed.</p></div><strong aria-label="Completed projects">{completed.length}</strong></section>
  <label className="completion-search"><Search size={19} aria-hidden="true"/><input aria-label="Search completed projects" placeholder="Search customer, mobile or project…" value={search} onChange={event=>setSearch(event.target.value)}/></label>
  {rows.length?<div className="completion-grid">{rows.map(project=><article className="completion-card" key={project.id} data-project-id={project.id}>
   <div className="completion-card-top"><span className="completion-status"><CheckCircle2 size={15} aria-hidden="true"/>Completed</span><small translate="no">{project.id}</small></div>
   <h3 translate="no"><CrmRaw>{project.customer?.name||project.data.name||project.id}</CrmRaw></h3><p className="completion-contact" translate="no">{project.customer?.mobile||'—'}</p>
   <dl><div><dt><Sun size={15} aria-hidden="true"/>System</dt><dd>{project.data.capacity} kW · {project.data.system}</dd></div><div><dt><MapPin size={15} aria-hidden="true"/>Location</dt><dd translate="no"><CrmRaw>{[project.data.city,project.data.state].filter(Boolean).join(', ')||'—'}</CrmRaw></dd></div><div><dt><CalendarDays size={15} aria-hidden="true"/>Completed on</dt><dd>{date(project.data.completedAt)||'Not recorded'}</dd></div></dl>
   <div className="completion-actions"><button className="button completion-open" onClick={()=>onDetails(project)}>View project <ArrowUpRight size={17} aria-hidden="true"/></button>{onDelete&&<button className="completion-delete" disabled={saving} onClick={()=>onDelete(project)} aria-label={`Delete ${project.customer?.name||project.data.name||project.id}`}><Trash2 size={16} aria-hidden="true"/><span>Delete</span></button>}</div>
  </article>)}</div>:<section className="completion-empty"><FolderCheck size={40} aria-hidden="true"/><h3>{search?'No matching projects':'No completed projects yet'}</h3><p>{search?'Try another customer name, mobile number or project ID.':'Completed projects will appear here with their customer details.'}</p></section>}
 </div></CrmContent>;
}

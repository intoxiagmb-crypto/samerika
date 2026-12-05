'use client';
import {ArrowUpRight,BriefcaseBusiness,CalendarDays,Download,Flag,FolderSearch,Layers,MapPin,RefreshCw,RotateCcw,Search,ShieldCheck,Trash2,UserRound,Zap} from 'lucide-react';
import {CrmContent,CrmRaw} from './crm-language';
import RequirementBadge from './requirement-badge';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
type Props={rows:Row[];search:string;filter:string;statuses:string[];deleted:boolean;admin:boolean;saving:boolean;onSearch:(value:string)=>void;onFilter:(value:string)=>void;onDeleted:(value:boolean)=>void;onRefresh:()=>unknown;onOpen:(row:Row)=>void;onDelete:(row:Row)=>void;onRestore:(row:Row)=>unknown;onExport?:()=>void;formatDate:(value:string)=>string};
const nameOf=(row:Row)=>String(row.name||row.data?.name||row.id);
const avatarTone=(id:string)=>Array.from(id).reduce((sum,char)=>sum+char.charCodeAt(0),0)%4;
function statusTone(row:Row,deleted:boolean){
 const status=row.progress?.status||row.status,label=row.progress?.label||'';
 if(deleted||['Rejected','Hold / Rejected','Correction Required','Failed','Cancelled','On Hold'].includes(status))return 'red';
 if(['Completed','Cash'].includes(status))return 'green';
 if(label==='Documentation'||label==='Customer Registration')return 'purple';
 if(label==='Bank approval'&&status==='Processing')return 'green';
 return status==='Processing'?'blue':'amber';
}
export default function ProjectsOverview({rows,search,filter,statuses,deleted,admin,saving,onSearch,onFilter,onDeleted,onRefresh,onOpen,onDelete,onRestore,onExport,formatDate}:Props){
 return <CrmContent><section className="projects-overview" aria-labelledby="projects-overview-title">
  <header className="projects-overview-heading"><div className="projects-overview-title"><span className="projects-overview-emblem"><BriefcaseBusiness size={27} aria-hidden="true"/></span><div><h1 id="projects-overview-title">{deleted?'Deleted projects':'Projects Overview'}</h1><p>{deleted?'Deleted projects appear here so you can restore them.':'Manage and track all customer projects'}</p></div></div>{onExport&&<div className="projects-overview-heading-actions"><button type="button" className="projects-export" onClick={onExport}><Download size={17} aria-hidden="true"/><span>Export CSV</span></button></div>}</header>
  <div className="projects-overview-toolbar"><label className="projects-search"><Search size={19} aria-hidden="true"/><input type="search" aria-label="Search projects" placeholder="Search projects…" value={search} onChange={event=>onSearch(event.target.value)}/></label><div className="projects-filters">{admin&&<select className="projects-list-filter" aria-label="Project list" value={deleted?'deleted':'active'} onChange={event=>onDeleted(event.target.value==='deleted')}><option value="active">Active projects</option><option value="deleted">Deleted projects</option></select>}<select aria-label="Filter by status" value={filter} onChange={event=>onFilter(event.target.value)}><option>All statuses</option>{statuses.map(status=><option key={status}>{status}</option>)}</select><button type="button" className="projects-refresh" aria-label="Refresh records" onClick={()=>void onRefresh()}><RefreshCw size={18}/></button></div></div>
  {rows.length?<div className="projects-overview-table-wrap"><table className="projects-overview-table"><thead><tr>{([[UserRound,'Customer'],[Layers,'Details'],[Flag,'Status'],[CalendarDays,'Created'],[Zap,'Actions']] as const).map(([Icon,label])=><th scope="col" key={label}><span><Icon size={18} aria-hidden="true"/>{label}</span></th>)}</tr></thead><tbody>{rows.map(row=>{const name=nameOf(row);return <tr key={row.id}>
   <td className="projects-customer-cell"><div className="projects-customer"><RequirementBadge capacity={row.data?.capacity} tone={avatarTone(row.id)}/><div><button type="button" disabled={deleted} className="projects-customer-name" onClick={()=>onOpen(row)}><CrmRaw>{name}</CrmRaw></button><small><CrmRaw>{row.mobile||''}</CrmRaw>{!row.mobile&&'Mobile not added'}</small></div></div></td>
   <td className="projects-details-cell" data-label="Details"><strong>{row.data?.capacity?`${row.data.capacity} kW`:'Size to be assessed'} · {row.data?.system||'Not set'}</strong><small><MapPin size={14} aria-hidden="true"/><CrmRaw>{row.data?.city||'—'}</CrmRaw></small></td>
   <td className="projects-status-cell" data-label="Status"><span className={`projects-status tone-${statusTone(row,deleted)}`} title={row.progress?`${row.progress.completed} of ${row.progress.total} timeline steps completed`:undefined}><i aria-hidden="true"/>{deleted?'Deleted':row.progress?.text||row.status}</span></td>
   <td className="projects-date-cell" data-label="Created"><span><CalendarDays size={16} aria-hidden="true"/><time dateTime={row.created_at}>{formatDate(row.created_at)}</time></span></td>
   <td className="projects-actions-cell"><div className="projects-actions">{deleted?<button type="button" className="projects-restore" disabled={saving} onClick={()=>void onRestore(row)}><RotateCcw size={17} aria-hidden="true"/>Restore</button>:<><button type="button" className="projects-open" aria-label={`Open ${name}`} onClick={()=>onOpen(row)}><ArrowUpRight size={20}/></button>{admin&&<button type="button" className="projects-delete" aria-label={`Delete ${name}`} disabled={saving} onClick={()=>onDelete(row)}><Trash2 size={17} aria-hidden="true"/>Delete</button>}</>}</div></td>
  </tr>;})}</tbody></table></div>:<div className="projects-overview-empty"><FolderSearch size={34} aria-hidden="true"/><h2>{search||filter!=='All statuses'?'No matching records':deleted?'No deleted projects':'Everything starts with a first step'}</h2><p>{search||filter!=='All statuses'?'Try a different search or reset your status filter.':deleted?'Deleted projects appear here so you can restore them.':'Manage and track all customer projects'}</p></div>}
  <footer className="projects-overview-footer"><span>{`${rows.length} projects`}</span><span><ShieldCheck size={14} aria-hidden="true"/>Access scoped to your role</span></footer>
 </section></CrmContent>;
}

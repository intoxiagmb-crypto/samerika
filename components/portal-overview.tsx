'use client';
import {CrmContent,CrmRaw} from '@/components/crm-language';


import { useState } from 'react';
import { leadStatusStyle } from '@/lib/lead-status-colours.mjs';
import { leadInbox } from '@/lib/lead-inbox.mjs';
import {ArrowUpRight,ArrowRight,Bell,BriefcaseBusiness,CalendarDays,ChartNoAxesCombined,ChevronRight,Clock3,ContactRound,Layers,Leaf,Plus,Sun,Users,Zap,CheckCircle2} from 'lucide-react';
import CrmNotification from './crm-notification';

type Row = Record<string, any>;
type Data = { user: Row; leads: Row[]; projects: Row[]; records: Row[]; notifications: Row[] };
type Props = { data: Data; onNavigate: (view: string) => void; onCreate: () => void; onDetail: (row: Row, type: string) => void; onNotifications: () => void };
const moneyFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const money = (amount: number) => moneyFormatter.format(amount / 100);
const dayLabel = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export default function PortalOverview({ data, onNavigate, onCreate, onDetail, onNotifications }: Props) {
  const [period, setPeriod] = useState('all');
  const [schedule, setSchedule] = useState('upcoming');
  const agent = data.user.role === 'PARTNER';
  const today = todayKey();
  const active = data.projects.filter(p => !['Completed', 'Cancelled'].includes(p.status));
  const projects = period === 'month' ? data.projects.filter(p => p.created_at.slice(0, 7) === today.slice(0, 7)) : data.projects;
  const completed = data.projects.filter(p => p.status === 'Completed');
  const inboxLeads = leadInbox(data.leads, data.projects);
  const newLeads = inboxLeads.filter(l => l.status === 'New');
  const income = data.records.filter(r => agent ? r.kind === 'incentive' && r.status === 'Approved' : r.kind === 'payment').reduce((sum, r) => sum + r.amount, 0);
  const stages = ['Survey', 'Quotation', 'Documentation', 'Approvals', 'Installation', 'Subsidy', 'Handover', 'Completed', 'On Hold', 'Delayed', 'Cancelled'].filter(stage => ['Survey', 'Quotation', 'Documentation', 'Approvals', 'Installation', 'Completed'].includes(stage) || projects.some(p => p.progress?.group === stage));
  const counts = stages.map(stage => projects.filter(p => (p.progress?.group || p.status) === stage).length);
  const dates = [
    ...inboxLeads.filter(l => l.data.followUp && l.status !== 'Converted').map(l => ({ id: l.id, title: l.name, date: l.data.followUp, label: 'Customer follow-up', row: l, type: 'lead' })),
    ...active.filter(p => p.data.dueDate).map(p => ({ id: p.id, title: p.data.name, date: p.data.dueDate, label: 'Target completion', row: p, type: 'project' })),
  ].filter(item => schedule === 'today' ? item.date === today : item.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const relevantUpdates = data.notifications.slice(0, 3);
  const canAdd = ['ADMIN', 'PARTNER', 'SALES', 'MANAGER', 'CUSTOMER'].includes(data.user.role);

  return <CrmContent><div className="eco-dashboard">
    <section className="eco-welcome" aria-labelledby="eco-welcome-title">
      <div className="eco-welcome-copy"><span className="eco-welcome-kicker">{agent?'YOUR PARTNER WORKSPACE':data.user.role==='CUSTOMER'?'YOUR SOLAR WORKSPACE':'YOUR COMPANY WORKSPACE'}</span><h2 id="eco-welcome-title">Hello, <CrmRaw>{data.user.name.split(' ')[0].split('@')[0]}</CrmRaw> <span aria-hidden="true">☀</span></h2><p>Your next solar opportunity starts here.<br/>Keep every customer and project connected.</p><button onClick={()=>onNavigate(newLeads.length?'leads':'projects')}>{newLeads.length?'Review enquiries':'View projects'}<ArrowRight size={17} aria-hidden="true"/></button></div><div className="eco-leaves" aria-hidden="true"><i/><i/><i/></div>
    </section>
    <div className="eco-totals">
      {[{label:'Total leads',value:inboxLeads.length,icon:Users,view:'leads',tone:'blue'},{label:'Active projects',value:active.length,icon:BriefcaseBusiness,view:'projects',tone:'orange'},{label:agent?'Approved earnings':'Collections',value:money(income),icon:Layers,view:agent?'finance':'payments',tone:'purple'}].filter(item=>item.view!=='payments'||['ADMIN','FINANCE','CUSTOMER','MANAGER'].includes(data.user.role)).map(item=><button key={item.label} className={`eco-total tone-${item.tone}`} onClick={()=>onNavigate(item.view)}><span className="eco-total-icon"><item.icon size={25} aria-hidden="true"/></span><span className="eco-total-value"><small>{item.label}</small><strong>{item.value}</strong></span><span className="eco-total-arrow"><ArrowRight size={17} aria-hidden="true"/></span></button>)}
    </div>
    <section className="eco-panel eco-pipeline">
      <div className="eco-panel-title"><h3><Users size={20} aria-hidden="true"/>Project pipeline</h3><select aria-label="Pipeline reporting period" value={period} onChange={event=>setPeriod(event.target.value)}><option value="all">All time</option><option value="month">This month</option></select></div>
      <div className="eco-pipeline-scene"><h4>Your solar projects</h4><div className="eco-pipeline-summary"><strong>{projects.length}</strong><span>Projects in your selected period</span><button onClick={()=>onNavigate('projects')}>All projects<ArrowRight size={16} aria-hidden="true"/></button></div><div className="eco-pipeline-photo" aria-hidden="true"/><div className="eco-stage-scroll"><ol className="eco-stages" style={{gridTemplateColumns:`repeat(${stages.length},minmax(65px,1fr))`}}>{stages.map((stage,index)=><li key={stage}><i className={`stage-dot-${index%4}`} aria-hidden="true"/><span>{stage==='Documentation'?'Documents':stage}</span><strong>{counts[index]}</strong></li>)}</ol></div></div>
    </section>
    <section className="eco-panel eco-progress">
      <div className="eco-panel-title"><h3><ChartNoAxesCombined size={20} aria-hidden="true"/>Project progress</h3><button aria-label="View all project progress" onClick={()=>onNavigate('projects')}><ArrowUpRight size={18}/></button></div><p className="eco-progress-note">Completed timeline steps</p>
      <div className="eco-progress-grid">{data.projects.filter(project=>project.status!=='Cancelled').slice(0,4).map((project,index)=>{const phases=(project.data.phases||[]).filter((phase:Row)=>phase.name!=='Quality inspection');const count=phases.filter((phase:Row)=>phase.status==='Completed').length;const raw=Number(project.progress?.percent??(phases.length?Math.round(count/phases.length*100):0));const percent=Number.isFinite(raw)?Math.max(0,Math.min(100,raw)):0;return <button className={`eco-progress-project ring-${index%2}`} key={project.id} onClick={()=>onDetail(project,'project')} aria-label={`${project.data.name}: ${percent}% of timeline steps completed`}><span className="eco-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" className="eco-ring-track"/><circle cx="50" cy="50" r="40" className="eco-ring-value" pathLength="100" strokeDasharray={`${percent} 100`}/></svg><strong>{percent}<small>%</small></strong></span><b><CrmRaw>{project.data.name}</CrmRaw></b><small>{project.progress?.label||project.status}</small></button>;})}</div>
      {!data.projects.some(project=>project.status!=='Cancelled')&&<div className="eco-empty"><Sun size={30} aria-hidden="true"/><p>Project progress appears once a lead is converted.</p></div>}
      <div className="eco-capacity"><span><Zap size={22} aria-hidden="true"/></span><div><strong>{completed.reduce((sum,project)=>sum+(Number(project.data.capacity)||0),0)} kW</strong><small>Commissioned capacity</small></div><Leaf size={32} aria-hidden="true"/></div>
    </section>
    <section className="eco-panel eco-schedule">
      <div className="eco-panel-title"><h3><CalendarDays size={22} aria-hidden="true"/>Schedule</h3><select aria-label="Schedule period" value={schedule} onChange={event=>setSchedule(event.target.value)}><option value="upcoming">Upcoming</option><option value="today">Today</option></select></div><p className="eco-schedule-count"><Clock3 size={16} aria-hidden="true"/>{`${dates.length} dates to keep in view`}</p><div className="eco-schedule-date"><CalendarDays size={16} aria-hidden="true"/>{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'short',timeZone:'Asia/Kolkata'})}</div>
      {dates.length?<div className="eco-schedule-list">{dates.slice(0,5).map(item=><button key={`${item.type}-${item.id}`} className="eco-schedule-event" onClick={()=>onDetail(item.row,item.type)}><span className="eco-event-date"><CalendarDays size={16} aria-hidden="true"/><time dateTime={item.date}>{dayLabel(item.date)}</time></span><span><b><CrmRaw>{item.title}</CrmRaw></b><small>{item.label}</small></span><ChevronRight size={16} aria-hidden="true"/></button>)}</div>:<div className="eco-schedule-empty"><span className="eco-calendar-illustration"><CalendarDays size={52} strokeWidth={1.8} aria-hidden="true"/><Clock3 size={26} aria-hidden="true"/></span><h4>A little breathing room.</h4><p>{schedule==='today'?'No dates scheduled for today. Follow-up and project target dates will appear here.':'No upcoming dates recorded. Follow-up and project target dates will appear here.'}</p><button onClick={()=>onNavigate('projects')}>View projects<ArrowRight size={16} aria-hidden="true"/></button></div>}
      {dates.length>5&&<p className="eco-schedule-more">+ {dates.length-5} more dates in your project and lead lists</p>}
    </section>
    <section className="eco-panel eco-updates"><div className="eco-panel-title"><h3><Bell size={20} aria-hidden="true"/>Latest updates</h3><button onClick={onNotifications}>View all<ArrowRight size={15} aria-hidden="true"/></button></div><div className="eco-update-list">{relevantUpdates.map(notification=><CrmNotification key={notification.id} notification={notification} projects={data.projects} leads={data.leads} records={data.records} onOpen={onDetail} date={new Date(notification.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'})}/>)}{!relevantUpdates.length&&<div className="eco-empty"><CheckCircle2 size={30} aria-hidden="true"/><p>You’re all caught up. New project updates will appear here.</p></div>}</div></section>
    <section className="eco-panel eco-recent"><div className="eco-panel-title"><h3><ContactRound size={20} aria-hidden="true"/>{agent?'Your customers':'Recent enquiries'}</h3><button onClick={()=>onNavigate('leads')}>See all<ArrowRight size={15} aria-hidden="true"/></button></div><div className="eco-recent-list">{inboxLeads.slice(0,3).map(lead=><button className="eco-recent-lead" key={lead.id} onClick={()=>onDetail(lead,'lead')}><span className="eco-customer-avatar" aria-hidden="true" translate="no">{lead.name.split(' ').map((part:string)=>part[0]).slice(0,2).join('')}</span><span><b><CrmRaw>{lead.name}</CrmRaw></b><small>{lead.data.capacity?`${lead.data.capacity} kW`:'Size to be assessed'} · <CrmRaw>{lead.data.city}</CrmRaw></small></span><span className="eco-lead-state" style={leadStatusStyle(lead.status)}>{lead.status}</span><ChevronRight size={16} aria-hidden="true"/></button>)}{!inboxLeads.length&&<div className="eco-empty"><ContactRound size={28} aria-hidden="true"/><p>Your customer requirements will appear here.</p>{canAdd&&<button onClick={onCreate}>Add a requirement<Plus size={15} aria-hidden="true"/></button>}</div>}</div></section>
  </div></CrmContent>;
}

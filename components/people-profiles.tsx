'use client';
import { useState } from 'react';
import { ArrowUpRight, BriefcaseBusiness, ContactRound, MapPin, RefreshCw, Search, UsersRound, Mail, Phone, FolderKanban } from 'lucide-react';
import { EMPLOYEE_ROLES } from '@/lib/people-profiles.mjs';
import { CrmContent, CrmRaw } from './crm-language';
import './people-profiles.css';

export type ProfileUser = { id: string; name: string; email: string; role: string; status: string; created_at: string; profile: { mobile?: string; city?: string; state?: string; company?: string; partnerEnquiryId?: string } };
export type PeopleProfile = { id: string; stats: { total: number; converted: number; pending: number; notConverted: number; archived: number; completed: number; created: number; assigned: number }; clients: { id: string; name: string; mobile: string; city: string; status: string; outcome: string; created: boolean; assigned: boolean; createdAt: string; projectId: string | null; projectStatus: string | null; projects: { id: string; status: string; archived: boolean }[] }[] };
const zero = { total: 0, converted: 0, pending: 0, notConverted: 0, archived: 0, completed: 0, created: 0, assigned: 0 };
const roleLabel = (role: string) => ({ PARTNER: 'Agent', SALES: 'Sales executive', MANAGER: 'Relationship manager', TECHNICAL: 'Installation team', VERIFIER: 'Document verification', FINANCE: 'Finance & accounts' }[role] || role);

export default function PeopleProfiles({ users, profiles, saving, onRefresh, onOpen }: { users: ProfileUser[]; profiles: PeopleProfile[]; saving: boolean; onRefresh: () => unknown; onOpen: (user: ProfileUser) => void }) {
  const [group, setGroup] = useState('agents'), [search, setSearch] = useState(''), [status, setStatus] = useState('All statuses');
  const agents = users.filter(user => user.role === 'PARTNER'), employees = users.filter(user => EMPLOYEE_ROLES.includes(user.role));
  const rows = (group === 'agents' ? agents : employees).filter(user => (status === 'All statuses' || user.status === status) && [user.name, user.email, user.profile.mobile, user.profile.city, user.profile.company, user.id].join(' ').toLowerCase().includes(search.toLowerCase()));
  const profileMap = new Map(profiles.map(profile => [profile.id, profile]));
  return <CrmContent><section className="people-profiles" aria-label="Agent and employee profiles">
    <div className="people-profile-groups" role="group" aria-label="Profile category">{[{ id: 'agents', label: 'Agents', count: agents.length, icon: UsersRound }, { id: 'employees', label: 'Employees', count: employees.length, icon: BriefcaseBusiness }].map(({ id, label, count, icon: Icon }) => <button key={id} aria-pressed={group === id} onClick={() => { setGroup(id); setSearch(''); setStatus('All statuses'); }}><span><Icon size={24}/></span><div><strong>{label}</strong><small>{id === 'agents' ? 'Referrals, clients and progress' : 'Team members and assigned work'}</small></div><b>{count}</b></button>)}</div>
    <div className="people-profile-tools"><label><Search size={18}/><input type="search" aria-label="Search profiles" placeholder="Search name, mobile or location" value={search} onChange={event => setSearch(event.target.value)}/></label><select aria-label="Profile account status" value={status} onChange={event => setStatus(event.target.value)}>{['All statuses', 'Active', 'Pending', 'Suspended'].map(value => <option key={value}>{value}</option>)}</select><button className="button button-secondary" disabled={saving} onClick={() => void onRefresh()}><RefreshCw size={16}/>Refresh</button></div>
    <div className="people-profile-count"><span>{group === 'agents' ? 'Agent profiles' : 'Employee profiles'}</span><b>{rows.length}</b></div>
    {rows.length ? <div className="people-profile-grid">{rows.map(user => { const stats = profileMap.get(user.id)?.stats || zero; return <article className="people-profile-card" key={user.id}>
      <div className="people-profile-card-top"><span className="people-profile-avatar"><CrmRaw>{user.name.slice(0, 2).toUpperCase()}</CrmRaw></span><span className={`people-profile-status status-${user.status.toLowerCase()}`}>{user.status}</span></div>
      <h2><button onClick={() => onOpen(user)}><CrmRaw>{user.name}</CrmRaw></button></h2><span className="people-profile-role">{roleLabel(user.role)}</span>
      <p className="people-profile-contact"><Mail size={14}/><CrmRaw>{user.email}</CrmRaw></p><p className="people-profile-contact"><MapPin size={14}/><CrmRaw>{[user.profile.city, user.profile.state].filter(Boolean).join(', ') || '—'}</CrmRaw></p>
      <dl className="people-profile-card-stats"><div><dt>Clients</dt><dd>{stats.total}</dd></div><div><dt>Converted</dt><dd>{stats.converted}</dd></div><div><dt>In progress</dt><dd>{stats.pending}</dd></div></dl>
      <button className="people-profile-open" onClick={() => onOpen(user)}>View profile<ArrowUpRight size={18}/></button>
    </article>; })}</div> : <div className="surface empty"><ContactRound size={34}/><h3>No matching profiles</h3><p>{search || status !== 'All statuses' ? 'Try a different name, location or status.' : 'Created accounts will appear here automatically.'}</p></div>}
  </section></CrmContent>;
}

export function PeopleProfileDetails({ person, profile, onOpenClient, onOpenEnquiry, onRefresh }: { person: ProfileUser; profile: PeopleProfile; onRefresh: () => unknown; onOpenClient: (id: string, type: 'lead' | 'project') => void; onOpenEnquiry?: () => void }) {
  const [search, setSearch] = useState(''), [filter, setFilter] = useState('All clients');
  const clients = profile.clients.filter(client => (filter === 'All clients' || client.outcome === filter) && [client.name, client.mobile, client.city].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <CrmContent><section className="people-profile-detail">
    <div className="people-profile-identity"><span className="people-profile-avatar"><CrmRaw>{person.name.slice(0, 2).toUpperCase()}</CrmRaw></span><div><strong>{roleLabel(person.role)}</strong><p><CrmRaw>{person.profile.company || person.email}</CrmRaw></p></div></div>
    <div className="people-profile-contact-links"><a href={`mailto:${person.email}`}><Mail size={15}/><CrmRaw>{person.email}</CrmRaw></a>{person.profile.mobile && <a href={`tel:${person.profile.mobile}`}><Phone size={15}/><CrmRaw>{person.profile.mobile}</CrmRaw></a>}<span><MapPin size={15}/><CrmRaw>{[person.profile.city, person.profile.state].filter(Boolean).join(', ') || '—'}</CrmRaw></span></div>
    <p className="people-profile-explainer">{person.role === 'PARTNER' ? 'Clients referred by this agent. Counts come from saved customer and project records.' : 'Clients created by or assigned to this employee, including project team assignments.'}</p>
    <div className="people-profile-stats">{[['Total clients',profile.stats.total],['Converted',profile.stats.converted],['In progress',profile.stats.pending],['Not converted',profile.stats.notConverted],['Completed projects',profile.stats.completed],['Archived clients',profile.stats.archived]].map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    {person.role !== 'PARTNER' && <p className="people-profile-explainer">Created: <CrmRaw>{profile.stats.created}</CrmRaw> · Assigned: <CrmRaw>{profile.stats.assigned}</CrmRaw></p>}
    {onOpenEnquiry && <button className="button button-secondary people-profile-source" onClick={onOpenEnquiry}><ContactRound size={16}/>View original enquiry</button>}
    <div className="people-profile-history-heading"><h3 className="detail-section-title">Client history</h3><button className="button button-secondary" onClick={() => void onRefresh()}><RefreshCw size={14}/>Refresh</button></div>
    <div className="people-profile-client-tools"><label><Search size={16}/><input aria-label="Search profile clients" type="search" placeholder="Search clients" value={search} onChange={event => setSearch(event.target.value)}/></label><select aria-label="Client outcome" value={filter} onChange={event => setFilter(event.target.value)}>{['All clients', 'Converted', 'In progress', 'Not converted', 'Archived'].map(value => <option key={value}>{value}</option>)}</select></div>
    {clients.length ? <div className="people-profile-clients">{clients.map(client => <article key={client.id}>
      <div className="people-profile-client-heading"><strong><CrmRaw>{client.name}</CrmRaw></strong><span className="badge blue">{client.outcome}</span></div><p><CrmRaw>{[client.mobile, client.city].filter(Boolean).join(' · ')}</CrmRaw></p><div className="people-profile-client-status"><span>Lead status: </span>{client.status}{client.projectStatus && <><span> · Project: </span>{client.projectStatus}</>}</div>
      {client.outcome !== 'Archived' && <div className="people-profile-client-actions"><button onClick={() => onOpenClient(client.id, 'lead')}>Customer details<ArrowUpRight size={14}/></button>{client.projectId && <button onClick={() => onOpenClient(client.projectId!, 'project')}><FolderKanban size={14}/>View project</button>}</div>}
      {client.projects.some(project => project.archived) && <details><summary>Previous project records</summary>{client.projects.filter(project => project.archived).map(project => <p key={project.id}><CrmRaw>{project.id}</CrmRaw> · {project.status} · Archived</p>)}</details>}
    </article>)}</div> : <p className="people-profile-no-clients">{profile.clients.length ? 'No clients match this filter.' : 'No clients recorded yet. New referrals will appear here automatically.'}</p>}
  </section></CrmContent>;
}

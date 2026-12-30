export const EMPLOYEE_ROLES = ['SALES', 'MANAGER', 'TECHNICAL', 'VERIFIER', 'FINANCE'];
const closedStatuses = new Set(['Lost', 'Rejected', 'Duplicate', 'Cancelled']);

// Referral attribution comes from the saved partner_id, never a name or email match.
// Deleted records remain in the admin-only profile history, not the live pipeline.
export function peopleProfiles(users, leads, projects) {
  const projectsByLead = new Map();
  for (const project of projects) {
    const list = projectsByLead.get(project.lead_id) || [];
    list.push(project); projectsByLead.set(project.lead_id, list);
  }
  return users.filter(user => user.role === 'PARTNER' || EMPLOYEE_ROLES.includes(user.role)).map(user => {
    const clients = [];
    for (const lead of leads) {
      const history = projectsByLead.get(lead.id) || [];
      const created = lead.owner_id === user.id;
      const assigned = lead.assigned_to === user.id || history.some(project => [project.manager_id, project.technician_id, project.verifier_id].includes(user.id));
      if (user.role === 'PARTNER' ? lead.partner_id !== user.id : !created && !assigned) continue;
      const current = history.find(project => !project.data?.deletedAt);
      const outcome = lead.data?.deletedAt ? 'Archived' : current && current.status !== 'Cancelled' ? 'Converted' : closedStatuses.has(lead.status) || current?.status === 'Cancelled' ? 'Not converted' : 'In progress';
      clients.push({ id: lead.id, name: lead.name, mobile: lead.mobile, city: lead.data?.city || '', status: lead.status, outcome, created, assigned, createdAt: lead.created_at, projectId: current?.id || null, projectStatus: current?.status || null, projects: history.map(project => ({ id: project.id, status: project.status, archived: Boolean(project.data?.deletedAt) })) });
    }
    return { id: user.id, stats: { total: clients.length, converted: clients.filter(client => client.outcome === 'Converted').length, pending: clients.filter(client => client.outcome === 'In progress').length, notConverted: clients.filter(client => client.outcome === 'Not converted').length, archived: clients.filter(client => client.outcome === 'Archived').length, completed: clients.filter(client => client.outcome !== 'Archived' && client.projectStatus === 'Completed').length, created: clients.filter(client => client.created).length, assigned: clients.filter(client => client.assigned).length }, clients };
  });
}

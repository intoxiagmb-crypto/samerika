import test from 'node:test';
import assert from 'node:assert/strict';
import { peopleProfiles } from '../lib/people-profiles.mjs';

test('profiles count persisted referrals once, distinguish outcomes and keep archived history', () => {
  const users = [{id:'agent',role:'PARTNER'}, {id:'other',role:'PARTNER'}, {id:'staff',role:'SALES'}, {id:'tech',role:'TECHNICAL'}, {id:'customer',role:'CUSTOMER'}, {id:'admin',role:'ADMIN'}];
  const leads = ['pending','converted','complete','lost','deleted','returned','cancelled','duplicate'].map(id => ({id,name:id,partner_id:'agent',owner_id:'agent',status:id==='lost'?'Lost':id==='duplicate'?'Duplicate':'New',data:id==='deleted'?{deletedAt:'2026-01-01'}:{}}));
  leads[1].assigned_to='staff';
  leads.push({id:'staff-created',name:'Employee lead',owner_id:'staff',partner_id:'other',status:'New',data:{}});
  const projects = [{id:'p1',lead_id:'converted',status:'Survey',technician_id:'tech',data:{}},{id:'p-old',lead_id:'converted',status:'Survey',data:{deletedAt:'2026-01-01'}},{id:'p2',lead_id:'complete',status:'Completed',data:{}},{id:'p3',lead_id:'returned',status:'Survey',data:{deletedAt:'2026-01-01'}},{id:'p4',lead_id:'cancelled',status:'Cancelled',data:{}}];
  const profiles=peopleProfiles(users,leads,projects), agent=profiles.find(p=>p.id==='agent');
  assert.deepEqual(agent.stats,{total:8,converted:2,pending:2,notConverted:3,archived:1,completed:1,created:8,assigned:0});
  assert.equal(agent.clients.find(c=>c.id==='converted').projects.length,2);
  assert.equal(agent.clients.find(c=>c.id==='returned').projectId,null);
  assert.equal(profiles.find(p=>p.id==='staff').stats.total,2);
  assert.equal(profiles.find(p=>p.id==='staff').stats.created,1);
  assert.equal(profiles.find(p=>p.id==='tech').stats.total,1);
  assert.equal(profiles.find(p=>p.id==='other').stats.total,1);
  assert.equal(profiles.length,4);
});

test('empty and suspended agent profiles remain available without invented clients',()=>{
  const [profile]=peopleProfiles([{id:'agent',role:'PARTNER',status:'Suspended'}],[],[]);
  assert.equal(profile.stats.total,0);assert.deepEqual(profile.clients,[]);
});

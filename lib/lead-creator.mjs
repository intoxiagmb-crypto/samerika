import {accountName} from './brand-name.mjs';

// New records keep the authenticated creator at creation time. Older records
// resolve the original creation audit before falling back to the lead owner.
export function leadCreator(lead){
 const saved=lead.data?.createdBy;
 const publicEnquiry=saved?.kind==='website'||(!saved&&(lead.creation_action==='enquiry.received'||lead.data?.activities?.some(activity=>activity.by==='Website visitor')));
 if(publicEnquiry)return {name:'Website visitor',role:'PUBLIC',kind:'website'};
 if(saved?.name)return {name:accountName(saved.name,saved.role),role:saved.role||'',kind:'user'};
 const name=lead.creation_action?lead.creation_name:lead.original_owner_name;
 const role=(lead.creation_action?lead.creation_role:lead.original_owner_role)||'';
 return name?{name:accountName(name,role),role,kind:'user'}:{name:'Not recorded',role:'',kind:'unknown'};
}
export function leadCreatorRole(role){
 return {ADMIN:'Admin',PARTNER:'Agent',SALES:'Sales staff',MANAGER:'Manager',TECHNICAL:'Technical staff',VERIFIER:'Verification staff',FINANCE:'Finance staff',CUSTOMER:'Customer',PUBLIC:'Website enquiry'}[role]||'Staff';
}

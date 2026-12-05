import {UserRound,Globe} from 'lucide-react';
import {CrmContent,CrmRaw} from './crm-language';
import {leadCreatorRole} from '@/lib/lead-creator.mjs';
type Creator={name:string;role:string;kind:string};
export default function LeadCreator({creator}:{creator?:Creator}){
 const website=creator?.kind==='website',unknown=!creator||creator.kind==='unknown';
 return <CrmContent><span className="lead-creator"><span className="lead-creator-icon">{website?<Globe size={16} aria-hidden="true"/>:<UserRound size={16} aria-hidden="true"/>}</span><span className="lead-creator-copy"><strong>{unknown?'Not recorded':website?'Website visitor':<CrmRaw>{creator.name}</CrmRaw>}</strong>{!unknown&&<small>{leadCreatorRole(creator.role)}</small>}</span></span></CrmContent>;
}

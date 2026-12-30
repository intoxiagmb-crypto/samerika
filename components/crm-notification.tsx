'use client';
import {Bell,UserRound,ChevronRight} from 'lucide-react';
import {CrmContent,CrmRaw} from '@/components/crm-language';
import {notificationDetails} from '@/lib/notification-context.mjs';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
export default function CrmNotification({notification,projects,leads,records,onOpen,date}:{notification:Row;projects:Row[];leads:Row[];records:Row[];onOpen:(row:Row,type:string)=>void;date:string}){
 const context=notificationDetails(notification,{projects,leads,records});
 const target=context.partnerEnquiry||context.task||context.project||context.lead;
 const type=context.partnerEnquiry?'partner-enquiry':context.task?'task':context.project?'project':'lead';
 const content=<><span className="crm-notification-icon"><Bell size={17} aria-hidden="true"/></span><span className="crm-notification-copy">{context.customerName&&<span className="crm-notification-customer"><UserRound size={13} aria-hidden="true"/><span>Customer</span>: <strong translate="no"><CrmRaw>{context.customerName}</CrmRaw></strong></span>}<span className="crm-notification-message">{context.message}</span><small>{date}</small></span>{target&&<ChevronRight size={16} aria-hidden="true"/>}</>;
 return <CrmContent>{target?<button className="crm-notification-item" onClick={()=>onOpen(target,type)}>{content}</button>:<div className="crm-notification-item">{content}</div>}</CrmContent>;
}

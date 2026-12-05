import {CrmContent,CrmRaw} from '@/components/crm-language';
import { projectTimelineHistory } from '@/lib/project-history.mjs';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const date = (value?: string) => value ? new Date(value.length === 10 ? `${value}T00:00:00Z` : value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...(value.length === 10 ? {} : { hour: '2-digit' as const, minute: '2-digit' as const }), timeZone: 'Asia/Kolkata' }) : 'Date not recorded';
const money=(value:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format((value||0)/100);
export default function ProjectHistory({project,records}:{project:Row;records:Row[]}){
 const groups=projectTimelineHistory(project,records);
 if(!groups.length)return null;
 return <CrmContent><details className="project-update-history"><summary>Update history</summary>{groups.map(group=><details key={group.id}><summary>{group.label}{group.archived?' · Earlier tracking':''} ({group.entries.length})</summary><ol>{[...group.entries].reverse().map((entry:Row,index:number)=><li key={index}><strong>{entry.status}</strong><span><CrmRaw>{entry.updatedBy||entry.by}</CrmRaw>{!entry.updatedBy&&!entry.by?'Employee not recorded':''} · {date(entry.eventDate||entry.at||entry.updatedAt)}</span>{entry.reference&&<p>Reference: <CrmRaw>{entry.reference}</CrmRaw></p>}{(entry.note||entry.evidence)&&<p><CrmRaw>{entry.note||entry.evidence}</CrmRaw></p>}{group.id==='payment-schedule'&&<p>Amount: {money(entry.financeAmount)} · 1st receipt: {money(entry.firstAmount)}{entry.firstDate?` (${date(entry.firstDate)})`:''} · 2nd receipt: {money(entry.secondAmount)}{entry.secondDate?` (${date(entry.secondDate)})`:''}{(entry.additionalInstallments||[]).map((receipt:Row,receiptIndex:number)=><span key={receiptIndex} className="payment-history-installment"> · <span>{`Installment ${receiptIndex+3}`}</span>: {money(receipt.amount)}{receipt.date?` (${date(receipt.date)})`:''}</span>)} · Balance: {money(entry.balance)}</p>}</li>)}</ol></details>)}</details></CrmContent>;
}

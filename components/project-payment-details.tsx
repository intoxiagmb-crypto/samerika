'use client';
import {CrmContent} from '@/components/crm-language';


import { useState } from 'react';
import {Save} from 'lucide-react';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Props = {project:Row; editable:boolean; saving:boolean; onUpdate?:(action:string,values:Row,message?:string)=>Promise<unknown>};
const money=(value:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value/100);
const initial=(saved:Row)=>({financeAmount:String((saved.financeAmount||0)/100),firstAmount:String((saved.firstAmount||0)/100),firstDate:saved.firstDate||'',secondAmount:String((saved.secondAmount||0)/100),secondDate:saved.secondDate||''});
export default function ProjectPaymentDetails({project,editable,saving,onUpdate}:Props){
 const saved=project.data.paymentSchedule||{};
 const [values,setValues]=useState(initial(saved));
 const [localError,setLocalError]=useState('');
 const amountLabel=project.data.finance==='Cash'?'Cash amount (₹)':'Finance amount (₹)';
 const fields=[['financeAmount',amountLabel,'number'],['firstAmount','1st received amount (₹)','number'],['firstDate','1st payment received date','date'],['secondAmount','2nd received amount (₹)','number'],['secondDate','2nd payment received date','date']] as const;
 const compactLabels:Record<string,string>={firstAmount:'1st amount (₹)',firstDate:'1st received date',secondAmount:'2nd amount (₹)',secondDate:'2nd received date'};
 const balance=Math.round(Number(values.financeAmount||0)*100)-Math.round(Number(values.firstAmount||0)*100)-Math.round(Number(values.secondAmount||0)*100);
 if(!editable)return <CrmContent><dl className="project-payment-summary"><div><dt>Payment mode</dt><dd>{project.data.finance||'Not set'}</dd></div>{fields.map(([name,label,type])=><div key={name}><dt>{label}</dt><dd>{saved[name]!==undefined&&saved[name]!==''?(type==='number'?money(saved[name]):saved[name]):'Not recorded'}</dd></div>)}<div><dt>Balance</dt><dd>{saved.balance!==undefined?money(saved.balance):'Not recorded'}</dd></div></dl></CrmContent>;
 return <CrmContent><form className="project-payment-form" onSubmit={async event=>{event.preventDefault();setLocalError('');if(!Number.isFinite(balance)||balance<0){setLocalError('Received amounts cannot exceed the finance / cash amount.');return;}await onUpdate?.('project.finance',{id:project.id,version:project.version,...values},'Payment details saved');}}>
  <div className="project-payment-grid">{fields.map(([name,label,type])=><label key={name}><span>{compactLabels[name]||label}</span><input aria-label={label} name={name} type={type} value={values[name]} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} required={type==='number'||Number(values[name==='firstDate'?'firstAmount':'secondAmount'])>0} disabled={saving} onChange={event=>setValues(current=>({...current,[name]:event.target.value}))}/></label>)}</div>
  <div className="project-payment-balance"><span>Balance</span><output aria-label="Payment balance">{Number.isFinite(balance)?money(balance):'—'}</output></div>
  {localError&&<p role="alert">{localError}</p>}
  <button className="button button-secondary project-payment-save" disabled={saving} type="submit"><Save size={15} aria-hidden="true"/>{saving?'Saving…':'Save payment details'}</button>
 </form></CrmContent>;
}

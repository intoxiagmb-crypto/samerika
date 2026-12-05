'use client';
import {CrmContent} from '@/components/crm-language';


import { Fragment, useState } from 'react';
import {LockKeyhole,PencilLine,Plus,Save,X} from 'lucide-react';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Props = {project:Row; editable:boolean; saving:boolean; onUpdate?:(action:string,values:Row,message?:string)=>Promise<unknown>};
const money=(value:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value/100);
type Installment={amount:string;date:string};
const ordinal=(number:number)=>`${number}${number%100>=11&&number%100<=13?'th':({1:'st',2:'nd',3:'rd'} as Record<number,string>)[number%10]||'th'}`;
const initial=(saved:Row)=>({financeAmount:String((saved.financeAmount||0)/100),firstAmount:String((saved.firstAmount||0)/100),firstDate:saved.firstDate||'',secondAmount:String((saved.secondAmount||0)/100),secondDate:saved.secondDate||'',additionalInstallments:(saved.additionalInstallments||[]).map((receipt:Row):Installment=>({amount:String((receipt.amount||0)/100),date:receipt.date||''})) as Installment[]});
export default function ProjectPaymentDetails({project,editable,saving,onUpdate}:Props){
 const saved=project.data.paymentSchedule||{};
 const [values,setValues]=useState(()=>initial(saved));
 // Existing schedules (including a saved zero amount) open locked. The parent
 // remounts this form when the server's payment changeId changes after saving.
 const [committedValues,setCommittedValues]=useState<ReturnType<typeof initial>|null>(()=>Object.keys(saved).length?initial(saved):null);
 const [editing,setEditing]=useState(()=>Object.keys(saved).length===0);
 const [localError,setLocalError]=useState('');
 const amountLabel=project.data.finance==='Cash'?'Cash amount (₹)':'Finance amount (₹)';
 const fields=[['financeAmount',amountLabel,'number'],['firstAmount','1st received amount (₹)','number'],['firstDate','1st payment received date','date'],['secondAmount','2nd received amount (₹)','number'],['secondDate','2nd payment received date','date']] as const;
 const compactLabels:Record<string,string>={firstAmount:'1st amount (₹)',firstDate:'1st received date',secondAmount:'2nd amount (₹)',secondDate:'2nd received date'};
 const balance=Math.round(Number(values.financeAmount||0)*100)-Math.round(Number(values.firstAmount||0)*100)-Math.round(Number(values.secondAmount||0)*100)-values.additionalInstallments.reduce((total,receipt)=>total+Math.round(Number(receipt.amount||0)*100),0);
 const updateInstallment=(index:number,key:keyof Installment,value:string)=>setValues(current=>({...current,additionalInstallments:current.additionalInstallments.map((receipt,i)=>i===index?{...receipt,[key]:value}:receipt)}));
 if(!editable)return <CrmContent><dl className="project-payment-summary"><div><dt>Payment mode</dt><dd>{project.data.finance||'Not set'}</dd></div>{fields.map(([name,label,type])=><div key={name}><dt>{label}</dt><dd>{saved[name]!==undefined&&saved[name]!==''?(type==='number'?money(saved[name]):saved[name]):'Not recorded'}</dd></div>)}{(saved.additionalInstallments||[]).map((receipt:Row,index:number)=><Fragment key={index}><div><dt>{`${ordinal(index+3)} received amount (₹)`}</dt><dd>{money(receipt.amount)}</dd></div><div><dt>{`${ordinal(index+3)} payment received date`}</dt><dd>{receipt.date||'Not recorded'}</dd></div></Fragment>)}<div><dt>Balance</dt><dd>{saved.balance!==undefined?money(saved.balance):'Not recorded'}</dd></div></dl></CrmContent>;
 return <CrmContent><form className="project-payment-form" data-editing={editing} onSubmit={async event=>{
  event.preventDefault();
  if(!editing||saving||!onUpdate)return;
  setLocalError('');
  if(!Number.isFinite(balance)||balance<0){setLocalError('Received amounts cannot exceed the finance / cash amount.');return;}
  try{
   const result=await onUpdate('project.finance',{id:project.id,version:project.version,...values},'Payment details saved');
   // The portal returns null on failure. Keep the draft open in that case.
   if(result){setCommittedValues(values);setEditing(false);}
  }catch{setLocalError('Unable to save payment details. Please try again.');}
 }}>
  {!editing&&<div className="project-payment-lock"><span><LockKeyhole size={15} aria-hidden="true"/>Payment details saved</span><button className="button button-secondary project-payment-edit" type="button" disabled={saving||!onUpdate} onClick={()=>{setValues(committedValues||initial(saved));setLocalError('');setEditing(true);}}><PencilLine size={15} aria-hidden="true"/>Edit payment details</button></div>}
  <div className="project-payment-grid">{fields.map(([name,label,type])=><label key={name}><span>{compactLabels[name]||label}</span><input aria-label={label} name={name} type={type} value={values[name]} readOnly={!editing} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} required={editing&&(type==='number'||Number(values[name==='firstDate'?'firstAmount':'secondAmount'])>0)} disabled={saving} onChange={event=>setValues(current=>({...current,[name]:event.target.value}))}/></label>)}{values.additionalInstallments.map((receipt,index)=><Fragment key={index}>
   <label><span>{`${ordinal(index+3)} amount (₹)`}</span><input aria-label={`${ordinal(index+3)} received amount (₹)`} name={`installment-${index+3}-amount`} type="number" min={0} step="0.01" value={receipt.amount} readOnly={!editing} required={editing} disabled={saving} onChange={event=>updateInstallment(index,'amount',event.target.value)}/></label>
   <label><span>{`${ordinal(index+3)} received date`}</span><input aria-label={`${ordinal(index+3)} payment received date`} name={`installment-${index+3}-date`} type="date" value={receipt.date} readOnly={!editing} required={editing&&Number(receipt.amount)>0} disabled={saving} onChange={event=>updateInstallment(index,'date',event.target.value)}/></label>
  </Fragment>)}</div>
  {editing&&<button className="button button-secondary project-payment-add" type="button" disabled={saving} onClick={()=>setValues(current=>({...current,additionalInstallments:[...current.additionalInstallments,{amount:'0',date:''}]}))}><Plus size={15} aria-hidden="true"/>Add installment</button>}
  <div className="project-payment-balance"><span>Balance</span><output aria-label="Payment balance">{Number.isFinite(balance)?money(balance):'—'}</output></div>
  {localError&&<p role="alert">{localError}</p>}
  {editing&&<div className="project-payment-actions">{committedValues&&<button className="button button-secondary project-payment-cancel" type="button" disabled={saving} onClick={()=>{setValues(committedValues);setLocalError('');setEditing(false);}}><X size={15} aria-hidden="true"/>Cancel</button>}<button className="button button-secondary project-payment-save" disabled={saving||!onUpdate} type="submit"><Save size={15} aria-hidden="true"/>{saving?'Saving…':'Save payment details'}</button></div>}
 </form></CrmContent>;
}

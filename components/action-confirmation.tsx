'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {ArrowRight,Trash2,X,LoaderCircle,AlertCircle} from 'lucide-react';
import {CrmContent,CrmRaw} from '@/components/crm-language';
export type ConfirmationKind='delete'|'convert'|'remove';
type Props={kind:ConfirmationKind;question:string;target:string;description?:string;busy?:boolean;error?:string;onCancel:()=>void;onConfirm:()=>unknown|Promise<unknown>};
export default function ActionConfirmation({kind,question,target,description,busy=false,error='',onCancel,onConfirm}:Props){
 const titleId=useId(),descriptionId=useId();const noButton=useRef<HTMLButtonElement>(null);const inFlight=useRef(false);
 const [pending,setPending]=useState(false),[localError,setLocalError]=useState('');const blocked=busy||pending;
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;noButton.current?.focus({preventScroll:true});return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
 useEffect(()=>{if(!blocked&&(error||localError))noButton.current?.focus();},[blocked,error,localError]);
 async function confirm(){if(busy||inFlight.current)return;inFlight.current=true;setPending(true);setLocalError('');try{await onConfirm();}catch{setLocalError('Could not complete this action. Please try again.');}finally{inFlight.current=false;setPending(false);}}
 return <CrmContent><div className="modal-backdrop action-confirm-backdrop" onClick={event=>{event.stopPropagation();if(event.target===event.currentTarget&&!blocked)onCancel();}}><section className={`action-confirmation confirmation-${kind}`} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={blocked} onKeyDown={event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!blocked)onCancel();}
  if(event.key==='Tab'){event.stopPropagation();const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));const first=buttons[0],last=buttons.at(-1);if(!first){event.preventDefault();return;}if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
 }}>
  <header><span className="action-confirm-icon">{kind==='convert'?<ArrowRight aria-hidden="true"/>:<Trash2 aria-hidden="true"/>}</span><button className="action-confirm-close" type="button" aria-label="Close confirmation" disabled={blocked} onClick={onCancel}><X size={20}/></button></header>
  <div className="action-confirm-body"><h2 id={titleId}>Are you sure?</h2><div id={descriptionId}><p className="action-confirm-question">{question}</p><p className="action-confirm-target" translate="no"><CrmRaw>{target}</CrmRaw></p>{description&&<p className="action-confirm-description">{description}</p>}</div>{(error||localError)&&<p className="action-confirm-error" role="alert"><AlertCircle size={17} aria-hidden="true"/>{error||localError}</p>}</div>
  <footer><button ref={noButton} className="action-confirm-no" type="button" disabled={blocked} onClick={onCancel}>No, cancel</button><button className="action-confirm-yes" type="button" disabled={blocked} onClick={()=>void confirm()}>{blocked?<LoaderCircle size={17} className="spin" aria-hidden="true"/>:kind==='convert'?<ArrowRight size={17} aria-hidden="true"/>:<Trash2 size={17} aria-hidden="true"/>}{blocked?'Saving…':kind==='convert'?'Yes, convert':kind==='remove'?'Yes, remove':'Yes, delete'}</button></footer>
 </section></div></CrmContent>;
}

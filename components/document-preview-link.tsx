'use client';
import {useCallback,useEffect,useState} from 'react';
import {CrmContent,useCrmLanguage} from '@/components/crm-language';
import DocumentPreview from './document-preview';
import { Eye } from 'lucide-react';

export default function DocumentPreviewLink({ id, name }: { id: string; name: string }) {
  const {language}=useCrmLanguage();
  const [open,setOpen]=useState(false);
  const close=useCallback(()=>{
    setOpen(false);
    if(window.history.state?.documentPreview===id)window.history.back();
  },[id]);
  useEffect(()=>{
    if(!open)return;
    const back=()=>setOpen(false);
    window.addEventListener('popstate',back);
    return()=>window.removeEventListener('popstate',back);
  },[open]);
  return <><CrmContent><button type="button" className="document-preview-link" onClick={()=>{
    const native=(window as Window & {SamerikaNative?:{previewDocument?:(options:{id:string;name:string;language:string})=>boolean}}).SamerikaNative;
    if(native?.previewDocument?.({id,name,language}))return;
    window.history.pushState({...window.history.state,documentPreview:id},'',window.location.href);
    setOpen(true);
  }} aria-label={`Preview ${name}`} title={`Preview ${name}`} aria-haspopup="dialog">
    <Eye size={18} aria-hidden="true"/><span>Preview</span>
  </button></CrmContent>{open&&<DocumentPreview id={id} name={name} onClose={close}/>}</>;
}

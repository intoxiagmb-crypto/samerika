'use client';
/* eslint-disable @next/next/no-img-element -- Private blob URLs stay on this device, outside the image optimizer. */
import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import dynamic from 'next/dynamic';
import {Download,X} from 'lucide-react';
import {CrmContent,CrmRaw} from './crm-language';

const PdfPreview=dynamic(()=>import('./pdf-preview'),{ssr:false,loading:()=> <CrmContent><p role="status">Loading preview…</p></CrmContent>});
type Preview={kind:'pdf';bytes:Uint8Array}|{kind:'image';url:string};

export default function DocumentPreview({id,name,onClose}:{id:string;name:string;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),title=useId();
  const [preview,setPreview]=useState<Preview|null>(null),[error,setError]=useState('');
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    // Keep Escape from also closing the document/project drawer underneath.
    const escape=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();onClose();}
    };
    window.addEventListener('keydown',escape,true);
    return()=>{window.removeEventListener('keydown',escape,true);document.body.style.overflow=overflow;element.close();};
  },[onClose]);
  useEffect(()=>{
    const controller=new AbortController();let imageUrl='';
    async function load(){
      try{
        // Fetch bytes without navigating: WebView must never hand Preview to DownloadManager.
        const response=await fetch(`/api/files?id=${encodeURIComponent(id)}&preview=1`,{signal:controller.signal,cache:'no-store'});
        if(!response.ok)throw new Error(response.status===401?'Sign in to continue.':response.status===403?'You do not have access to this document.':response.status===404?'File not found.':'Unable to load preview. Please try again.');
        const mime=response.headers.get('Content-Type')?.split(';')[0].trim();
        const blob=await response.blob();
        if(controller.signal.aborted)return;
        if(mime==='application/pdf'){
          const bytes=new Uint8Array(await blob.arrayBuffer());
          if(!controller.signal.aborted)setPreview({kind:'pdf',bytes});
        }else if(mime==='image/jpeg'||mime==='image/png'){
          imageUrl=URL.createObjectURL(blob);setPreview({kind:'image',url:imageUrl});
        }else throw new Error('Preview is not available for this file. Use Download to save it.');
      }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
    }
    void load();
    return()=>{controller.abort();if(imageUrl)URL.revokeObjectURL(imageUrl);};
  },[id]);
  return createPortal(<dialog ref={dialog} className="document-preview-dialog" aria-labelledby={title} onCancel={event=>{event.preventDefault();onClose();}}>
    <CrmContent><header className="document-preview-header"><div><span>Preview</span><h2 id={title}><CrmRaw>{name}</CrmRaw></h2></div><a className="button button-secondary" href={`/api/files?id=${encodeURIComponent(id)}`} download><Download size={16}/> Download</a><button type="button" className="icon-button" onClick={onClose} aria-label="Close preview"><X size={22}/></button></header>
    <div className="document-preview-body">
      {error?<p role="alert">{error}</p>:!preview?<p role="status">Loading preview…</p>:preview.kind==='pdf'?<PdfPreview bytes={preview.bytes}/>:<img className="document-preview-image" src={preview.url} alt={name} onError={()=>setError('Unable to load preview. Please try again.')}/>}
    </div></CrmContent>
  </dialog>,document.body);
}

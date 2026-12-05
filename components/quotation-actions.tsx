'use client';
import {CrmContent} from '@/components/crm-language';


import {useState} from 'react';
import {Download,MessageCircle,LoaderCircle,Share2} from 'lucide-react';
import {whatsappNumber} from '@/lib/quotation-policy.mjs';
import {useAndroidApp} from '@/hooks/use-android-app';

// Stored historical quotations have heterogeneous JSON data.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
type NativeWindow=Window & {SamerikaNative?:{sharePdf:(options:{url:string;name:string;target?:ShareTarget})=>Promise<void>}};
type ShareTarget='any'|'whatsapp';

export function QuotationPrintButton(){
 return <CrmContent><button className="button button-secondary quotation-print-button" onClick={()=>window.print()}><Download size={16}/> Print / save A4 PDF</button></CrmContent>;
}

export default function QuotationActions({quote,role}:{quote:Row;role:string}){
 const androidApp=useAndroidApp();
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [pdfFile,setPdfFile]=useState<File|null>(null),[published,setPublished]=useState(false);
 const permitted=['ADMIN','SALES','MANAGER','PARTNER'].includes(role);
 const ready=published||['Sent','Accepted'].includes(quote.status);
 const pdfPath=`/api/quotations/${encodeURIComponent(quote.id)}/pdf`;
 const phone=whatsappNumber(quote.data.customerDetails?.mobile);

 async function shareFile(target:ShareTarget='any'){
  if(busy)return;
  setError('');setNotice('');
  if(pdfFile&&navigator.canShare?.({files:[pdfFile]})){
   // A second tap preserves browser user activation after PDF preparation.
   setBusy(true);
   try{
    await navigator.share({files:[pdfFile],title:`Quotation ${quote.id}`});
    setNotice('PDF handed to the selected app. Complete sending there.');
   }catch(e){
    if((e as Error).name!=='AbortError')setError('Unable to open sharing. Download the PDF and attach it in your messaging app.');
   }finally{setBusy(false);}
   return;
  }
  const native=(window as NativeWindow).SamerikaNative;
  if(androidApp&&!native?.sharePdf){
   setError('Install the latest Samerika Power APK to share PDF attachments directly. You can still download this PDF and attach it in WhatsApp.');
   return;
  }
  setBusy(true);
  try{
   // Both share buttons prepare an authenticated attachment; neither creates a public link.
   const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'quote.file.prepare',data:{id:quote.id,publish:role==='ADMIN'&&!ready}})});
   const result=await response.json() as {error?:string;pdfPath:string;fileName:string};
   if(!response.ok)throw new Error(result.error||'Unable to prepare this quotation.');
   setPublished(true);
   if(androidApp&&native?.sharePdf){
    await native.sharePdf({url:new URL(result.pdfPath,location.origin).href,name:result.fileName,target});
    setNotice(target==='whatsapp'
     ? 'Select the customer’s contact in WhatsApp and press Send. If a share screen appears, choose WhatsApp. The quotation is attached as a PDF file.'
     : 'Choose an app and contact, then press Send. The PDF file is attached.');
   }else{
    const pdf=await fetch(result.pdfPath,{credentials:'same-origin'});
    if(!pdf.ok||!pdf.headers.get('Content-Type')?.includes('application/pdf'))throw new Error('Unable to download the quotation PDF. Please try again.');
    const file=new File([await pdf.blob()],result.fileName,{type:'application/pdf'});
    if(navigator.canShare?.({files:[file]})){
     setPdfFile(file);
     setNotice(target==='whatsapp'
      ? 'PDF ready. Tap “Send on WhatsApp” again, then choose WhatsApp and the customer’s contact.'
      : 'PDF ready. Tap “Share PDF file” to choose an app and contact.');
    }else{
     const url=URL.createObjectURL(file),link=document.createElement('a');
     link.href=url;link.download=result.fileName;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
     setNotice('This browser does not support sharing files. The PDF has been downloaded; attach it in WhatsApp or another app.');
    }
   }
  }catch(e){
   if((e as Error).name!=='AbortError')setError((e as Error).message);
  }finally{setBusy(false);}
 }

 async function revoke(){
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'quote.share.revoke',data:{id:quote.id}})});
   const result=await response.json() as {error?:string};
   if(!response.ok)throw new Error(result.error||'Unable to revoke links.');
   setNotice('All shared links for this quotation have been revoked.');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }

 return <CrmContent><section className="quotation-actions" aria-label="Download and share quotation" aria-busy={busy}>
  <div className="credential-actions">
   <a className="button button-secondary quotation-print-button" href={pdfPath} download><Download size={16}/> Download PDF</a>
   {!androidApp&&<QuotationPrintButton/>}
   {permitted&&<button className="button button-secondary" disabled={busy} onClick={()=>shareFile()}><Share2 size={16}/>{busy?'Please wait…':pdfFile?'Share PDF file':role==='ADMIN'&&!ready?'Approve & Share PDF':'Share PDF'}</button>}
   {permitted&&<button className="button button-glow" disabled={busy} onClick={()=>shareFile('whatsapp')}>
    {busy?<LoaderCircle size={16} className="spin"/>:<MessageCircle size={16}/>}
    {' '}{busy?'Please wait…':role==='ADMIN'&&!ready&&['Draft','Approved'].includes(quote.status)?'Approve & WhatsApp PDF':'Send on WhatsApp'}
   </button>}
   {role==='ADMIN'&&<button className="button button-secondary" disabled={busy} onClick={revoke}>Revoke shared links</button>}
  </div>
  {permitted&&phone&&<p>Customer: <b>{quote.data.customerDetails?.name||quote.data.customer}</b> · WhatsApp: <b>+{phone}</b></p>}
  {permitted&&!ready&&role!=='ADMIN'&&<p>Approve this quotation and mark it Sent before sharing it on WhatsApp.</p>}
  {permitted&&<p>To send the PDF, choose WhatsApp from the share screen, select the customer’s contact and press Send.</p>}
  {role==='ADMIN'&&<p>Revoking shared links does not recall PDF files already sent.</p>}
  {notice&&<p role="status">{notice}</p>}
  {error&&<p className="alert error" role="alert">{error}</p>}
 </section></CrmContent>;
}

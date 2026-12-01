'use client';
import {useState} from 'react';
import {Download,MessageCircle,Link2,LoaderCircle,Share2} from 'lucide-react';
import {whatsappNumber} from '@/lib/quotation-policy.mjs';
import {useAndroidApp} from '@/hooks/use-android-app';
// Stored historical quotations have heterogeneous JSON data.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row=Record<string,any>;
type NativeWindow=Window & {SamerikaNative?:{sharePdf:(options:{url:string;name:string})=>Promise<void>}};
type Share={url:string;whatsapp:string;expiresAt:number;recipient:{name:string;phone:string|null}};
export function QuotationPrintButton(){return <button className="button button-secondary quotation-print-button" onClick={()=>window.print()}><Download size={16}/> Print / save A4 PDF</button>;}
export default function QuotationActions({quote,role}:{quote:Row;role:string}){
 const androidApp=useAndroidApp();
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[share,setShare]=useState<Share|null>(null),[notice,setNotice]=useState('');
 const [pdfFile,setPdfFile]=useState<File|null>(null),[published,setPublished]=useState(false);
 const permitted=['ADMIN','SALES','MANAGER','PARTNER'].includes(role);
 const ready=published||['Sent','Accepted'].includes(quote.status);
 const pdfPath=`/api/quotations/${encodeURIComponent(quote.id)}/pdf`;
 const phone=whatsappNumber(quote.data.customerDetails?.mobile);
 async function prepare(){
  if(busy)return;
  if(!phone&&!androidApp){setError('Add a valid customer mobile number to this quotation before sharing.');return;}
  setBusy(true);setError('');setNotice('');setShare(null);
  try{
   const r=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'quote.share',data:{id:quote.id,publish:role==='ADMIN'&&!ready,chooseRecipient:androidApp&&!phone}})});
   const result=await r.json() as Share & {error?:string};if(!r.ok)throw new Error(result.error||'Unable to prepare quotation link.');
   if(!result.whatsapp||!result.url||!result.recipient||(!result.recipient.phone&&!androidApp))throw new Error('Unable to prepare customer WhatsApp. Please try again.');
   setShare(result);setPublished(true);
   window.location.assign(result.whatsapp);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function shareFile(){
  if(busy)return;
  setError('');setNotice('');
  if(pdfFile&&navigator.canShare?.({files:[pdfFile]})){
   // This second tap preserves browser user activation after PDF preparation.
   try{await navigator.share({files:[pdfFile],title:`Quotation ${quote.id}`});setNotice('PDF handed to the selected app. Complete sending there.');}
   catch(e){if((e as Error).name!=='AbortError')setError('Unable to open sharing. Download the PDF and attach it in your messaging app.');}
   return;
  }
  const native=(window as NativeWindow).SamerikaNative;
  if(androidApp&&!native?.sharePdf){setError('Install the latest Samerika Power APK to share PDF attachments directly. You can still download this PDF and attach it in WhatsApp.');return;}
  setBusy(true);
  try{
   const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'quote.file.prepare',data:{id:quote.id,publish:role==='ADMIN'&&!ready}})});
   const result=await response.json() as {error?:string;pdfPath:string;fileName:string};
   if(!response.ok)throw new Error(result.error||'Unable to prepare this quotation.');
   setPublished(true);
   if(androidApp&&native?.sharePdf){
    await native.sharePdf({url:new URL(result.pdfPath,location.origin).href,name:result.fileName});
    setNotice('Choose WhatsApp or another app, choose a contact and press Send. The PDF file is attached.');
   }else{
    const pdf=await fetch(result.pdfPath,{credentials:'same-origin'});
    if(!pdf.ok||!pdf.headers.get('Content-Type')?.includes('application/pdf'))throw new Error('Unable to download the quotation PDF. Please try again.');
    const file=new File([await pdf.blob()],result.fileName,{type:'application/pdf'});
    if(navigator.canShare?.({files:[file]})){
     setPdfFile(file);setNotice('PDF ready. Tap “Share PDF file” to choose an app and contact.');
    }else{
     const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=result.fileName;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
     setNotice('This browser does not support sharing files. The PDF has been downloaded; attach it in WhatsApp or another app.');
    }
   }
  }catch(e){if((e as Error).name!=='AbortError')setError((e as Error).message);}finally{setBusy(false);}
 }
 async function revoke(){
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'quote.share.revoke',data:{id:quote.id}})});
   const result=await r.json() as {error?:string;path:string;expiresAt:number};if(!r.ok)throw new Error(result.error||'Unable to revoke links.');
   setShare(null);setNotice('All shared links for this quotation have been revoked.');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="quotation-actions" aria-label="Download and share quotation"><div className="credential-actions"><a className="button button-secondary quotation-print-button" href={pdfPath} download><Download size={16}/> Download PDF</a>{!androidApp&&<QuotationPrintButton/>}{permitted&&<button className="button button-secondary" disabled={busy} onClick={shareFile}><Share2 size={16}/>{busy?'Please wait…':pdfFile?'Share PDF file':role==='ADMIN'&&!ready?'Approve & Share PDF':'Share PDF'}</button>}{permitted&&<button className="button button-glow" disabled={busy} onClick={prepare}>{busy?<LoaderCircle size={16} className="spin"/>:<MessageCircle size={16}/>} {busy?'Please wait…':role==='ADMIN'&&!ready&&['Draft','Approved'].includes(quote.status)?'Approve & WhatsApp PDF':androidApp?'Send on WhatsApp':'WhatsApp PDF to customer'}</button>}{role==='ADMIN'&&<button className="button button-secondary" disabled={busy} onClick={revoke}>Revoke shared links</button>}</div>
 {permitted&&phone&&<p>Customer: <b>{quote.data.customerDetails?.name||quote.data.customer}</b> · WhatsApp: <b>+{phone}</b></p>}
 {permitted&&!ready&&role!=='ADMIN'&&<p>Approve this quotation and mark it Sent before sharing it on WhatsApp.</p>}
 {permitted&&!phone&&(androidApp?<p>Choose the customer’s contact in WhatsApp, then press Send. The message includes a link to the quotation PDF.</p>:ready&&<p>A valid customer mobile number must be saved on the quotation for WhatsApp sharing.</p>)}
 {share&&<div className="quotation-share-ready"><p>{share.recipient.phone?<>Send to <b>{share.recipient.name}</b>: <b>+{share.recipient.phone}</b>.</>:<>Choose the recipient in WhatsApp.</>} Anyone with the link can view this quotation until {new Date(share.expiresAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}.</p><div className="credential-actions"><a className="button button-glow" href={share.whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={16}/> {share.recipient.phone?'Open customer WhatsApp':'Choose WhatsApp contact'}</a><a className="button button-secondary" href={share.url} target="_blank" rel="noopener noreferrer"><Download size={16}/> Open quotation PDF</a><button className="button button-secondary" onClick={async()=>{try{await navigator.clipboard.writeText(share.url);setNotice('Quotation link copied.');}catch{setNotice('Select and copy the quotation link below.');}}}><Link2 size={16}/> Copy quotation link</button></div><input aria-label="Quotation sharing link" readOnly value={share.url} onFocus={e=>e.target.select()}/><p>Review the prepared message and press Send in WhatsApp. The message contains this quotation’s number, total and link. The link opens the quotation PDF directly. To send the PDF as an attachment to any contact, use Share PDF.</p></div>}
 {permitted&&<p>Share PDF attaches the file to your chosen app. Shared files cannot be recalled by revoking links.</p>}
 {notice&&<p role="status">{notice}</p>}{error&&<p className="alert error" role="alert">{error}</p>}
 </section>;
}

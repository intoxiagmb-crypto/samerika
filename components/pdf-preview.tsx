'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Minus,Plus} from 'lucide-react';
import {getDocument,GlobalWorkerOptions,version,type PDFDocumentProxy,type RenderTask} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {CrmContent} from './crm-language';

const assets=`/pdfjs/${version}/`;
GlobalWorkerOptions.workerSrc=`${assets}pdf.worker.min.mjs`;

export default function PdfPreview({bytes}:{bytes:Uint8Array}){
  const [pdf,setPdf]=useState<PDFDocumentProxy|null>(null),[page,setPage]=useState(1),[zoom,setZoom]=useState(1);
  const [width,setWidth]=useState(0),[busy,setBusy]=useState(true),[error,setError]=useState('');
  const container=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    let active=true;
    const task=getDocument({data:bytes.slice(),cMapUrl:`${assets}cmaps/`,cMapPacked:true,standardFontDataUrl:`${assets}standard_fonts/`,wasmUrl:`${assets}wasm/`});
    task.promise.then(document=>{if(active)setPdf(document);}).catch(e=>{
      if(active){setError(e.name==='PasswordException'?'This PDF is password protected. Download it to open with your password.':'Unable to preview this PDF. You can still download it.');setBusy(false);}
    });
    return()=>{active=false;void task.destroy();};
  },[bytes]);
  useEffect(()=>{
    const observer=new ResizeObserver(entries=>setWidth(entries[0].contentRect.width));
    observer.observe(container.current!);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!pdf||!width)return;
    let active=true,render:RenderTask|undefined;
    async function draw(){
      setBusy(true);setError('');
      try{
        const pdfPage=await pdf!.getPage(page);
        if(!active)return;
        const natural=pdfPage.getViewport({scale:1});
        const viewport=pdfPage.getViewport({scale:Math.min(width,1000)/natural.width*zoom});
        // One page at a time and a bounded backing canvas keep mobile memory predictable.
        const ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(6_000_000/(viewport.width*viewport.height)));
        const target=canvas.current!;
        target.width=Math.ceil(viewport.width*ratio);target.height=Math.ceil(viewport.height*ratio);
        target.style.width=`${viewport.width}px`;target.style.height=`${viewport.height}px`;
        render=pdfPage.render({canvas:target,viewport,transform:[ratio,0,0,ratio,0,0]});
        await render.promise;
      }catch(e){if(active&&(e as Error).name!=='RenderingCancelledException')setError('Unable to preview this PDF. You can still download it.');}
      finally{if(active)setBusy(false);}
    }
    void draw();return()=>{active=false;render?.cancel();};
  },[pdf,page,width,zoom]);
  return <CrmContent><div className="pdf-preview-controls">
    <button type="button" className="icon-button" aria-label="Previous page" disabled={!pdf||page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={20}/></button>
    <span aria-live="polite">{pdf?`${page} / ${pdf.numPages}`:'—'}</span>
    <button type="button" className="icon-button" aria-label="Next page" disabled={!pdf||page>=pdf.numPages} onClick={()=>setPage(page+1)}><ChevronRight size={20}/></button>
    <button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom<=1} onClick={()=>setZoom(zoom-0.25)}><Minus size={18}/></button>
    <span>{Math.round(zoom*100)}%</span>
    <button type="button" className="icon-button" aria-label="Zoom in" disabled={zoom>=3} onClick={()=>setZoom(zoom+0.25)}><Plus size={18}/></button>
  </div><div className="pdf-preview-pages" ref={container} aria-busy={busy}>
    {busy&&<p role="status">Loading preview…</p>}{error&&<p role="alert">{error}</p>}
    <canvas ref={canvas} role="img" aria-label={`PDF page ${page}`} style={{visibility:busy||error?'hidden':'visible'}}/>
  </div></CrmContent>;
}

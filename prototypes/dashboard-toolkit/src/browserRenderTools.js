import { openBrowserPdf, pdfFileBytes } from './pdfPreview.js';
import { selectedPages } from './pdfEditorModel.js';
export async function renderBrowserTool(tool,file,options,signal,progress) {
  const task=openBrowserPdf(await pdfFileBytes(file));
  const stop=()=>task.destroy().catch(()=>{});
  signal.addEventListener('abort',stop,{once:true});
  try {
    if(signal.aborted)throw new DOMException('Cancelled','AbortError');
    const document=await task.promise;
    if(document.numPages<1||document.numPages>300)throw new Error('Choose a PDF with 1–300 pages.');
    const selection=selectedPages(options.pages||'all',document.numPages),outputs=[],texts=[];
    let totalBytes=0;
    for(const [index,number] of selection.entries()) {
      if(signal.aborted)throw new DOMException('Cancelled','AbortError');
      const page=await document.getPage(number);
      if(tool==='pdf-text') {
        const content=await page.getTextContent();
        texts.push(content.items.map(item=>item.str==null?'':item.str+(item.hasEOL?'\n':' ')).join(''));
      } else {
        const dpi=options.dpi??150,format=options.format||'png';
        if(!Number.isFinite(dpi)||dpi<72||dpi>300||!['png','jpg'].includes(format))throw new Error('Choose PNG/JPG and 72–300 DPI.');
        const viewport=page.getViewport({scale:dpi/72});
        if(viewport.width*viewport.height>40_000_000)throw new Error('This render is too large. Choose a lower DPI.');
        const canvas=window.document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
        try {
          const rendering=page.render({canvasContext:canvas.getContext('2d'),viewport});
          const cancel=()=>rendering.cancel();signal.addEventListener('abort',cancel,{once:true});
          try { await rendering.promise; } finally {signal.removeEventListener('abort',cancel);}
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.95));
          if(!blob)throw new Error('Could not create this image. Choose a lower DPI.');
          totalBytes+=blob.size;if(totalBytes>250*1024*1024)throw new Error('The result is too large. Choose fewer pages.');
          outputs.push({name:`page-${String(number).padStart(3,'0')}.${format}`,blob});
        } finally {canvas.width=0;canvas.height=0;}
      }
      page.cleanup();progress({completed:index+1,total:selection.length});
    }
    if(tool==='pdf-text') {
      if(!texts.some(text=>text.trim()))throw new Error('No text was found. Scanned pages need OCR, which is coming soon.');
      outputs.push({name:'result.txt',blob:new Blob([texts.join('\n\n')],{type:'text/plain;charset=utf-8'})});
    }
    return outputs;
  } catch(error) {if(signal.aborted)throw new DOMException('Cancelled','AbortError');throw error.name==='PasswordException'?new Error('Unlock this PDF before using this tool.'):error;}
  finally {signal.removeEventListener('abort',stop);await task.destroy();}
}

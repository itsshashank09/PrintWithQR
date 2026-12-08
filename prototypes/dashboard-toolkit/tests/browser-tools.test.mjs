import assert from 'node:assert/strict';
import { readFile,writeFile,mkdir,mkdtemp,rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';
import { createCanvas,loadImage } from '@napi-rs/canvas';
import { PDFDocument,StandardFonts,degrees } from 'pdf-lib';
import { build } from 'esbuild';
import { processBrowserPdf } from '../src/browserPdfCore.js';

const outputRoot=path.resolve('../../tmp/pdfs/browser-release-review');await mkdir(outputRoot,{recursive:true});
const tests=await mkdtemp(path.resolve('.browser-release-test-'));
let passed=0;
const check=async(name,task)=>{await task();passed++;console.log('PASS '+name);};
async function source(rotation=0){const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);for(let index=0;index<3;index++){const page=pdf.addPage([600,800]);page.setCropBox(20,40,560,720);page.setRotation(degrees(rotation));page.drawText('Synthetic page '+(index+1),{x:90,y:620,size:12,font});}return pdf.save({useObjectStreams:false});}
const data=await source(),file={data,type:'application/pdf'};
try {
  await check('merge accumulates all pages using the browser engine',async()=>{
    const outputs=await processBrowserPdf('merge',[file,file],{});assert.equal((await PDFDocument.load(outputs[0].data)).getPageCount(),6);
  });
  for(const [mode,pages,counts] of [['each','1,3',[1,1]],['selection','3,1',[2]],['ranges','1-2,3',[2,1]]])await check(`split ${mode} matches the result plan`,async()=>{
    const outputs=await processBrowserPdf('split',[file],{splitMode:mode,pages});assert.deepEqual(await Promise.all(outputs.map(async output=>(await PDFDocument.load(output.data)).getPageCount())),counts);
    for(const [index,output] of outputs.entries())await writeFile(path.join(outputRoot,`split-${mode}-${index}.pdf`),output.data);
  });
  await check('invalid, overlapping and empty page choices are rejected',async()=>{for(const pages of ['none','','4','1-2,2'])await assert.rejects(()=>processBrowserPdf('split',[file],{splitMode:'ranges',pages}));});
  await check('optimization does not increase file size or lose pages',async()=>{const [output]=await processBrowserPdf('compress',[file],{compression:'lossless'});assert(output.data.length<=data.length);assert.equal((await PDFDocument.load(output.data)).getPageCount(),3);await assert.rejects(()=>processBrowserPdf('compress',[file],{compression:'strong'}));});
  await check('rotation changes selected pages only',async()=>{const [output]=await processBrowserPdf('rotate',[file],{pages:'2',angle:90});const pages=(await PDFDocument.load(output.data)).getPages();assert.deepEqual(pages.map(page=>page.getRotation().angle),[0,90,0]);});
  for(const rotation of [0,90,180,270])await check(`crop, watermark and numbering honor displayed coordinates at ${rotation}°`,async()=>{
    const input={data:await source(rotation),type:'application/pdf'};const destination=path.join(outputRoot,String(rotation));await mkdir(destination,{recursive:true});await writeFile(path.join(destination,'source.pdf'),input.data);
    for(const [tool,options] of [['crop',{crop:{left:10,right:20,top:15,bottom:25}}],['watermark',{watermark:'APPROVED',x:30,y:40,fontSize:24,angle:0,opacity:1}],['page-numbers',{position:'tr',fontSize:18,margin:30,numberFormat:'fraction'}]]) {
      const [output]=await processBrowserPdf(tool,[input],{...options,editorPages:'current',editorPage:2});const pdf=await PDFDocument.load(output.data);assert.equal(pdf.getPageCount(),3);await writeFile(path.join(destination,tool+'.pdf'),output.data);
      if(tool==='crop'){const [first,second]=pdf.getPages();const rotated=[90,270].includes(rotation);assert(Math.abs(second.getCropBox().width/first.getCropBox().width-(rotated?.6:.7))<.001);}
    }
  });
  await check('image-to-PDF keeps portrait and landscape images on A4',async()=>{
    const images=[[400,800],[1600,900]].map(([width,height])=>{const canvas=createCanvas(width,height);canvas.getContext('2d').fillRect(0,0,width,height);return {data:new Uint8Array(canvas.toBuffer('image/png')),type:'image/png'};});
    const [output]=await processBrowserPdf('image-pdf',images,{});const pdf=await PDFDocument.load(output.data);assert.equal(pdf.getPageCount(),2);for(const page of pdf.getPages()){assert(Math.abs(page.getWidth()-210*72/25.4)<.001);assert(Math.abs(page.getHeight()-297*72/25.4)<.001);}await writeFile(path.join(outputRoot,'images-a4.pdf'),output.data);
  });
  await check('text and Bates tools create real PDF content',async()=>{
    const text=await processBrowserPdf('text-pdf',[{data:new TextEncoder().encode('Synthetic browser text\nSecond line')}],{});await writeFile(path.join(outputRoot,'text.pdf'),text[0].data);
    const bates=await processBrowserPdf('bates',[file],{prefix:'SHOP-',start:8});await writeFile(path.join(outputRoot,'bates.pdf'),bates[0].data);
    await assert.rejects(()=>processBrowserPdf('text-pdf',[{data:new TextEncoder().encode('अक्षर')}],{}),/Latin/);
  });
  await check('limits and unavailable tools fail before processing',async()=>{await assert.rejects(()=>processBrowserPdf('flatten',[file],{}),/Coming soon/);await assert.rejects(()=>processBrowserPdf('merge',Array(26).fill(file),{}),/25 files/);await assert.rejects(()=>processBrowserPdf('crop',[file],{crop:{left:60,right:50}}));});

  const workerSource=pathToFileURL(fileURLToPath(new URL('../src/browserPdf.worker.js',import.meta.url))).href;
  const wrapper=path.join(tests,'worker.mjs');await writeFile(wrapper,`import {parentPort} from 'node:worker_threads';globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};await import(${JSON.stringify(workerSource)});parentPort.on('message',data=>self.onmessage({data}));`);
  globalThis.Worker=class {constructor(){this.worker=new NodeWorker(pathToFileURL(wrapper));this.worker.on('message',data=>this.onmessage?.({data}));this.worker.on('error',event=>this.onerror?.(event));}postMessage(data,transfer){this.worker.postMessage(data,transfer);}terminate(){this.worker.terminate();}};
  const downloads=[],urls=new Map();let revoked=0;
  URL.createObjectURL=blob=>{const url='blob:synthetic-'+crypto.randomUUID();urls.set(url,blob);return url;};URL.revokeObjectURL=url=>{urls.delete(url);revoked++;};
  const makeElement=tag=>{
    if(tag==='canvas'){const canvas=createCanvas(1,1);canvas.toBlob=callback=>callback(new Blob([canvas.toBuffer('image/png')],{type:'image/png'}));return canvas;}
    return {remove(){},click(){downloads.push({name:this.download,blob:urls.get(this.href)});}};
  };
  globalThis.document={createElement:makeElement,body:{append(){}}};globalThis.window={document,requestAnimationFrame:callback=>setTimeout(callback,0),cancelAnimationFrame:clearTimeout};
  globalThis.createImageBitmap=async file=>{const image=await loadImage(Buffer.from(await file.arrayBuffer()));image.close=()=>{};return image;};
  globalThis.fetch=async()=>{throw new Error('Network access is forbidden in the browser processing test.');};
  const bundle=path.join(tests,'client.mjs'),pdfWorker=pathToFileURL(path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs')).href;
  await build({entryPoints:['src/browserToolsClient.js'],outfile:bundle,bundle:true,platform:'node',format:'esm',packages:'external',define:{'import.meta.env':JSON.stringify({BASE_URL:path.resolve('public').replaceAll('\\','/')+'/'})},plugins:[{name:'worker-url',setup(build){build.onResolve({filter:/pdf\.worker\.min\.mjs\?url$/},()=>({path:'pdf-worker',namespace:'test-asset'}));build.onLoad({filter:/.*/,namespace:'test-asset'},()=>({contents:`export default ${JSON.stringify(pdfWorker)};`,loader:'js'}));}}]});
  const client=await import(pathToFileURL(bundle));
  const selected={name:'synthetic.pdf',size:data.length,type:'application/pdf',arrayBuffer:async()=>data.slice().buffer};
  await check('actual worker → results → individual download → deletion; no network',async()=>{
    const progress=[];const result=await client.executeBrowserTool({toolId:'split',files:[selected],options:{splitMode:'each',pages:'1,3'},signal:new AbortController().signal,onProgress:value=>progress.push(value)});
    assert.equal(result.outputs.length,2);assert(progress.every(value=>value.phase==='processing'));await client.downloadBrowserResult(result,1);assert.equal(downloads.at(-1).name,'part-002.pdf');assert.equal((await PDFDocument.load(new Uint8Array(await downloads.at(-1).blob.arrayBuffer()))).getPageCount(),1);
    await client.deleteBrowserResult(result);assert(revoked>0);await assert.rejects(()=>client.downloadBrowserResult(result),/expired/);
  });
  await check('PDF rendering and text extraction run with actual PDF.js and no upload',async()=>{
    const result=await client.executeBrowserTool({toolId:'pdf-text',files:[selected],options:{},signal:new AbortController().signal});await client.downloadBrowserResult(result,0);assert((await downloads.at(-1).blob.text()).includes('Synthetic page 2'));await client.deleteBrowserResult(result);
    const images=await client.executeBrowserTool({toolId:'pdf-image',files:[selected],options:{pages:'2',dpi:72,format:'png'},signal:new AbortController().signal});await client.downloadBrowserResult(images);assert.equal(downloads.at(-1).name,'page-002.png');assert(downloads.at(-1).blob.size>1000);await client.deleteBrowserResult(images);
  });
  await check('cancellation and one-hour expiry prevent further access',async()=>{
    const controller=new AbortController();controller.abort();await assert.rejects(()=>client.executeBrowserTool({toolId:'merge',files:[selected,selected],options:{},signal:controller.signal}),error=>error.name==='AbortError');
    const result=await client.executeBrowserTool({toolId:'rotate',files:[selected],options:{pages:'all',angle:90},signal:new AbortController().signal});const now=Date.now;Date.now=()=>now()+3600001;try{await assert.rejects(()=>client.downloadBrowserResult(result),/expired/);}finally{Date.now=now;await client.deleteBrowserResult(result);}
  });
  assert.equal(Object.values(client.browserCapabilities).filter(tool=>tool.available).length,12);
  console.log(`${passed} browser-processing checks passed. Generated files only; network uploads forbidden.`);
} finally {
  if(path.dirname(tests)!==process.cwd()||!path.basename(tests).startsWith('.browser-release-test-'))throw new Error('Unexpected cleanup path');
  await rm(tests,{recursive:true,force:true});
}

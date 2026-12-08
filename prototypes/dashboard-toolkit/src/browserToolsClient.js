import { toolGroups } from './catalog.js';
const enabled=new Set(['merge','split','compress','pdf-image','image-pdf','pdf-text','rotate','crop','watermark','page-numbers','bates','text-pdf']);
const jobs=new Map();
let expiryTimer;
export const browserCapabilities=Object.fromEntries(toolGroups.flatMap(group=>group.tools).map(tool=>[tool.id,{available:enabled.has(tool.id),location:'device',features:{strongCompression:false},reason:enabled.has(tool.id)?'':'Coming soon!! This tool needs the hosted document engine.'}]));
const checkAbort=signal=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');};
async function bytes(file) {
  if(file.arrayBuffer)return new Uint8Array(await file.arrayBuffer());
  return new Uint8Array(await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read the selected file.'));reader.readAsArrayBuffer(file);}));
}
function orientation(data) {
  if(data[0]!==255||data[1]!==216)return 1;
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  let position=2;
  while(position+4<data.length&&data[position]===255) {
    const marker=data[position+1],length=view.getUint16(position+2);if(length<2||position+2+length>data.length)break;
    if(marker===225&&String.fromCharCode(...data.slice(position+4,position+8))==='Exif') {
      const start=position+10;if(start+8>=data.length)return 1;const little=view.getUint16(start)===0x4949;
      const directory=start+view.getUint32(start+4,little);if(directory+2>=data.length)return 1;
      const entries=Math.min(view.getUint16(directory,little),256);
      for(let index=0;index<entries;index++){const offset=directory+2+index*12;if(offset+12>data.length)break;if(view.getUint16(offset,little)===274)return view.getUint16(offset+8,little);}
    }
    position+=2+length;
  }
  return 1;
}
async function imageInput(file,data) {
  const extension=file.name.split('.').at(-1).toLowerCase();
  if(extension==='png') {
    if(data.length<24||data[0]!==137||data[1]!==80||data[2]!==78||data[3]!==71)throw new Error('This file is not a valid PNG.');
    const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
    if(view.getUint32(16)*view.getUint32(20)>40_000_000)throw new Error('Choose images up to 40 megapixels.');
    return {data,type:'image/png'};
  }
  if(['jpg','jpeg'].includes(extension)&&orientation(data)===1)return {data,type:'image/jpeg'};
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  try {
    if(bitmap.width*bitmap.height>40_000_000)throw new Error('Choose images up to 40 megapixels.');
    const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
    try {canvas.getContext('2d').drawImage(bitmap,0,0);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('This image could not be read.');return {data:new Uint8Array(await blob.arrayBuffer()),type:'image/png'};}
    finally {canvas.width=0;canvas.height=0;}
  } finally {bitmap.close();}
}
function workerTask(toolId,files,options,signal,progress) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./browserPdf.worker.js',import.meta.url),{type:'module'});
    const done=(callback,value)=>{clearTimeout(timeout);signal.removeEventListener('abort',abort);worker.terminate();callback(value);};
    const abort=()=>done(reject,new DOMException('Cancelled','AbortError'));
    const timeout=setTimeout(()=>done(reject,new Error('Processing took too long. Choose fewer pages and retry.')),180000);
    worker.onmessage=event=>{if(event.data.progress)progress(event.data.progress);else if(event.data.error)done(reject,new Error(event.data.error));else done(resolve,event.data.outputs.map(output=>({name:output.name,blob:new Blob([output.data],{type:output.type})})));};
    worker.onerror=()=>done(reject,new Error('This file could not be processed. Choose fewer pages or try a new PDF.'));
    signal.addEventListener('abort',abort,{once:true});
    if(signal.aborted){abort();return;}
    worker.postMessage({toolId,files,options},files.map(file=>file.data.buffer));
  });
}
function expire() {
  for(const [id,job] of jobs)if(Date.now()>=job.expiresAt*1000){for(const url of job.urls)URL.revokeObjectURL(url);jobs.delete(id);}
  if(!jobs.size){clearInterval(expiryTimer);expiryTimer=null;}
}
export async function executeBrowserTool({toolId,files,options={},signal,onProgress=()=>{}}) {
  expire();checkAbort(signal);
  if(!enabled.has(toolId))throw new Error('Coming soon!!');
  const tool=toolGroups.flatMap(group=>group.tools).find(tool=>tool.id===toolId);
  if(!files.length||files.length>25||files.reduce((sum,file)=>sum+file.size,0)>50*1024*1024||files.some(file=>file.size<1||!tool.accept.split(',').some(extension=>file.name.toLowerCase().endsWith(extension))))throw new Error('Choose supported files, up to 25 files and 50 MB total.');
  if(jobs.size>=16)throw new Error('Delete an earlier result before processing more files.');
  const progress=value=>onProgress({phase:'processing',location:'device',...value});
  progress({completed:0,total:files.length});
  let outputs;
  if(['pdf-text','pdf-image'].includes(toolId)) outputs=await (await import('./browserRenderTools.js')).renderBrowserTool(toolId,files[0],options,signal,progress);
  else {
    const inputs=[];
    for(const file of files){checkAbort(signal);const data=await bytes(file);inputs.push({...(toolId==='image-pdf'?await imageInput(file,data):{data,type:file.type}),sourceSize:file.size});}
    checkAbort(signal);outputs=await workerTask(toolId,inputs,options,signal,progress);
  }
  checkAbort(signal);
  if(!outputs?.length||outputs.reduce((sum,output)=>sum+output.blob.size,0)>250*1024*1024)throw new Error('No valid result was produced, or it exceeded the output limit.');
  const id=crypto.randomUUID(),expiresAt=Date.now()/1000+3600;
  jobs.set(id,{outputs,expiresAt,urls:new Set()});
  if(!expiryTimer){expiryTimer=setInterval(expire,30000);expiryTimer.unref?.();}
  return {id,name:outputs[0].name,bytes:outputs.reduce((sum,output)=>sum+output.blob.size,0),status:'Completed',expiresAt,outputs:outputs.map((output,index)=>({index,name:output.name,bytes:output.blob.size})),location:'device'};
}
export async function downloadBrowserResult(record,index) {
  expire();const job=jobs.get(record.id);if(!job)throw new Error('This result expired or was cleared. Process the document again.');
  const outputs=index==null?job.outputs:job.outputs.filter((_output,position)=>position===index);if(!outputs.length)throw new Error('This result file is not available.');
  for(const output of outputs){const url=URL.createObjectURL(output.blob);job.urls.add(url);const link=document.createElement('a');link.href=url;link.download=output.name;document.body.append(link);link.click();link.remove();const timer=setTimeout(()=>{URL.revokeObjectURL(url);job.urls.delete(url);},60000);timer.unref?.();}
}
export async function deleteBrowserResult(record) {const job=jobs.get(record.id);if(job)for(const url of job.urls)URL.revokeObjectURL(url);jobs.delete(record.id);expire();}

import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from '../frontend/node_modules/vite/dist/node/index.js';
import React from '../frontend/node_modules/react/index.js';
import { renderToStaticMarkup } from '../frontend/node_modules/react-dom/server.node.js';
const server = await createServer({ root:fileURLToPath(new URL('../frontend',import.meta.url)),server:{middlewareMode:true},appType:'custom' });
try {
  const {default: Progress} = await server.ssrLoadModule('/src/components/UploadProgress.jsx');
  for(const [phase,uploaded,percent] of [['uploading',0,0],['uploading',3,67],['failed',3,67],['submitting',5,100]]){
    const html=renderToStaticMarkup(React.createElement(Progress,{phase,percent,index:4,uploaded,total:5,sending:phase==='uploading',onPause:()=>{}}));
    assert.match(html,new RegExp('Uploaded: '+uploaded+' of 5 files'));assert.match(html,/<progress/);assert.doesNotMatch(html,/\.png|\.pdf/);
    if(phase==='failed')assert.match(html,/Retry to continue/);
  }
  const {default: Details} = await server.ssrLoadModule('/src/components/UploadFileDetails.jsx');
  const details=renderToStaticMarkup(React.createElement(Details,{files:[{id:'test',type:'image',pages:1,file:{name:'synthetic.png'}}],estimates:[{pages:1,amount:5}],printType:'bw',paperSize:'A4',rate:5,totalPages:1,totalAmount:5}));
  assert.match(details,/synthetic\.png/);assert.doesNotMatch(details,/<progress|Uploaded:/);
  const {default: Queue} = await server.ssrLoadModule('/src/components/PrintQueue.jsx');
  const orders=Array.from({length:3},(_,n)=>({id:'test-'+n,shop_id:'shop-a',customer_access_hash:'a'.repeat(64),file_path:'shop-a/'+n+'.png',file_name:n+'.png',status:'Pending',created_at:new Date().toISOString(),pages_to_print:1,total_amount:5,print_type:'bw',paper_size:'A4'}));
  const queue=renderToStaticMarkup(React.createElement(Queue,{orders,refresh:async()=>{},printPdf:async()=>{},savePdf:async()=>{}}));
  assert.equal((queue.match(/Print all 3 images/g)||[]).length,1);assert.equal((queue.match(/Download all images/g)||[]).length,1);assert.doesNotMatch(queue,/ZIP · download unchanged/);assert.match(queue,/role="timer"/);assert.match(queue,/until files expire/);assert.match(queue,/59:59/);
  const mixed=renderToStaticMarkup(React.createElement(Queue,{orders:[...orders,{id:'pdf-a',shop_id:'shop-a',customer_access_hash:'a'.repeat(64),file_path:'shop-a/three.pdf',file_name:'three.pdf',status:'Pending',created_at:new Date().toISOString(),pages_to_print:3,total_amount:7.5,print_type:'bw',paper_size:'A4',print_options:{documentPages:3}},{id:'pdf-b',shop_id:'shop-a',customer_access_hash:'a'.repeat(64),file_path:'shop-a/two.pdf',file_name:'two.pdf',status:'Pending',created_at:new Date().toISOString(),pages_to_print:2,total_amount:5,print_type:'bw',paper_size:'A4',print_options:{documentPages:2}}],refresh:async()=>{},printPdf:async()=>{},savePdf:async()=>{}}));
  assert.match(mixed,/PDF · 3 total pages · 3 to print/);assert.match(mixed,/PDF · 2 total pages · 2 to print/);assert.match(mixed,/₹7\.50/);assert.doesNotMatch(mixed,/Submission total|These retry links/);
  const pdfDetails=renderToStaticMarkup(React.createElement(Details,{files:[{id:'pdf',type:'pdf',pages:5,file:{name:'synthetic.pdf'}}],estimates:[{pages:2,amount:20}],printType:'color',paperSize:'A4',rate:10,totalPages:2,totalAmount:20}));
  assert.match(pdfDetails,/PDF · 5 pages/);assert.match(pdfDetails,/2 to print/);assert.match(pdfDetails,/₹20/);
  const archiveDetails=renderToStaticMarkup(React.createElement(Details,{files:[{id:'zip',type:'zip',pages:null,file:{name:'synthetic.zip'}}],estimates:[{pages:null,amount:null,pricePending:true}],printType:'bw',paperSize:'A4',rate:5,totalPages:0,totalAmount:0}));
  assert.match(archiveDetails,/Price confirmed by the shop/);assert.doesNotMatch(archiveDetails,/₹0|Image · 1 page|0 to print/);
  const archiveQueue=renderToStaticMarkup(React.createElement(Queue,{orders:[{id:'zip',file_path:'shop-a/test.zip',file_name:'synthetic.zip',status:'Pending',created_at:new Date().toISOString(),pages_to_print:null,total_amount:null,print_options:{fileKind:'zip',pricePending:true}}],refresh:async()=>{},printPdf:async()=>{throw Error('ZIP must not print as PDF');},savePdf:async()=>{}}));
  assert.match(archiveQueue,/>Download<\/button>/);assert.match(archiveQueue,/Price confirmed at counter/);assert.doesNotMatch(archiveQueue,/Start handling ZIP|Print PDF|₹0|0 pages|B&amp;W|A4|Single sided/);
  assert.match(archiveQueue,/>Done<\/button>/);assert.match(archiveQueue,/Cancel this order/);
  assert.equal((archiveQueue.match(/<button\b/g)||[]).length,3,'ZIP has Download plus Done/Cancel cleanup controls');
  const expiredQueue=renderToStaticMarkup(React.createElement(Queue,{orders:[{...orders[0],created_at:new Date(Date.now()-3601000).toISOString()}],refresh:async()=>{},printPdf:async()=>{},savePdf:async()=>{}}));
  assert.match(expiredQueue,/No active print jobs/);assert.doesNotMatch(expiredQueue,/<button\b/);
  const printingQueue=renderToStaticMarkup(React.createElement(Queue,{orders:[{...orders[0],status:'Printing',created_at:new Date(Date.now()-660000).toISOString()}],refresh:async()=>{},printPdf:async()=>{},savePdf:async()=>{}}));
  assert.match(printingQueue,/until files expire/);assert.match(printingQueue,/Print image/);assert.doesNotMatch(printingQueue,/Timer stopped/);
  const expiredPrintingQueue=renderToStaticMarkup(React.createElement(Queue,{orders:[{...orders[0],status:'Printing',created_at:new Date(Date.now()-3601000).toISOString()}],refresh:async()=>{},printPdf:async()=>{},savePdf:async()=>{}}));
  assert.match(expiredPrintingQueue,/No active print jobs/);assert.doesNotMatch(expiredPrintingQueue,/<button\b/);
  const mixedExpiry=renderToStaticMarkup(React.createElement(Queue,{orders:[{...orders[0],status:'Printing',created_at:new Date(Date.now()-660000).toISOString()},{...orders[1],created_at:new Date(Date.now()-3601000).toISOString()}],refresh:async()=>{},printPdf:async()=>{},savePdf:async()=>{}}));
  assert.match(mixedExpiry,/Print image/);assert.doesNotMatch(mixedExpiry,/Print all 2 images/);
  const {default: HistoryStatus} = await server.ssrLoadModule('/src/components/OrderHistoryStatus.jsx');
  for(const status of ['Pending','Printing','Completed','Cancelled']) {
    const history=renderToStaticMarkup(React.createElement(HistoryStatus,{order:{...orders[0],status,created_at:new Date(Date.now()-3601000).toISOString()}}));
    assert.match(history,new RegExp('status-'+(['Pending','Printing'].includes(status)?'unmarked':status.toLowerCase())));
    assert.match(history,new RegExp('>'+(['Pending','Printing'].includes(status)?'Unmarked':status)+'<'));
  }
  const {syncOrdersToLocalStorage} = await server.ssrLoadModule('/src/utils/cleanup.js');
  const values=new Map();globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  syncOrdersToLocalStorage('shop-a',[{...orders[0],status:'Printing',created_at:new Date(Date.now()-3601000).toISOString()}]);
  const stored=JSON.parse(values.get('orders_history_shop-a'))[0];
  assert.equal(stored.status,'Cancelled');assert.equal(stored.print_options.completionUnmarked,true);
  assert.doesNotMatch(JSON.stringify(stored),/file_path|customer_access_hash|file_name/);
  const {default: Choice} = await server.ssrLoadModule('/src/components/WhatsAppChoice.jsx');
  const choice=renderToStaticMarkup(React.createElement(Choice,{shop:{id:'synthetic',name:'Synthetic business',address:'Synthetic Road'},onWebsite:()=>{}}));
  assert.match(choice,/Upload via Website/);assert.match(choice,/Send via WhatsApp/);assert.match(choice,/Office files convert to PDF/);assert.match(choice,/neo-card/);assert.doesNotMatch(choice,/wa\.me|CONNECT [A-Za-z0-9_-]{43}/);
  const {default: Settings} = await server.ssrLoadModule('/src/components/WhatsAppSettings.jsx');
  const settings=renderToStaticMarkup(React.createElement(Settings,{shopId:'synthetic'}));
  assert.match(settings,/Enable WhatsApp/);assert.match(settings,/disabled/);
  const whatsappQueue=renderToStaticMarkup(React.createElement(Queue,{orders:[{...orders[0],file_path:'shop-a/office.pdf',file_name:'office.pdf',print_options:{source:'whatsapp',convertedFrom:'docx',documentPages:3},pages_to_print:3,total_amount:15}],refresh:async()=>{},printPdf:async()=>{},savePdf:async()=>{}}));
  assert.match(whatsappQueue,/Via WhatsApp/);assert.match(whatsappQueue,/DOCX converted to PDF/);assert.match(whatsappQueue,/Print PDF/);
  console.log('PASS upload components, grouped image/PDF/ZIP actions, WhatsApp chooser/settings, source badge, private default state and existing themes. No browser opened.');
}finally{await server.close();}

import { processBrowserPdf } from './browserPdfCore.js';
self.onmessage=async event=>{
  try {
    const outputs=await processBrowserPdf(event.data.toolId,event.data.files,event.data.options,progress=>self.postMessage({progress}));
    self.postMessage({outputs},outputs.map(output=>output.data.buffer));
  } catch(error) { self.postMessage({error:error.message?.slice(0,300)||'This file could not be processed.'}); }
};

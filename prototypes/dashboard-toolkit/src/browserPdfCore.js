import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { selectedPages, splitGroups, numberText } from './pdfEditorModel.js';

export const browserCoreTools = ['merge','split','compress','rotate','crop','watermark','page-numbers','bates','text-pdf','image-pdf'];
const maxBytes = 50 * 1024 * 1024;
const maxOutput = 250 * 1024 * 1024;
const numeric = (value, initial, low, high) => {
  const number = value ?? initial;
  if (typeof number !== 'number' || !Number.isFinite(number) || number < low || number > high) throw new Error(`Choose a number between ${low} and ${high}.`);
  return number;
};
const scope = (options,count) => {
  if (!options.editorPages || options.editorPages === 'all') return Array.from({length:count},(_,index)=>index);
  const page = numeric(options.editorPage,1,1,count);
  if(options.editorPages !== 'current' || !Number.isInteger(page)) throw new Error('Choose a valid page.');
  return [page-1];
};
export async function loadBrowserPdf(bytes, index=1) {
  try {
    const pdf = await PDFDocument.load(bytes,{updateMetadata:false});
    if(pdf.getPageCount()<1 || pdf.getPageCount()>300)throw new Error('PAGE_LIMIT');
    return pdf;
  } catch(error) {
    throw new Error(error.message==='PAGE_LIMIT' ? 'Choose PDFs with 1–300 pages.' : error.name==='EncryptedPDFError' ? `PDF ${index} is password protected. Unlock it before using this tool.` : `PDF ${index} could not be read. Export a new PDF and try again.`);
  }
}
export function displayGeometry(page) {
  const {x,y,width,height}=page.getCropBox();
  const rotation=((page.getRotation().angle%360)+360)%360;
  if(![0,90,180,270].includes(rotation)||width<=0||height<=0)throw new Error('This page has unsupported dimensions.');
  const transform = (dx,dy) => rotation===0 ? [x+dx,y+dy] : rotation===90 ? [x+width-dy,y+dx] : rotation===180 ? [x+width-dx,y+height-dy] : [x+dy,y+height-dx];
  return {width:[90,270].includes(rotation)?height:width,height:[90,270].includes(rotation)?width:height,rotation,transform};
}
function stamp(page,font,label,{x,y,size,angle=0,opacity=1,align='center',center=false}) {
  const geometry=displayGeometry(page),textWidth=font.widthOfTextAtSize(label,size);
  const dx=align==='left'?0:align==='right'?-textWidth:-textWidth/2;
  const dy=center?-(718-207)/2000*size:0;
  const radians=-angle*Math.PI/180;
  const [rawX,rawY]=geometry.transform(x+dx*Math.cos(radians)-dy*Math.sin(radians),y+dx*Math.sin(radians)+dy*Math.cos(radians));
  const gray=center ? .4 : 0;
  page.drawText(label,{x:rawX,y:rawY,size,font,rotate:degrees(geometry.rotation-angle),opacity,color:rgb(gray,gray,gray)});
}
function latin(text) {
  if(typeof text!=='string'||!text.trim()||text.length>160||/[^\x20-\xFF]/.test(text))throw new Error('Enter up to 160 Latin characters for this text.');
  return text;
}

export async function processBrowserPdf(tool,files,options={},progress=()=>{}) {
  if(!browserCoreTools.includes(tool))throw new Error('Coming soon!!');
  if(!Array.isArray(files)||files.length<1||files.length>25||files.reduce((sum,file)=>sum+(file.sourceSize??file.data.byteLength),0)>maxBytes||files.reduce((sum,file)=>sum+file.data.byteLength,0)>maxOutput)throw new Error('Choose up to 25 files, 50 MB total.');
  if(tool==='merge'&&files.length<2)throw new Error('Choose at least two PDFs.');
  if(!['merge','image-pdf'].includes(tool)&&files.length!==1)throw new Error('Choose one file for this tool.');
  const outputs=[];
  const add=(name,bytes)=>{
    if(!bytes.length || outputs.reduce((sum,item)=>sum+item.data.length,0)+bytes.length>maxOutput)throw new Error('The result is too large. Choose fewer pages.');
    outputs.push({name,data:bytes,type:'application/pdf'});
  };
  const save=pdf=>pdf.save({useObjectStreams:true,updateFieldAppearances:false,objectsPerTick:40});
  if(tool==='text-pdf') {
    if(files[0].data.byteLength>1024*1024)throw new Error('Choose a text file smaller than 1 MB.');
    const content=new TextDecoder('utf-8',{fatal:true}).decode(files[0].data).replace(/\r/g,'');
    if(/[^\x09\x0A\x20-\xFF]/.test(content))throw new Error('This browser text tool supports Latin characters. Other scripts need the hosted font engine.');
    const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);
    let page=pdf.addPage([595.276,841.89]),y=797;
    for(const rawLine of content.split('\n')) {
      let line='';
      for(const word of rawLine.replaceAll('\t','    ').split(/(?<=\s)/)) {
        for(const character of word) {
          if(font.widthOfTextAtSize(line+character,12)>505) {
            page.drawText(line,{x:45,y,font,size:12}); y-=17;line='';
            if(y<45){if(pdf.getPageCount()>=300)throw new Error('Text exceeds 300 pages.');page=pdf.addPage([595.276,841.89]);y=797;}
          }
          line+=character;
        }
      }
      page.drawText(line,{x:45,y,font,size:12});y-=17;
      if(y<45){if(pdf.getPageCount()>=300)throw new Error('Text exceeds 300 pages.');page=pdf.addPage([595.276,841.89]);y=797;}
    }
    add('result.pdf',await save(pdf));return outputs;
  }
  if(tool==='image-pdf') {
    const pdf=await PDFDocument.create();
    for(let index=0;index<files.length;index++) {
      const file=files[index],image=file.type==='image/jpeg'?await pdf.embedJpg(file.data):await pdf.embedPng(file.data);
      if(image.width*image.height>40_000_000)throw new Error('Choose images up to 40 megapixels.');
      const width=210*72/25.4,height=297*72/25.4,scale=Math.min(width/image.width,height/image.height);
      const page=pdf.addPage([width,height]);page.drawImage(image,{x:(width-image.width*scale)/2,y:(height-image.height*scale)/2,width:image.width*scale,height:image.height*scale});
      progress({completed:index+1,total:files.length});
    }
    add('result.pdf',await save(pdf));return outputs;
  }
  const readers=[];
  for(let index=0;index<files.length;index++) {readers.push(await loadBrowserPdf(files[index].data,index+1));progress({completed:index+1,total:files.length});}
  if(tool==='merge') {
    if(readers.reduce((sum,pdf)=>sum+pdf.getPageCount(),0)>300)throw new Error('Merge up to 300 pages at a time.');
    const pdf=await PDFDocument.create();
    for(const reader of readers)for(const page of await pdf.copyPages(reader,reader.getPageIndices()))pdf.addPage(page);
    add('result.pdf',await save(pdf));return outputs;
  }
  const pdf=readers[0],count=pdf.getPageCount();
  if(tool==='split') {
    for(const [index,group] of splitGroups(options,count).entries()) {
      const part=await PDFDocument.create();for(const page of await part.copyPages(pdf,group.map(page=>page-1)))part.addPage(page);
      add(`part-${String(index+1).padStart(3,'0')}.pdf`,await save(part));progress({completed:index+1,total:splitGroups(options,count).length});
    }
    return outputs;
  }
  if(tool==='compress') {
    if(options.compression && options.compression!=='lossless')throw new Error('Stronger compression is coming soon.');
    const result=await save(pdf);add('result.pdf',result.length<files[0].data.length?result:files[0].data);return outputs;
  }
  if(tool==='rotate') {
    const angle=numeric(options.angle,90,0,270);if(![0,90,180,270].includes(angle))throw new Error('Choose a right-angle rotation.');
    for(const index of selectedPages(options.pages||'all',count)) {const page=pdf.getPage(index-1);page.setRotation(degrees((page.getRotation().angle+angle)%360));}
  } else if(tool==='crop') {
    const crop=options.crop||{};
    const [left,top,right,bottom]=['left','top','right','bottom'].map(edge=>numeric(crop[edge],0,0,98)/100);
    if(left+right>=.99||top+bottom>=.99)throw new Error('Keep at least 1% of the page in each direction.');
    for(const index of scope(options,count)) {
      const page=pdf.getPage(index),geometry=displayGeometry(page);
      const corners=[geometry.transform(left*geometry.width,bottom*geometry.height),geometry.transform((1-right)*geometry.width,(1-top)*geometry.height)];
      page.setCropBox(Math.min(corners[0][0],corners[1][0]),Math.min(corners[0][1],corners[1][1]),Math.abs(corners[1][0]-corners[0][0]),Math.abs(corners[1][1]-corners[0][1]));
    }
  } else if(['watermark','page-numbers','bates'].includes(tool)) {
    const font=await pdf.embedFont(StandardFonts.Helvetica);
    const selection=tool==='bates'?pdf.getPageIndices():scope(options,count);
    for(const index of selection) {
      const page=pdf.getPage(index),{width,height}=displayGeometry(page);
      if(tool==='watermark')stamp(page,font,latin(options.watermark),{x:width*numeric(options.x,50,0,100)/100,y:height*(1-numeric(options.y,50,0,100)/100),size:numeric(options.fontSize,48,8,120),angle:numeric(options.angle,-45,-180,180),opacity:numeric(options.opacity,.3,.01,1),center:true});
      else if(tool==='bates') {
        const prefix=options.prefix||'',start=numeric(options.start,1,1,99999999);
        if(!/^[a-zA-Z0-9 _-]{0,40}$/.test(prefix)||!Number.isInteger(start))throw new Error('Choose a valid Bates prefix and whole starting number.');
        stamp(page,font,prefix+String(start+index).padStart(6,'0'),{x:width/2,y:18,size:12});
      } else {
        const position=options.position||'bc',format=options.numberFormat||'page-total';
        if(!['tl','tc','tr','bl','bc','br'].includes(position)||!['number','fraction','page-total'].includes(format))throw new Error('Choose a valid number format and position.');
        const size=numeric(options.fontSize,12,8,48),margin=numeric(options.margin,18,0,100);
        stamp(page,font,numberText(format,index+1,count),{x:position.endsWith('l')?margin:position.endsWith('r')?width-margin:width/2,y:position.startsWith('t')?height-margin-size*.72:margin+size*.2,size,align:position.endsWith('l')?'left':position.endsWith('r')?'right':'center'});
      }
    }
  }
  add('result.pdf',await save(pdf));return outputs;
}

import { createRequire } from 'node:module';
import { readFile,readdir,mkdir,copyFile,writeFile } from 'node:fs/promises';
import path from 'node:path';
const destination=path.resolve('public/licenses');await mkdir(destination,{recursive:true});
const visited=new Set(),inventory=[];
async function collect(name,from) {
  const require=createRequire(path.join(from,'package.json'));
  let packagePath;
  try {packagePath=require.resolve(name+'/package.json');}
  catch {let current=path.dirname(require.resolve(name));while(true){try{const pkg=JSON.parse(await readFile(path.join(current,'package.json'),'utf8'));if(pkg.name===name){packagePath=path.join(current,'package.json');break;}}catch{}const parent=path.dirname(current);if(parent===current)throw new Error('Cannot locate '+name);current=parent;}}
  if(visited.has(packagePath))return;visited.add(packagePath);
  const directory=path.dirname(packagePath),pkg=JSON.parse(await readFile(packagePath,'utf8'));
  const files=(await readdir(directory)).filter(file=>/^(license|copying|notice)(\.|$)/i.test(file));
  const folder=path.join(destination,name.replaceAll('/','__')+'-'+pkg.version);await mkdir(folder,{recursive:true});
  for(const file of files)await copyFile(path.join(directory,file),path.join(folder,file));
  inventory.push({name,version:pkg.version,license:pkg.license||null,notices:files});
  for(const dependency of Object.keys(pkg.dependencies||{}))await collect(dependency,directory);
}
for(const name of ['pdf-lib','pdfjs-dist','react','react-dom','@phosphor-icons/react','lucide-react'])await collect(name,process.cwd());
await writeFile(path.join(destination,'inventory.json'),JSON.stringify(inventory,null,2)+'\n');
await writeFile(path.join(destination,'README.txt'),'PrintWithQR browser document tools\n\nThis release uses PDF.js and pdf-lib for on-device processing. Native Python/Go/Artifex engines are not included. Package copyright and licence notices are retained in these directories. PDF.js native-font, CMap and WASM notices are also under ../pdfjs/. Outfit and Inter font notices are under ../fonts/.\n');
console.log(JSON.stringify(inventory.map(({name,version,license})=>({name,version,license}))));

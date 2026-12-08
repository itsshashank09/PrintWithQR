import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, degrees } from 'pdf-lib';
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const options = JSON.parse(Buffer.concat(chunks).toString('utf8'));
if (![0,90,180,270].includes(options.angle) || !Array.isArray(options.pages)) throw new Error('Invalid rotation');
const document = await PDFDocument.load(await readFile(process.argv[2]));
for (const index of options.pages) {
  if (!Number.isInteger(index) || index < 0 || index >= document.getPageCount()) throw new Error('Invalid page');
  const page = document.getPage(index);
  page.setRotation(degrees((page.getRotation().angle + options.angle) % 360));
}
await writeFile(process.argv[3], await document.save());

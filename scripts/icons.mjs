import { Resvg } from '@resvg/resvg-js';
import {readFile,writeFile} from 'node:fs/promises';
const svg=await readFile('public/icons/mark.svg','utf8');
const entries=[];
for(const size of [16,32,180,192,512]){
 const png=new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng();
 await writeFile('public/icons/icon-'+size+'.png',png);
 if(size<=32)entries.push({size,png});
}
const header=Buffer.alloc(6+16*entries.length);header.writeUInt16LE(1,2);header.writeUInt16LE(entries.length,4);
let offset=header.length;
entries.forEach(({size,png},i)=>{const d=6+i*16;header[d]=size;header[d+1]=size;header.writeUInt16LE(1,d+4);header.writeUInt16LE(32,d+6);header.writeUInt32LE(png.length,d+8);header.writeUInt32LE(offset,d+12);offset+=png.length});
await writeFile('public/icons/favicon.ico',Buffer.concat([header,...entries.map(x=>x.png)]));

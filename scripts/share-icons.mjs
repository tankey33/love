// Produce raster fallbacks in the build output without modifying tracked artwork.
import {Resvg} from '@resvg/resvg-js';
import {readFile,writeFile,copyFile} from 'node:fs/promises';
const mark=(await readFile('public/icons/mark.svg','utf8')).replace(/^<svg[^>]*>/,'').replace('</svg>','');
async function icon(name,w,h=w,size=w*.82,wide=false){
 const bg=wide?'<rect width="1200" height="630" fill="#234B3E"/><circle cx="0" cy="630" r="310" fill="#327464"/><circle cx="1200" cy="0" r="260" fill="#E9A45C"/>':'<rect width="100%" height="100%" fill="#F2F7F3"/>';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+bg+'<g transform="translate('+(w-size)/2+' '+(h-size)/2+') scale('+size/100+')">'+mark+'</g></svg>';
 const png=new Resvg(svg).render().asPng();
 if(png.readUInt32BE(16)!==w||png.readUInt32BE(20)!==h)throw Error(name);
 await writeFile('dist/'+name+'.png',png);
}
await icon('icons/icon-48',48,48,46);
for(const n of [152,167])await icon('icons/touch-'+n,n);
await icon('apple-touch-icon',180);
await copyFile('dist/icons/favicon.ico','dist/favicon.ico');
await icon('icons/share-400-v1',400);
await icon('icons/share-wide-v1',1200,630,464,true);
for(const n of [192,512])await icon('icons/maskable-'+n,n,n,n*.75);

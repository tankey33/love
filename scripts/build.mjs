import fs from 'node:fs';
import vm from 'node:vm';

const context={window:{}};vm.createContext(context);
vm.runInContext(fs.readFileSync('public/data.js','utf8'),context);
const SYMBOLS=context.window.StockLabData.companies.map(c=>c.exchange.toLowerCase()+c.code);
const SEED=JSON.parse(fs.readFileSync('public/universe.json','utf8'));
for(const c of context.window.StockLabData.companies.filter(c=>c.type==='etf'))SEED.push([c.code,c.name,c.exchange,'','snapshot','etf']);

fs.rmSync('dist',{recursive:true,force:true});
fs.cpSync('public','dist',{recursive:true});
fs.writeFileSync('dist/_worker.js','const SEED='+JSON.stringify(SEED)+';\nconst SYMBOLS='+JSON.stringify(SYMBOLS)+';\n'+fs.readFileSync('worker/index.js','utf8'));
fs.writeFileSync('dist/_routes.json',JSON.stringify({version:1,include:['/api/*'],exclude:[]},null,2));
console.log('Cloudflare Pages build:',SEED.length,'securities; dist/');

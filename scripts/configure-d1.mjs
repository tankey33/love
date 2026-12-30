import {readFile,writeFile} from 'node:fs/promises';
const id=process.env.OA_D1_DATABASE_ID;
if(!id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||id==='00000000-0000-0000-0000-000000000000')throw Error('Configure OA_D1_DATABASE_ID first.');
const file='wrangler.toml',text=await readFile(file,'utf8');
await writeFile(file,text.replace(/^database_id\s*=\s*"[^"]+"$/m,'database_id = "'+id+'"'));

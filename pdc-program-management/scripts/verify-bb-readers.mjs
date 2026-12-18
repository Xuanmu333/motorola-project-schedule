// Read-only end-to-end check of the application's old and normalized readers before cutover.
import './lib/pdc-maintenance-env.mjs';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import env from '@next/env';
import {BB_BOOK,BB_TABLES} from '../src/lib/bb-database.ts';
env.loadEnvConfig(process.cwd(),false,{info(){},error(){}});
registerHooks({resolve(s,c,next){
  if(s.startsWith('@/'))return next(pathToFileURL(resolve('src',s.slice(2)+'.ts')).href,c);
  if(s.startsWith('.')&&!s.endsWith('.ts')&&c.parentURL?.includes('/src/lib/'))return next(s+'.ts',c);
  return next(s,c);
}});
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function main(){
  const {functionSpreadsheetId,readFunctionTable}=await import('../src/lib/function-data-sheets.ts');
  if(functionSpreadsheetId('bb')!==BB_BOOK)throw new Error('Unexpected BB spreadsheet.');
  for(const id of Object.keys(BB_TABLES)){
    process.env.BB_STORAGE_MODE='legacy';
    const old=await readFunctionTable('bb',id,true);
    process.env.BB_STORAGE_MODE='normalized-v1';
    const current=await readFunctionTable('bb',id,true);
    if(hash(current.headers)!==hash(old.headers)||hash(current.rows)!==hash(old.rows))throw new Error('Application view mismatch: '+id);
    console.log(id+': '+current.rows.length+' records matched');
  }
}
main().catch(e=>{console.error('BB verification stopped:',e.response?.status??e.message);process.exitCode=1;});

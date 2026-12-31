import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {buildSlipOnFlanges} from '../src/db/sourceExpansionSlipOnFlanges.js';
const path='data/normalized/flanges-so-expanded.json',read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const existing=new Set(readdirSync(new URL('../data/normalized/',import.meta.url)).filter(n=>n.startsWith('flanges')&&n.endsWith('.json')&&'data/normalized/'+n!==path).flatMap(n=>JSON.parse(read('data/normalized/'+n)).rows.map(r=>r.id)));
const pack=buildSlipOnFlanges(read,existing),text=JSON.stringify(pack,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(new URL('../'+path,import.meta.url),text);else if(read(path)!==text)throw Error('Regenerate '+path);
console.log(JSON.stringify(pack.coverage));console.log(pack.rows.length+' new RF SO rows');

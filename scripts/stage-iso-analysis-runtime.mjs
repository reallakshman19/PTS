import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,readFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
const [source,target]=process.argv.slice(2).map(p=>resolve(p));
if(!source||!target)throw Error('Usage: stage-iso-analysis-runtime.mjs <pinned SA checkout> <new runtime directory>');
const commit='ca142491f2c6f61906fd4fa1cd7c41ba9524d512',expected='b15321fa7f188c34a066c25aabc69afbcf1ef0021ea6968411b8de0bc89a1995';
if(execFileSync('git',['-C',source,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==commit)throw Error('Simplified Analysis release identity mismatch.');
const {isoDrawRuntimeFiles,verifyIsoDrawPackagedRuntime}=await import(pathToFileURL(join(source,'scripts/iso-draw-runtime.mjs')).href);
const files=isoDrawRuntimeFiles();if(files.size!==663)throw Error('Incorrect full analysis runtime count.');
const sha=x=>createHash('sha256').update(x).digest('hex');
for(const [rel,src] of files){const dest=join(target,rel);mkdirSync(dirname(dest),{recursive:true});cpSync(src,dest);}
verifyIsoDrawPackagedRuntime(target);
const digest=sha(JSON.stringify([...files.keys()].sort().map(rel=>[rel,sha(readFileSync(join(target,rel)))])));
if(digest!==expected)throw Error('Simplified Analysis deployed runtime digest differs.');
console.log(JSON.stringify({commit,files:files.size,digest}));

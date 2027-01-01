import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,readFileSync,writeFileSync,mkdtempSync,rmSync,readdirSync,existsSync} from 'node:fs';
import {resolve,join,dirname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const [source,target]=process.argv.slice(2).map(p=>resolve(p));
if(!source||!target)throw Error('Usage: stage-iso-analysis-runtime.mjs <pinned SA checkout> <new runtime directory>');
const commit='ca142491f2c6f61906fd4fa1cd7c41ba9524d512',expected='b15321fa7f188c34a066c25aabc69afbcf1ef0021ea6968411b8de0bc89a1995';
if(execFileSync('git',['-C',source,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==commit)throw Error('Simplified Analysis release identity mismatch.');
// Git archive still applies working-tree EOL/smudge filters (notably Windows
// core.autocrlf=true). Read pinned blobs directly, never archive or checkout bytes.
// Keep temporary runtime data on the same drive as the requested output.
function materializeRawObjects(raw){
 const git=(args,options={})=>execFileSync('git',['-C',source,...args],{maxBuffer:128*1024*1024,...options});
 const listing=git(['ls-tree','-r','-z',commit,'--','scripts/iso-draw-runtime.mjs','vendor/iso-draw','vendor/iso-draw-adaptations'],{encoding:'utf8'});
 const entries=listing.split('\0').filter(Boolean).map(record=>{
  const match=/^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/.exec(record);
  if(!match)throw Error('Unexpected non-regular source object: '+record);
  const [,mode,oid,rel]=match,dest=resolve(raw,rel);
  if(!dest.startsWith(resolve(raw)+sep))throw Error('Unsafe source object path: '+rel);
  return {oid,dest};
 });
 const records=git(['cat-file','--batch'],{input:entries.map(e=>e.oid).join('\n')+'\n'});
 let at=0;
 for(const {oid,dest} of entries){
  const end=records.indexOf(10,at),header=records.subarray(at,end).toString('ascii');
  const match=/^([0-9a-f]{40}) blob ([0-9]+)$/.exec(header);
  if(end<0||!match||match[1]!==oid)throw Error('Unexpected Git blob response: '+header);
  const size=Number(match[2]),start=end+1,stop=start+size,bytes=records.subarray(start,stop);
  if(!Number.isSafeInteger(size)||records[stop]!==10||bytes.length!==size||
     createHash('sha1').update(`blob ${size}\0`).update(bytes).digest('hex')!==oid)throw Error('Corrupt Git blob: '+oid);
  mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes,{flag:'wx'});
  at=stop+1;
 }
 if(at!==records.length)throw Error('Unexpected trailing Git object bytes.');
 return entries.length;
}
if(existsSync(target)&&readdirSync(target).length)throw Error('Runtime output directory must be empty.');
mkdirSync(dirname(target),{recursive:true});
const stage=mkdtempSync(join(dirname(target),'iso-release-'));
try {
 const raw=join(stage,'raw');mkdirSync(raw);
 const objects=materializeRawObjects(raw);
 const {isoDrawRuntimeFiles,verifyIsoDrawPackagedRuntime}=await import(pathToFileURL(join(raw,'scripts/iso-draw-runtime.mjs')).href);
 const files=isoDrawRuntimeFiles();if(files.size!==663)throw Error('Incorrect full analysis runtime count.');
 const sha=x=>createHash('sha256').update(x).digest('hex');
 for(const [rel,src] of files){const dest=join(target,rel);mkdirSync(dirname(dest),{recursive:true});cpSync(src,dest);}
 verifyIsoDrawPackagedRuntime(target);
 const digest=sha(JSON.stringify([...files.keys()].sort().map(rel=>[rel,sha(readFileSync(join(target,rel)))])));
 if(digest!==expected)throw Error('Simplified Analysis deployed runtime digest differs.');
 console.log(JSON.stringify({commit,files:files.size,digest,source:'git cat-file --batch',objects}));
}finally{rmSync(stage,{recursive:true,force:true});}

// Source-serving verification only; does not open a browser or execute a page.
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const base=process.env.SOLAR_ENERGY_URL||'http://127.0.0.1:8148/';
const output=path.resolve(root,process.argv.find(arg=>arg.startsWith('--output='))?.slice(9)||'verification/wired-energy-v5');
const files=['index.html','design-workspace.css','design-studio.css','energy-experience.css','house-exterior.js'];
files.push(...(await readdir(root)).filter(name=>/^(?:design-|energy-|sales-kit-)[\w-]+\.js$/.test(name)));
async function walk(dir){
  for(const entry of await readdir(path.join(root,dir),{withFileTypes:true})){
    const name=dir+'/'+entry.name;
    if(entry.isDirectory())await walk(name);
    else if(/\.(?:glb|png|json|md|txt|js)$/i.test(name))files.push(name);
  }
}
for(const dir of ['assets/nang-ke-chuyen','assets/interior','vendor/three'])await walk(dir);
const results=[];
for(const name of [...new Set(files)].sort()){
  const bytes=await readFile(path.join(root,name)),sha256=createHash('sha256').update(bytes).digest('hex');
  const response=await fetch(new URL(name,base),{signal:AbortSignal.timeout(15000)});
  const remote=Buffer.from(await response.arrayBuffer());
  const remoteHash=createHash('sha256').update(remote).digest('hex');
  const type=response.headers.get('content-type');
  const expectedType=name.endsWith('.js')?/javascript/:name.endsWith('.css')?/text\/css/:name.endsWith('.glb')?/(?:model\/gltf-binary|application\/octet-stream)/:null;
  results.push({file:name,bytes:bytes.length,sha256,httpStatus:response.status,contentType:type,
    passed:response.ok&&remoteHash===sha256&&(!expectedType||expectedType.test(type||''))});
}
await mkdir(output,{recursive:true});
const summary={createdAt:new Date().toISOString(),base,scope:'HTTP response, MIME for code/styles/GLB and SHA-256 versus working source; no browser or rendering',
  passed:results.every(result=>result.passed),checked:results.length,results};
await writeFile(path.join(output,'http-source.json'),JSON.stringify(summary,null,2)+'\n');
console.log(`${results.filter(result=>result.passed).length}/${results.length} preview files match current source over HTTP`);
if(!summary.passed){console.error(JSON.stringify(results.filter(result=>!result.passed),null,2));process.exitCode=1;}

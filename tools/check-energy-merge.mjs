// Local checks for the merged designer/presentation. Browser/CDP suites are
// deliberately excluded. --dom also requires external happy-dom@21.0.4.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=path.resolve(root,process.argv.find(arg=>arg.startsWith('--output='))?.slice(9)||'verification/wired-energy-v5');
await mkdir(output,{recursive:true});
const scripts=['test-design-model','test-design-delivery','test-design-transfer','test-design-projects',
  'test-design-workspace-pure','test-equipment-library','test-sigen-components','test-ld160'];
const checks=scripts.map(id=>({id,args:[`tools/${id}.mjs`]}));
checks.push({id:'test-design-drawings-pure',args:['tools/test-design-drawings.mjs','--pure']},
  {id:'test-energy-model-equipment',args:['--test','--test-reporter=tap','tools/test-energy-model.mjs','tools/test-energy-equipment.mjs','tools/test-energy-house-visuals.mjs']},
  {id:'check-inline-js',args:['tools/check-inline-js.mjs']});
if(process.argv.includes('--dom'))checks.push({id:'test-energy-merged-dom',args:['tools/test-energy-merged.mjs']});
const results=[];
for(const check of checks){
  const result=spawnSync(process.execPath,check.args,{cwd:root,encoding:'utf8',maxBuffer:12*1024*1024,timeout:90000,windowsHide:true});
  const log=result.stdout+(result.stderr||'')+(result.error?String(result.error):'');
  await writeFile(path.join(output,check.id+'.txt'),log);
  const total=log.match(/# tests (\d+)/)?.[1]||[...log.matchAll(/(\d+)\/(\d+) [^\r\n]*checks passed/g)].at(-1)?.[2];
  const record={id:check.id,command:['node',...check.args].join(' '),exitCode:result.status,passed:result.status===0,
    checks:total?Number(total):null,log:check.id+'.txt'};
  results.push(record);console.log(`${record.passed?'PASS':'FAIL'} ${check.id}${total?' ('+total+')':''}`);
  if(!record.passed)console.error(log.slice(-6000));
}
const summary={createdAt:new Date().toISOString(),node:process.version,scope:'Local logic, geometry, source and synthetic DOM; no browser, CSS layout, GPU or pixel acceptance',
  passed:results.every(result=>result.passed),totalChecks:results.reduce((n,result)=>n+(result.checks||0),0),results};
await writeFile(path.join(output,'checks.json'),JSON.stringify(summary,null,2)+'\n');
console.log(`${results.filter(result=>result.passed).length}/${results.length} commands passed; ${summary.totalChecks} counted checks`);
if(!summary.passed)process.exitCode=1;

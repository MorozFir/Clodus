import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.cwd();
const fromRoot=(file)=>import(pathToFileURL(join(root,file)).href);
const {withTestRunLock}=await fromRoot('integrations/specsmd/dist/run/scheduler/test-lock.js');
const {loadExecutionLimits}=await fromRoot('integrations/specsmd/dist/run/scheduler/limits.js');
const {exec}=await fromRoot('integrations/specsmd/dist/shared/exec.js');
const {gateChildEnv}=await fromRoot('integrations/specsmd/dist/gate/tests/run-step.js');
const {resolveCommandTimeout}=await fromRoot('integrations/specsmd/dist/gate/tests/command-timeout.js');
const {limits}=await loadExecutionLimits(root);
const common=resolve(root,execFileSync('git',['rev-parse','--git-common-dir'],{encoding:'utf8'}).trim());
const dir=join(root,'memory-bank/bolts/commit-scans-secrets-6d7e2dab/infrastructure-evidence');
const out=join(dir,'selected-baseline.json');
const regex='^(?:(?:staged secret commit|staged secret source hook|secret path exclusions|optional staged scanner|shared secret catalog|mixed report adapter)(?: | > ).*|TestSharedCatalog_.*)$';
const command=[process.execPath,'integrations/specsmd/src/hook/scans/mixed-test-harness.js','selected','--out',out,'--regex',regex];
const started=new Date().toISOString();
const timeoutMs=await resolveCommandTimeout({root,boltFile:join(root,'memory-bank/bolts/commit-scans-secrets-6d7e2dab/bolt.md'),env:process.env});
try {
 const run=await withTestRunLock(common,{maxParallelRuns:limits.tests.max_parallel_runs},()=>exec(command,{cwd:root,timeoutMs,env:gateChildEnv()}));
 writeFileSync(join(dir,'selected-baseline.stdout.txt'),run.value.stdout);
 writeFileSync(join(dir,'selected-baseline.stderr.txt'),run.value.stderr);
 const metadata={started,completed:new Date().toISOString(),command,timeoutMs,status:run.value.status,signal:run.value.signal,durationMs:run.value.durationMs,waited:run.waited,waitMs:run.waitMs};
 writeFileSync(join(dir,'selected-baseline-run.json'),JSON.stringify(metadata,null,2)+'\n');
 console.log(JSON.stringify(metadata));
} catch(error) {
 const metadata={started,completed:new Date().toISOString(),command,timeoutMs,error:{name:error.name,message:error.message,code:error.code}};
 writeFileSync(join(dir,'selected-baseline-error.json'),JSON.stringify(metadata,null,2)+'\n');
 if(typeof error.stdout==='string')writeFileSync(join(dir,'selected-baseline.stdout.txt'),error.stdout);
 if(typeof error.stderr==='string')writeFileSync(join(dir,'selected-baseline.stderr.txt'),error.stderr);
 console.log(JSON.stringify(metadata));process.exitCode=1;
}

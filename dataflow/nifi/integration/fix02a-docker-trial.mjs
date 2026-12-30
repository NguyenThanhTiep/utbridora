import {randomUUID} from 'node:crypto';
import {fs,path,root,assert,hash,load,save} from './common.mjs';
import {TrialContext} from './fix02a-trial-context.mjs';
import {runMysql} from './fix02a-mysql.mjs';
import {runNifi} from './fix02a-nifi.mjs';
export function argumentsFor(args){assert(args.length===1||args.length===3&&args[1]==='--run-single');const role=args[2];assert(args.length===1||['mysql-baseline','mysql-candidate','nifi'].includes(role),'Unsupported role/full-stack flag');assert(!process.env.UTB_DATAFLOW_PHASE_AUTHORIZATION);return {dir:args[0],role,dry:args.length===1};}
export async function main(args){const a=argumentsFor(args);const c=new TrialContext(a.dir,a.dry?'nifi':a.role);if(a.dry)return {status:'DRY_RUN_NO_SERVICE_STARTED',roles:c.session.allowedRoles??['mysql-baseline','mysql-candidate','nifi'],maxNewInstances:c.session.maxNewInstances??null,cycles:2,purpose:c.session.purpose??'INDEPENDENT_TRIAL',fullStack:false,willNotReuseSealedResources:true};
 try{await c.init();if(a.role==='nifi')await runNifi(c);else await runMysql(c);}
 catch(e){c.state.status=/BLOCKED|headroom|INSUFFICIENT/.test(e.message)?'BLOCKED':'PARTIAL_OR_FAIL';c.state.error=c.scrub(e.stack).slice(0,3000);console.error(c.scrub(e.message));}
 finally{await c.finish();}return c.state;
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.join(root,'dataflow/nifi/integration/fix02a-docker-trial.mjs')){try{const result=await main(process.argv.slice(2));if(result.status==='DRY_RUN_NO_SERVICE_STARTED')console.log(JSON.stringify(result));if(!result.status.startsWith('PASS')&&result.status!=='DRY_RUN_NO_SERVICE_STARTED')process.exitCode=1;}catch(e){console.error('FIX02A_TRIAL_FAIL_CLOSED '+e.message);process.exitCode=1;}}

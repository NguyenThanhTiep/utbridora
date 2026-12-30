import {dryRun,metadataPreflight} from './tier05-preflight.mjs';
import {pathToFileURL} from 'node:url';
// FIX01 uses only the three read-only modes. Execute requires separately approved FIX02.
export async function main(args){
 if(args[0]==='--execute-fix02'){
  if(!([3,4].includes(args.length)&&args[1]==='--session'&&(!args[3]||args[3]==='--resume')))throw Error('Explicit FIX02 session arguments required');
  if(process.env.UTB_DATAFLOW_PHASE_AUTHORIZATION!=='G3B.2B-FIX02')throw Error('FIX02 authorization not present; FIX01 cannot execute stack');
  const {executeFix02}=await import('./tier05-driver.mjs');return executeFix02({directory:args[2],resume:args[3]==='--resume',phaseAuthorization:process.env.UTB_DATAFLOW_PHASE_AUTHORIZATION});
 }
 if(args.length!==1||!['--dry-run','--check-config','--metadata-preflight'].includes(args[0]))throw Error('FIX01 permits dry-run/config/metadata only');
 return args[0]==='--metadata-preflight'?await metadataPreflight():dryRun();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log(JSON.stringify(await main(process.argv.slice(2)),null,2));}catch(error){console.error('TIER05_FAIL_CLOSED: '+error.message);process.exitCode=1;}}

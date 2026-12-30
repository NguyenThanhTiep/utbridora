const {api}=await import('./flow-api.mjs?v='+Date.now());
import assert from 'node:assert/strict';
export async function run(ctx,action){const a=api(ctx);for(const patch of action.patches){const id=a.state.processors[patch.key];assert(id);await a.configure(id,patch.properties,patch.extra??{});}return{patched:action.patches.map(p=>p.key)};}

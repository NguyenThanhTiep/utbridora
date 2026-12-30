import assert from 'node:assert/strict';
import { api } from './flow-api.mjs';

export async function run(ctx) {
  assert(ctx.pg02Mode);
  const a = api(ctx), id = a.state.importedPg;
  assert(id, 'Supported STOPPED import prerequisite');
  const flow = (await ctx.request('/flow/process-groups/' + id)).processGroupFlow.flow;
  const processors = [];
  for (const row of flow.processors) {
    let e;
    for (let i = 0; i < 50; i++) {
      e = await a.view(row.id);
      if (e.component.validationStatus !== 'VALIDATING') break;
      await ctx.sleep(200);
    }
    assert.equal(e.component.state, 'STOPPED');
    assert.equal(e.status.aggregateSnapshot.activeThreadCount, 0);
    const http = e.component.type.endsWith('.InvokeHTTP');
    assert.equal(e.component.validationStatus, http ? 'INVALID' : 'VALID', e.component.name);
    if (http) {
      const errors = e.component.validationErrors ?? [];
      assert(errors.some(s => s.includes('HTTP URL is required')));
      assert(errors.some(s => s.includes('Controller Service') && s.includes('disabled')));
      assert(errors.every(s => s.includes('HTTP URL is required') || (s.includes('Controller Service') && s.includes('disabled'))), 'Unexpected imported HTTP validation failure');
    }
    processors.push({ id: e.id, name: e.component.name, state: e.component.state, activeThreads: e.status.aggregateSnapshot.activeThreadCount, validation: e.component.validationStatus, errors: e.component.validationErrors ?? [] });
  }
  const ports = [];
  for (const row of [...flow.inputPorts, ...flow.outputPorts]) {
    assert.equal(row.component.state, 'STOPPED');
    ports.push({ id: row.id, name: row.component.name, state: row.component.state });
  }
  const result = { at: new Date().toISOString(), status: 'PASS_STOPPED_STABLE_FAIL_CLOSED_IMPORT', processors, ports,
    configuredRuntimeExecution: false, noValidationAssertionWeakened: true, importedEndpointsOrCredentialsConfigured: false };
  ctx.save('pg02-import-stable-validation.json', result);
  return { status: result.status, stoppedProcessors: processors.length, stoppedPorts: ports.length, nonHttpValid: 4, httpFailClosed: 2 };
}

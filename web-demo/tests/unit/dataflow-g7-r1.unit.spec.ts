import { test, expect } from '@playwright/test';
import { handoff, DataflowError } from '../../src/modules/dataflow/dataflowApi';
import type { HandoffRequest } from '../../src/modules/dataflow/contracts';

const body: HandoffRequest = { caseId: 'case-canary', weekStart: '2026-12-28', commandId: 'command-canary', snapshotId: 'snapshot-canary',
  snapshotVersion: 1, action: 'CREATE', targetReportId: null, expectedReportVersion: null };

test('FINAL-R1 contract simulation: 202 stays pending and committed=null never means rollback or automatic retry', async () => {
  const original = globalThis.fetch; let mutations = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith('/auth/csrf')) return Response.json({ headerName: 'X-CSRF-TOKEN', token: 'CANARY_NOT_A_CREDENTIAL' });
    mutations++; expect(new Headers(init?.headers).get('Idempotency-Key')).toBe(body.commandId);
    return Response.json({ status: 'SYNC_PENDING', committed: null, commitOutcome: 'UNVERIFIED', commandId: body.commandId,
      reasonCode: 'WRITER_OUTCOME_UNVERIFIED', reportId: null }, { status: 202 });
  };
  try {
    const result = await handoff(body, new AbortController().signal);
    expect(result.status).toBe(202); expect(result.data.status).toBe('SYNC_PENDING');
    expect(result.data.committed).toBeNull(); expect(mutations).toBe(1);
  } finally { globalThis.fetch = original; }
});

test('FINAL-R1 contract simulation: 429 retains retry delay and sends no second mutation', async () => {
  const original = globalThis.fetch; let mutations = 0;
  globalThis.fetch = async input => {
    if (String(input).endsWith('/auth/csrf')) return Response.json({ headerName: 'X-CSRF-TOKEN', token: 'CANARY_NOT_A_CREDENTIAL' });
    mutations++;
    return Response.json({ error: { code: 'DF_INPUT_LIMIT', reason: 'INGESTION_BUSY', correlationId: 'correlation-canary' } },
      { status: 429, headers: { 'Retry-After': '3' } });
  };
  try {
    let caught: unknown;
    try { await handoff(body, new AbortController().signal); } catch (error) { caught = error; }
    expect(caught).toBeInstanceOf(DataflowError); expect((caught as DataflowError).status).toBe(429);
    expect((caught as DataflowError).retryAfterSeconds).toBe(3); expect(mutations).toBe(1);
  } finally { globalThis.fetch = original; }
});

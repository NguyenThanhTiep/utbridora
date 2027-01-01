import { test, expect } from '@playwright/test';
import { dataflowError } from '../../src/modules/dataflow/dataflowApi';
import { currentMonday, isMonday, projectionEqual, reasonError, retryBinding, updateAllowed } from '../../src/modules/dataflow/model';
import type { Command, Projection, Refresh } from '../../src/modules/dataflow/contracts';

const projection: Projection = { completedWork: 'Đã hoàn thành 😀', difficulties: '', nextPlan: 'Kiểm tra', evidenceFileIds: ['file-a', 'file-b'] };
const command: Command = { commandId: 'command-a', commandVersion: 1, dispatchAttempt: 1, commandState: 'REQUESTED', snapshotId: 'snapshot-a',
  snapshotVersion: 1, action: 'CREATE', targetReportId: null, expectedReportVersion: null, reservedAt: new Date().toISOString(),
  deadline: new Date(Date.now() + 60000).toISOString(), delivery: null };
const feedback = (): Refresh => ({ refreshId: 'refresh-a', comparison: 'SAME_CONTENT', current: { reportId: 'report-a', revisionNo: 1,
  entityVersion: 2, state: 'DRAFT', projection, review: null }, history: [], lastSuccessfulSyncAt: null, historyComplete: true,
  nextBeforeRevisionNo: null, syncState: 'SYNCED', commitOutcome: 'COMMITTED', revisionStatus: 'CURRENT', recovery: {
    commandId: command.commandId, commandState: 'REQUESTED', observedAt: new Date().toISOString(), retryEligible: true, reasonCode: 'VERIFIED_ABSENT' } });

test('G7 reason validation uses NFC code points and never truncates text', () => {
  expect(reasonError('  ')).not.toBe('');
  expect(reasonError('😀'.repeat(500))).toBe('');
  expect(reasonError('😀'.repeat(501))).not.toBe('');
  expect(reasonError('a\u0301'.repeat(500))).toBe('');
});
test('G7 projection comparisons preserve native file order and all three text fields', () => {
  expect(projectionEqual(projection, structuredClone(projection))).toBe(true);
  expect(projectionEqual(projection, { ...projection, evidenceFileIds: ['file-b', 'file-a'] })).toBe(false);
  for (const key of ['completedWork', 'difficulties', 'nextPlan'] as const)
    expect(projectionEqual(projection, { ...projection, [key]: projection[key] + ' ' })).toBe(false);
  expect(projectionEqual(null, projection)).toBe(false);
});
test('G7 UPDATE requires verified current DRAFT and exact delivered projection', () => {
  expect(updateAllowed(feedback(), projection)).toBe(true);
  for (const state of ['SUBMITTED', 'REVIEWED'] as const) {
    const observed = feedback(); observed.current!.state = state;
    expect(updateAllowed(observed, projection)).toBe(false);
  }
  for (const patch of [{ comparison: 'MODIFIED_IN_UTBRIDORA' }, { syncState: 'SYNC_PENDING' }, { commitOutcome: 'UNVERIFIED' }] as const)
    expect(updateAllowed({ ...feedback(), ...patch }, projection)).toBe(false);
  expect(updateAllowed(feedback(), { ...projection, evidenceFileIds: [] })).toBe(false);
});
test('G7 retry never follows timeout or missing proof; it keeps the exact server command', () => {
  expect(retryBinding(command, feedback())).toBe(false); // COMMITTED never retries.
  const observed = { ...feedback(), commitOutcome: 'NOT_COMMITTED' as const };
  expect(retryBinding(command, observed)).toBe(true);
  expect(retryBinding(command, null)).toBe(false);
  expect(retryBinding({ ...command, commandId: 'other-command' }, observed)).toBe(false);
  expect(retryBinding({ ...command, dispatchAttempt: 3 }, observed)).toBe(false);
  expect(retryBinding({ ...command, deadline: new Date(0).toISOString() }, observed)).toBe(false);
  expect(retryBinding(command, { ...observed, recovery: { ...observed.recovery!, retryEligible: false } })).toBe(false);
});
test('G7 week comes from the Vietnamese calendar across UTC/Sunday boundaries', () => {
  expect(currentMonday(new Date('2026-12-27T17:01:00Z'))).toBe('2026-12-28');
  expect(currentMonday(new Date('2026-12-27T16:59:00Z'))).toBe('2026-12-21');
  expect(isMonday('2026-12-28')).toBe(true);
  expect(isMonday('2026-12-29')).toBe(false);
  expect(isMonday('2026-02-30')).toBe(false);
  expect(isMonday('')).toBe(false);
});
test('G7 normalizes nested errors, field errors, reason, correlation and rate limits', async () => {
  const error = await dataflowError(new Response(JSON.stringify({ error: { code: 'DF_STALE_SNAPSHOT', reason: 'VERSION_DRIFT',
    message: 'internal raw should not become UI copy', correlationId: 'correlation-a', fields: [{ field: 'proposal.reason', code: 'REQUIRED', message: 'Cần lý do' }] } }),
  { status: 409, headers: { 'Retry-After': '7' } }));
  expect(error).toMatchObject({ status: 409, errorCode: 'DF_STALE_SNAPSHOT', reason: 'VERSION_DRIFT', requestId: 'correlation-a',
    retryAfterSeconds: 7, fieldErrors: [{ field: 'proposal.reason', code: 'REQUIRED', message: 'Cần lý do' }] });
  expect(error.message).not.toContain('internal raw');
  expect(error.clearsScope).toBe(false);
});
test('G7 normalizes legacy envelopes and clears access-bound state on 401/403/404', async () => {
  for (const status of [400, 401, 403, 404, 409, 422, 429, 503]) {
    const error = await dataflowError(new Response(JSON.stringify({ errorCode: 'LEGACY_ERROR', requestId: 'request-a',
      fieldErrors: [{ field: 'reason', code: 'INVALID', message: 'Kiểm tra lại' }] }), { status }));
    expect(error.errorCode).toBe('LEGACY_ERROR');
    expect(error.fieldErrors).toHaveLength(1);
    expect(error.clearsScope).toBe([401, 403, 404].includes(status));
    expect(error.message).not.toBe('');
  }
});
test('G7 malformed/HTML errors preserve status and never fabricate a retry delay', async () => {
  const error = await dataflowError(new Response('<h1>untrusted</h1>', { status: 503, headers: { 'Retry-After': 'garbage' } }));
  expect(error.status).toBe(503); expect(error.errorCode).toBeNull(); expect(error.retryAfterSeconds).toBeNull();
  expect(error.message).not.toContain('<h1>');
});

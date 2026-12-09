import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConfig, validateConfig, joinToken, Probe, template, authorizeMutation, safeProviderFailure } from './lib.mjs';

const config = { LIVEKIT_URL: 'wss://synthetic-project.livekit.cloud', LIVEKIT_API_KEY: 'APIsyntheticOnly', LIVEKIT_API_SECRET: 'synthetic-local-test-secret-never-used-with-cloud' };
function provider() {
  const calls = [];
  return { calls, async createRoom(p) { calls.push(['create', p]); }, async listParticipants() { return []; },
    async removeParticipant(...args) { calls.push(['remove', ...args]); },
    async deleteRoom(...args) { calls.push(['delete', ...args]); }, async listRooms(names) { calls.push(['list', ...names]); return []; } };
}
function claims(jwt) { return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')); }

test('BOM/quoted env values parse without shell evaluation', () => {
  assert.deepEqual(parseConfig('\uFEFF# comment\nLIVEKIT_URL="wss://test.livekit.cloud"\nLIVEKIT_API_KEY=APItest\nLIVEKIT_API_SECRET=\'literal$(unchanged)\'\n'),
    { LIVEKIT_URL: 'wss://test.livekit.cloud', LIVEKIT_API_KEY: 'APItest', LIVEKIT_API_SECRET: 'literal$(unchanged)' });
});
test('duplicate and unknown keys reject', () => {
  assert.throws(() => parseConfig('LIVEKIT_URL=a\nLIVEKIT_URL=b'), /CONFIG_FORMAT_INVALID/);
  assert.throws(() => parseConfig('OTHER_SECRET=bad'), /CONFIG_FORMAT_INVALID/);
});
test('template remains unconfigured and cannot cause network operation', () => {
  const r = validateConfig(parseConfig(template)); assert.equal(r.ready, false); assert.equal(r.missing.length, 3);
});
test('masked secret and ProjectID in API key rejected before calling Cloud', () => {
  assert.equal(validateConfig({ ...config, LIVEKIT_API_SECRET: '•'.repeat(32) }).code, 'CREDENTIAL_MASKED');
  assert.equal(validateConfig({ ...config, LIVEKIT_API_KEY: 'p_synthetic' }).code, 'CREDENTIAL_FORMAT_INVALID');
});
test('valid Cloud shape accepted; arbitrary credential destinations rejected', () => {
  assert.equal(validateConfig(config).ready, true);
  for (const url of ['https://synthetic-project.livekit.cloud', 'wss://attacker.test', 'wss://test.livekit.cloud.attacker.test', 'wss://user@test.livekit.cloud', 'wss://test.livekit.cloud?token=x', 'wss://test.livekit.cloud/path', 'wss://test.livekit.cloud:8443']) {
    assert.equal(validateConfig({ ...config, LIVEKIT_URL: url }).ready, false);
  }
});
test('JWT90s explicit media sources; no privileged or data grant', async () => {
  const c = claims(await joinToken(config, 'opaque-room', 'opaque-identity'));
  assert.equal(c.exp - c.nbf, 90); assert.equal(c.sub, 'opaque-identity');
  assert.equal(c.video.room, 'opaque-room'); assert.equal(c.video.roomJoin, true);
  for (const key of ['roomAdmin', 'roomCreate', 'roomList', 'roomRecord', 'canPublishData', 'canUpdateOwnMetadata']) assert.equal(c.video[key], false);
  assert.deepEqual(c.video.canPublishSources, ['camera', 'microphone', 'screen_share', 'screen_share_audio']);
});
test('same role retry returns exact token/expiry and creates one bounded room', async () => {
  const p = provider(), probe = new Probe(config, p);
  const a = await probe.join('HOST'), b = await probe.join('HOST');
  assert.deepEqual(a, b); assert.equal(p.calls.filter(c => c[0] === 'create').length, 1);
  assert.equal(p.calls[0][1].maxParticipants, 2);
});
test('unknown role never creates room', async () => {
  const p = provider(); await assert.rejects(new Probe(config, p).join('ADMIN'), /JOIN_BLOCKED/); assert.equal(p.calls.length, 0);
});
test('provider participant/track observations do not claim two humans or app acceptance', async () => {
  const p = provider(); p.listParticipants = async () => [{ tracks: [{ source: 1 }, { source: 2 }] }, { tracks: [{ source: 3 }] }];
  const probe = new Probe(config, p); await probe.join('HOST'); const r = await probe.status();
  assert.equal(r.observations.twoParticipantsObserved, true); assert.equal(r.observations.screenShareTrackObserved, true);
  assert.equal(r.observations.realTwoHumanCallVerified, false); assert.equal(r.observations.applicationIntegrationVerified, false);
});
test('remove invalidates credential issue before I/O and uses fresh Cloud cutoff', async () => {
  const p = provider(), probe = new Probe(config, p); await probe.join('ATTENDEE');
  await probe.removeAttendee(); await assert.rejects(probe.join('ATTENDEE'), /JOIN_BLOCKED/);
  const call = p.calls.find(c => c[0] === 'remove'); assert.equal(typeof call[3].revokeTokenTs, 'bigint');
  assert.ok(Number(call[3].revokeTokenTs) <= Date.now() / 1000 + 2);
  assert.equal(probe.report().observations.attendeeRemovalAcknowledged, true);
});
test('provider removal failure keeps join blocked and acknowledgment false', async () => {
  const p = provider(), probe = new Probe(config, p); await probe.join('ATTENDEE');
  p.removeParticipant = async () => { throw new Error('synthetic timeout'); };
  await assert.rejects(probe.removeAttendee()); await assert.rejects(probe.join('ATTENDEE'), /JOIN_BLOCKED/);
  assert.equal(probe.report().observations.attendeeRemovalAcknowledged, false);
});
test('end revokes every issued identity before deleting only its own room', async () => {
  const p = provider(), probe = new Probe(config, p); await probe.join('HOST'); await probe.join('ATTENDEE');
  await probe.end(); assert.deepEqual(p.calls.map(c => c[0]), ['create', 'remove', 'remove', 'delete', 'list']);
  assert.equal(p.calls.find(c => c[0] === 'delete')[1], probe.room);
  assert.equal(probe.report().observations.cleanupConfirmed, true); await assert.rejects(probe.join('HOST'), /JOIN_BLOCKED/);
});
test('cleanup provider timeout is visible and retry does not reopen probe', async () => {
  const p = provider(), probe = new Probe(config, p); await probe.join('HOST');
  const remove = p.removeParticipant; p.removeParticipant = async () => { throw new Error('synthetic timeout'); };
  await assert.rejects(probe.end()); assert.equal(probe.closed, true); assert.equal(probe.report().observations.cleanupConfirmed, false);
  p.removeParticipant = remove; await probe.end(); assert.equal(probe.report().observations.cleanupConfirmed, true);
});
test('ambiguous create timeout cannot mint token; next join rechecks provider room', async () => {
  const p = provider(), probe = new Probe(config, p); const create = p.createRoom; let first = true;
  p.createRoom = async options => { if (first) { first = false; throw new Error('synthetic timeout'); } await create(options); };
  await assert.rejects(probe.join('HOST')); assert.equal(probe.issued.size, 0); assert.equal(probe.roomReady, false);
  await probe.join('HOST'); assert.equal(probe.roomReady, true); assert.equal(probe.issued.size, 1);
});
test('report never includes credentials, access tokens or provider text', async () => {
  const p = provider(), probe = new Probe(config, p); const joined = await probe.join('HOST');
  const body = JSON.stringify(probe.report());
  for (const value of [config.LIVEKIT_API_KEY, config.LIVEKIT_API_SECRET, joined.token, config.LIVEKIT_URL]) assert.equal(body.includes(value), false);
});
test('mutation requires exact loopback Host, Origin, JSON and unpredictable CSRF', () => {
  const host = '127.0.0.1:8788', csrf = 'synthetic-csrf';
  const headers = { host, origin: 'http://' + host, 'content-type': 'application/json', 'x-probe-csrf': csrf };
  assert.equal(authorizeMutation(headers, host, csrf), true);
  for (const [key, value] of [['host', 'attacker.test'], ['origin', 'https://attacker.test'], ['content-type', 'text/plain'], ['x-probe-csrf', 'wrong']]) {
    assert.equal(authorizeMutation({ ...headers, [key]: value }, host, csrf), false);
  }
});
test('safe provider failure classification never copies provider error/secret text', () => {
  const safe = safeProviderFailure({ status: 401, code: 'unauthenticated', message: config.LIVEKIT_API_SECRET, cause: { code: 'ENOTFOUND' } });
  assert.equal(safe.authenticationRejected, true); assert.equal(safe.httpStatus, 401);
  assert.equal(JSON.stringify(safe).includes(config.LIVEKIT_API_SECRET), false);
  assert.equal(safeProviderFailure({ message: 'private', code: 'private' }).providerCode, 'UNCLASSIFIED');
});

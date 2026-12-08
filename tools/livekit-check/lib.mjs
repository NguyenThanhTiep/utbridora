import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';

export const template = '# Private local LiveKit Cloud project configuration. Never commit or paste in chat.\nLIVEKIT_URL=wss://YOUR_PROJECT.livekit.cloud\nLIVEKIT_API_KEY=YOUR_API_KEY\nLIVEKIT_API_SECRET=YOUR_API_SECRET\n';

export function parseConfig(text) {
  const values = {};
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(LIVEKIT_URL|LIVEKIT_API_KEY|LIVEKIT_API_SECRET)=(.*)$/.exec(line);
    if (!match || Object.hasOwn(values, match[1])) throw new Error('CONFIG_FORMAT_INVALID');
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values[match[1]] = value;
  }
  return values;
}

export function validateConfig(values) {
  const required = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'];
  const missing = required.filter(k => !values[k] || /YOUR_|REPLACE_|<|>/.test(values[k]));
  if (missing.length) return { ready: false, code: 'CONFIG_REQUIRED', missing };
  if (/^[*•●·]+$/u.test(values.LIVEKIT_API_SECRET)) return { ready: false, code: 'CREDENTIAL_MASKED' };
  let url;
  try { url = new URL(values.LIVEKIT_URL); } catch { return { ready: false, code: 'CLOUD_URL_INVALID' }; }
  if (url.protocol !== 'wss:' || !/^[a-z0-9-]+\.livekit\.cloud$/.test(url.hostname) || url.username || url.password || url.port || url.search || url.hash || url.pathname !== '/') {
    return { ready: false, code: 'CLOUD_URL_INVALID' };
  }
  if (!/^API[A-Za-z0-9_-]+$/.test(values.LIVEKIT_API_KEY) || values.LIVEKIT_API_SECRET.length < 24 || /\s/.test(values.LIVEKIT_API_KEY + values.LIVEKIT_API_SECRET)) return { ready: false, code: 'CREDENTIAL_FORMAT_INVALID' };
  return { ready: true, code: 'CONFIG_SHAPE_VALID_NOT_PROVIDER_VERIFIED' };
}

export async function loadConfig(path) {
  let values;
  try { values = parseConfig(await readFile(path, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return { result: { ready: false, code: 'CONFIG_REQUIRED', missingFile: true } };
    throw new Error('CONFIG_UNREADABLE_OR_INVALID');
  }
  return { values, result: validateConfig(values) };
}

export function authorizeMutation(headers, host, csrf) {
  return headers.host === host && headers.origin === 'http://' + host &&
    headers['content-type'] === 'application/json' && headers['x-probe-csrf'] === csrf;
}

export function safeProviderFailure(error) {
  const status = Number(error?.status ?? error?.statusCode);
  const allowed = new Set(['unauthenticated','permission_denied','not_found','invalid_argument','resource_exhausted','unavailable','deadline_exceeded','internal','unknown',
    'ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EACCES','EPERM','UND_ERR_CONNECT_TIMEOUT','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE']);
  const code = [error?.code, error?.cause?.code].find(x => allowed.has(x));
  return { httpStatus: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null,
    providerCode: code ?? 'UNCLASSIFIED', authenticationRejected: status === 401 || code === 'unauthenticated',
    permissionRejected: status === 403 || code === 'permission_denied' };
}

export function service(values) {
  return new RoomServiceClient(values.LIVEKIT_URL.replace(/^wss:/, 'https:'), values.LIVEKIT_API_KEY, values.LIVEKIT_API_SECRET, { requestTimeout: 12, failover: false });
}

export async function joinToken(values, room, identity) {
  const token = new AccessToken(values.LIVEKIT_API_KEY, values.LIVEKIT_API_SECRET, { identity, ttl: 90 });
  token.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
    roomAdmin: false, roomCreate: false, roomList: false, roomRecord: false, canUpdateOwnMetadata: false });
  return token.toJwt();
}

// In-memory diagnostic harness only. It does not replace application authority,
// persisted meetings, admissions, webhook verification or source/assignment guards.
export class Probe {
  constructor(values, provider = service(values)) {
    this.values = values; this.provider = provider; this.room = 'utb-probe-' + randomUUID();
    this.identities = { HOST: randomUUID(), ATTENDEE: randomUUID() };
    this.created = false; this.roomReady = false; this.closed = false; this.attendeeRemoved = false; this.issued = new Map();
    this.tail = Promise.resolve(); this.startedAt = new Date().toISOString();
    this.observations = { providerConnected: false, twoParticipantsObserved: false, microphoneTrackObserved: false,
      cameraTrackObserved: false, screenShareTrackObserved: false, attendeeRemovalAcknowledged: false,
      cleanupConfirmed: false, applicationIntegrationVerified: false, realTwoHumanCallVerified: false };
  }
  serial(action) {
    const result = this.tail.then(action); this.tail = result.catch(() => {}); return result;
  }
  join(role) { return this.serial(async () => {
    if (!Object.hasOwn(this.identities, role) || this.closed || (role === 'ATTENDEE' && this.attendeeRemoved)) throw new Error('JOIN_BLOCKED');
    if (!this.roomReady) {
      // Mark before I/O: a timeout may have created the room and needs cleanup.
      this.created = true;
      await this.provider.createRoom({ name: this.room, maxParticipants: 2, emptyTimeout: 120, departureTimeout: 20 });
      this.roomReady = true;
      this.observations.providerConnected = true;
    }
    const previous = this.issued.get(role);
    if (previous && previous.expires > Date.now()) return { ...previous.response };
    const token = await joinToken(this.values, this.room, this.identities[role]);
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    const response = { url: this.values.LIVEKIT_URL, token, expiresAt: new Date(claims.exp * 1000).toISOString() };
    this.issued.set(role, { iat: claims.nbf, expires: claims.exp * 1000, response });
    return { ...response };
  }); }
  async status() {
    if (this.created && !this.closed) {
      const participants = await this.provider.listParticipants(this.room);
      this.observations.twoParticipantsObserved ||= participants.length === 2;
      const sources = participants.flatMap(p => p.tracks ?? []).map(t => t.source);
      this.observations.microphoneTrackObserved ||= sources.includes(TrackSource.MICROPHONE);
      this.observations.cameraTrackObserved ||= sources.includes(TrackSource.CAMERA);
      this.observations.screenShareTrackObserved ||= sources.includes(TrackSource.SCREEN_SHARE);
    }
    return this.report();
  }
  removeAttendee() { return this.serial(async () => {
    this.attendeeRemoved = true; // Block new credentials before network call.
    if (this.created) {
      const cutoff = Math.max(Math.floor(Date.now() / 1000) + 1, (this.issued.get('ATTENDEE')?.iat ?? 0) + 1);
      await this.provider.removeParticipant(this.room, this.identities.ATTENDEE, { revokeTokenTs: BigInt(cutoff) });
      this.observations.attendeeRemovalAcknowledged = true;
    }
    return this.report();
  }); }
  end() { return this.serial(async () => {
    this.closed = true;
    if (this.created) {
      // Revoke issued identities before delete; DeleteRoom alone leaves JWTs usable.
      for (const role of this.issued.keys()) {
        const cutoff = Math.max(Math.floor(Date.now() / 1000) + 1, this.issued.get(role).iat + 1);
        await this.provider.removeParticipant(this.room, this.identities[role], { revokeTokenTs: BigInt(cutoff) });
      }
      await this.provider.deleteRoom(this.room);
      const remaining = await this.provider.listRooms([this.room]);
      this.observations.cleanupConfirmed = remaining.length === 0;
      if (!this.observations.cleanupConfirmed) throw new Error('CLEANUP_PENDING');
    } else this.observations.cleanupConfirmed = true;
    this.issued.clear(); return this.report();
  }); }
  report() {
    return { kind: 'LOCAL_LIVEKIT_DIAGNOSTIC_NOT_APP_ACCEPTANCE', startedAt: this.startedAt,
      observedAt: new Date().toISOString(), closed: this.closed, attendeeRemoved: this.attendeeRemoved,
      observations: { ...this.observations }, productionChanged: false, recordingEnabled: false };
  }
}

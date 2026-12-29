import { test, expect } from '@playwright/test';
import {
  forgetMeeting,
  readMeetingResume,
  rememberMeeting,
  takeMeetingResume,
} from '../../src/modules/collaboration/meetingResume';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

test.describe('collaboration meetingResume reload persistence', () => {
  const originalSessionStorage = (globalThis as Record<string, unknown>).sessionStorage;
  const originalLocation = (globalThis as Record<string, unknown>).location;
  const originalGetEntriesByType = globalThis.performance.getEntriesByType;
  let storage: MemoryStorage;
  let navType: string;

  test.beforeEach(() => {
    storage = new MemoryStorage();
    navType = 'reload';
    Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'location', {
      value: { pathname: '/workspace/group/g-1' },
      configurable: true,
      writable: true,
    });
    globalThis.performance.getEntriesByType = ((kind: string) =>
      kind === 'navigation' ? ([{ type: navType }] as unknown as PerformanceEntryList) : []) as typeof performance.getEntriesByType;
  });

  test.afterEach(() => {
    Object.defineProperty(globalThis, 'sessionStorage', { value: originalSessionStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'location', { value: originalLocation, configurable: true, writable: true });
    globalThis.performance.getEntriesByType = originalGetEntriesByType;
  });

  test('rememberMeeting and readMeetingResume restore valid meeting only on reload', () => {
    rememberMeeting('u-1', 'g-1', 'm-reload-1', 4);
    const resumed = readMeetingResume('u-1');
    expect(resumed?.meetingId).toBe('m-reload-1');
    expect(resumed?.scheduleVersion).toBe(4);
    expect(resumed?.groupId).toBe('g-1');

    navType = 'navigate';
    expect(readMeetingResume('u-1')).toBeNull();
  });

  test('readMeetingResume rejects mismatched user, pathname, expired age, or corrupt JSON', () => {
    rememberMeeting('u-1', 'g-1', 'm-mismatch-1', 2);
    expect(readMeetingResume('u-2')).toBeNull();

    Object.defineProperty(globalThis, 'location', {
      value: { pathname: '/workspace/group/other' },
      configurable: true,
      writable: true,
    });
    expect(readMeetingResume('u-1')).toBeNull();

    Object.defineProperty(globalThis, 'location', {
      value: { pathname: '/workspace/group/g-1' },
      configurable: true,
      writable: true,
    });
    // Expired (> 9 hours)
    storage.setItem(
      'utbridora:meeting-resume',
      JSON.stringify({
        userId: 'u-1',
        groupId: 'g-1',
        meetingId: 'm-expired',
        scheduleVersion: 1,
        pathname: '/workspace/group/g-1',
        recordedAt: Date.now() - 9 * 60 * 60 * 1000 - 1000,
      }),
    );
    expect(readMeetingResume('u-1')).toBeNull();

    // Corrupt JSON
    storage.setItem('utbridora:meeting-resume', '{not-json');
    expect(readMeetingResume('u-1')).toBeNull();
  });

  test('takeMeetingResume verifies groupId and consumes meetingId exactly once', () => {
    rememberMeeting('u-1', 'g-1', 'm-once-1', 7);
    expect(takeMeetingResume('u-1', 'g-wrong')).toBeNull();

    const first = takeMeetingResume('u-1', 'g-1');
    expect(first?.meetingId).toBe('m-once-1');
    expect(takeMeetingResume('u-1', 'g-1')).toBeNull();
    expect(readMeetingResume('u-1')).toBeNull();
  });

  test('forgetMeeting clears storage only when both userId and meetingId match', () => {
    rememberMeeting('u-1', 'g-1', 'm-forget-1', 3);
    forgetMeeting('u-2', 'm-forget-1');
    expect(readMeetingResume('u-1')?.meetingId).toBe('m-forget-1');

    forgetMeeting('u-1', 'm-other');
    expect(readMeetingResume('u-1')?.meetingId).toBe('m-forget-1');

    forgetMeeting('u-1', 'm-forget-1');
    expect(readMeetingResume('u-1')).toBeNull();
  });
});

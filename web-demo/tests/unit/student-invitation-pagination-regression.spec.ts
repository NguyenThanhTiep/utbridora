import { expect, test } from '@playwright/test';
import { listMyInvitations } from '../../src/modules/student/api';

const response = (content: unknown[], totalPages: unknown) => new Response(JSON.stringify({ content, totalPages }), {
  status: 200, headers: { 'Content-Type': 'application/json' },
});
for (const total of [-1, 0.5, 10001, null, '2', undefined]) {
  test('invitations reject invalid page count on the first response: ' + String(total), async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => { calls++; return response([], total); };
    try {
      await expect(listMyInvitations()).rejects.toThrow();
      expect(calls).toBe(1);
    } finally { globalThis.fetch = original; }
  });
}
test('invitations recheck bounds on later pages instead of trusting the initial total', async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async input => {
    calls.push(String(input));
    if (calls.length > 2) throw new Error('Unexpected request after malformed second page');
    return response([], calls.length === 1 ? 2 : 10001);
  };
  try {
    await expect(listMyInvitations()).rejects.toThrow();
    expect(calls).toHaveLength(2);
  } finally { globalThis.fetch = original; }
});
test('valid invitations preserve page order and the caller abort signal; zero pages terminate', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  const pages: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input), 'https://fixture.invalid');
    pages.push(url.searchParams.get('page')!);
    expect(url.pathname).toBe('/api/v1/invitations/me');
    expect(url.searchParams.get('size')).toBe('100');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    return response([{ invitationId: 'invitation-' + pages.length }], 2);
  };
  try {
    expect((await listMyInvitations(controller.signal)).map(r => r.invitationId)).toEqual(['invitation-1', 'invitation-2']);
    expect(pages).toEqual(['0', '1']);
    let emptyCalls = 0;
    globalThis.fetch = async () => { emptyCalls++; return response([], 0); };
    expect(await listMyInvitations()).toEqual([]);
    expect(emptyCalls).toBe(1);
  } finally { globalThis.fetch = original; }
});

test('caller cancellation aborts the active invitations request before any later page', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  let calls = 0;
  globalThis.fetch = async (_input, init) => {
    calls++;
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      expect(signal).toBeInstanceOf(AbortSignal);
      signal!.addEventListener('abort', () => reject(signal!.reason), { once: true });
    });
  };
  try {
    const pending = listMyInvitations(controller.signal);
    controller.abort(new DOMException('User cancelled', 'AbortError'));
    await expect(pending).rejects.toThrow('User cancelled');
    expect(calls).toBe(1);
  } finally { globalThis.fetch = original; }
});

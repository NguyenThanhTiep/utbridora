import { test, expect } from '@playwright/test';
import { REQUEST_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from '../../src/requestDeadline';

test.describe('requestDeadline timeout and abort semantics', () => {
  test('REQUEST_TIMEOUT_MS is 30s and RequestTimeoutError distinguishes read vs mutation messages', () => {
    expect(REQUEST_TIMEOUT_MS).toBe(30_000);
    const readErr = new RequestTimeoutError(false);
    const writeErr = new RequestTimeoutError(true);
    expect(readErr).toBeInstanceOf(Error);
    expect(writeErr).toBeInstanceOf(Error);
    expect(readErr.message).toContain('thử tải lại');
    expect(writeErr.message).toContain('kiểm tra trạng thái trước khi thử lại');
    expect(readErr.message).not.toBe(writeErr.message);
  });

  test('withRequestDeadline resolves result and passes a live non-aborted signal to runner', async () => {
    let observedSignal: AbortSignal | null | undefined;
    const value = await withRequestDeadline({ method: 'GET' }, async (init) => {
      observedSignal = init.signal;
      expect(init.signal?.aborted).toBe(false);
      return 'ok-payload';
    });
    expect(value).toBe('ok-payload');
    expect(observedSignal).toBeDefined();
  });

  test('withRequestDeadline propagates pre-aborted caller signal reason immediately', async () => {
    const caller = new AbortController();
    const reason = new Error('caller-cancelled-early');
    caller.abort(reason);

    let sawAborted = false;
    await expect(
      withRequestDeadline({ method: 'POST', signal: caller.signal }, async (init) => {
        sawAborted = Boolean(init.signal?.aborted);
        throw new Error('runner-failed');
      }),
    ).rejects.toBe(reason);
    expect(sawAborted).toBe(true);
  });

  test('withRequestDeadline propagates mid-flight caller abort reason rather than timeout', async () => {
    const caller = new AbortController();
    const reason = new Error('user-navigated-away');

    await expect(
      withRequestDeadline({ method: 'GET', signal: caller.signal }, async (init) => {
        return await new Promise<string>((_, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted-by-controller')));
          caller.abort(reason);
        });
      }),
    ).rejects.toBe(reason);
  });

  test('withRequestDeadline rethrows non-abort runner errors unchanged', async () => {
    const boom = new Error('HTTP 502 Bad Gateway');
    await expect(
      withRequestDeadline({ method: 'POST' }, async () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
  });

  test('withRequestDeadline converts deadline expiry into read vs mutation RequestTimeoutError', async () => {
    const originalSetTimeout = globalThis.setTimeout;
    const originalClearTimeout = globalThis.clearTimeout;
    try {
      (globalThis as { setTimeout: typeof setTimeout }).setTimeout = ((fn: () => void) => {
        fn();
        return 1 as unknown as ReturnType<typeof setTimeout>;
      }) as typeof setTimeout;
      (globalThis as { clearTimeout: typeof clearTimeout }).clearTimeout = (() => {}) as typeof clearTimeout;

      await expect(
        withRequestDeadline({ method: 'get' }, async (init) => {
          expect(init.signal?.aborted).toBe(true);
          throw new Error('AbortError');
        }),
      ).rejects.toThrow('thử tải lại');

      await expect(
        withRequestDeadline({ method: 'HEAD' }, async () => {
          throw new Error('AbortError');
        }),
      ).rejects.toThrow('thử tải lại');

      await expect(
        withRequestDeadline({ method: 'POST' }, async () => {
          throw new Error('AbortError');
        }),
      ).rejects.toThrow('kiểm tra trạng thái trước khi thử lại');
    } finally {
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
    }
  });
});

import { expect, test } from '@playwright/test';
import { workflowPages } from '../../src/modules/internship/workflow-api';

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

test.describe('UCCT-401: workflowPages payload integrity validation', () => {
  test('rejects contradictory totalPages=0 with non-empty content and null JSON body', async () => {
    const restoreContradictory = mockFetch(() => new Response(JSON.stringify({
      content: [{ id: 'item-1' }],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    try {
      await expect(workflowPages('/t3/tasks', undefined, new AbortController().signal)).rejects.toThrow('Invalid page');
    } finally {
      restoreContradictory();
    }

    const restoreNull = mockFetch(() => new Response('null', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));

    try {
      await expect(workflowPages('/t3/tasks', undefined, new AbortController().signal)).rejects.toThrow('Invalid page');
    } finally {
      restoreNull();
    }
  });

  test('accepts valid empty and multi-page responses as controls', async () => {
    const restoreEmpty = mockFetch(() => new Response(JSON.stringify({
      content: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    try {
      await expect(workflowPages('/t3/tasks', undefined, new AbortController().signal)).resolves.toEqual([]);
    } finally {
      restoreEmpty();
    }

    const restoreMulti = mockFetch((url) => {
      const page = url.includes('page=1') ? 1 : 0;
      return new Response(JSON.stringify({
        content: [{ id: `item-${page}` }],
        page,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    try {
      await expect(workflowPages<{ id: string }>('/t3/tasks', undefined, new AbortController().signal)).resolves.toEqual([
        { id: 'item-0' },
        { id: 'item-1' },
      ]);
    } finally {
      restoreMulti();
    }
  });
});

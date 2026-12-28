import { expect, test } from '@playwright/test';
import { findAccessibleApplication, findAccessibleProject } from '../../src/modules/freelance/freelance-links';
import type { Application, Project } from '../../src/modules/freelance/types';

function makeProject(id: string): Project {
  return { id, title: `Project ${id}` } as unknown as Project;
}

function makeApplication(id: string, projectId: string): Application {
  return { id, projectId } as unknown as Application;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('findAccessibleProject paginates /me/projects with encoded cursors and stops on match', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  try {
    globalThis.fetch = (async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url === '/api/v1/freelance/me/projects') {
        return jsonResponse({ content: [makeProject('p1')], nextCursor: 'c/1+2=' });
      }
      if (url === '/api/v1/freelance/me/projects?cursor=c%2F1%2B2%3D') {
        return jsonResponse({ content: [makeProject('p2')], nextCursor: 'c3' });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const found = await findAccessibleProject('p2', () => true);
    expect(found?.id).toBe('p2');
    expect(calledUrls).toEqual([
      '/api/v1/freelance/me/projects',
      '/api/v1/freelance/me/projects?cursor=c%2F1%2B2%3D',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('findAccessibleProject falls through to review-queue and then direct project GET', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  try {
    globalThis.fetch = (async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url === '/api/v1/freelance/me/projects') return jsonResponse({ content: [], nextCursor: null });
      if (url === '/api/v1/freelance/review-queue') return jsonResponse({ content: [makeProject('q1')], nextCursor: null });
      if (url === '/api/v1/freelance/projects/p-direct') return jsonResponse(makeProject('p-direct'));
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const fromQueue = await findAccessibleProject('q1', () => true);
    expect(fromQueue?.id).toBe('q1');
    expect(calledUrls).toEqual(['/api/v1/freelance/me/projects', '/api/v1/freelance/review-queue']);

    calledUrls.length = 0;
    const direct = await findAccessibleProject('p-direct', () => true);
    expect(direct?.id).toBe('p-direct');
    expect(calledUrls).toEqual([
      '/api/v1/freelance/me/projects',
      '/api/v1/freelance/review-queue',
      '/api/v1/freelance/projects/p-direct',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('findAccessibleProject breaks out of repeating cursor cycles without hanging', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  try {
    globalThis.fetch = (async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.startsWith('/api/v1/freelance/me/projects')) {
        return jsonResponse({ content: [], nextCursor: 'loop-1' });
      }
      if (url === '/api/v1/freelance/review-queue') {
        return jsonResponse({ content: [makeProject('target')], nextCursor: null });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const found = await findAccessibleProject('target', () => true);
    expect(found?.id).toBe('target');
    expect(calledUrls).toEqual([
      '/api/v1/freelance/me/projects',
      '/api/v1/freelance/me/projects?cursor=loop-1',
      '/api/v1/freelance/review-queue',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('findAccessibleProject aborts traversal immediately when current() becomes false', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  try {
    let active = true;
    globalThis.fetch = (async (input) => {
      calledUrls.push(String(input));
      active = false;
      return jsonResponse({ content: [makeProject('p1')], nextCursor: 'next-c' });
    }) as typeof fetch;

    const stale = await findAccessibleProject('p1', () => active);
    expect(stale).toBeUndefined();
    expect(calledUrls).toEqual(['/api/v1/freelance/me/projects']);

    calledUrls.length = 0;
    let directActive = true;
    globalThis.fetch = (async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url === '/api/v1/freelance/projects/p-late') {
        directActive = false;
        return jsonResponse(makeProject('p-late'));
      }
      return jsonResponse({ content: [], nextCursor: null });
    }) as typeof fetch;

    const staleDirect = await findAccessibleProject('p-late', () => directActive);
    expect(staleDirect).toBeUndefined();
    expect(calledUrls).toEqual([
      '/api/v1/freelance/me/projects',
      '/api/v1/freelance/review-queue',
      '/api/v1/freelance/projects/p-late',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('findAccessibleApplication checks /me/applications first and traverses owned projects only when absent', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  try {
    globalThis.fetch = (async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url === '/api/v1/freelance/me/applications') {
        return jsonResponse({ content: [makeApplication('app-own', 'p1')], nextCursor: null });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const own = await findAccessibleApplication('app-own', () => true);
    expect(own?.id).toBe('app-own');
    expect(calledUrls).toEqual(['/api/v1/freelance/me/applications']);

    calledUrls.length = 0;
    globalThis.fetch = (async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url === '/api/v1/freelance/me/applications') return jsonResponse({ content: [], nextCursor: null });
      if (url === '/api/v1/freelance/me/projects') return jsonResponse({ content: [makeProject('p1'), makeProject('p2')], nextCursor: null });
      if (url === '/api/v1/freelance/projects/p1/applications') return jsonResponse({ content: [], nextCursor: null });
      if (url === '/api/v1/freelance/projects/p2/applications') return jsonResponse({ content: [makeApplication('app-ent', 'p2')], nextCursor: null });
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const ent = await findAccessibleApplication('app-ent', () => true);
    expect(ent?.id).toBe('app-ent');
    expect(calledUrls).toEqual([
      '/api/v1/freelance/me/applications',
      '/api/v1/freelance/me/projects',
      '/api/v1/freelance/projects/p1/applications',
      '/api/v1/freelance/projects/p2/applications',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('findAccessibleApplication guards cursor cycles and propagates AbortSignal', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/freelance/me/applications')) {
        return jsonResponse({ content: [], nextCursor: 'dup-cursor' });
      }
      return jsonResponse({ content: [], nextCursor: null });
    }) as typeof fetch;

    const missing = await findAccessibleApplication('not-found', () => true);
    expect(missing).toBeUndefined();

    const controller = new AbortController();
    controller.abort();
    let capturedSignal: AbortSignal | null | undefined;
    globalThis.fetch = (async (_input, init) => {
      capturedSignal = init?.signal;
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return jsonResponse({ content: [], nextCursor: null });
    }) as typeof fetch;

    await expect(findAccessibleApplication('any', () => true, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

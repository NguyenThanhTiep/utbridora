import { test, expect } from '@playwright/test';
import { formatReferenceFee } from '../../src/modules/freelance/format-reference-fee';
import {
  findAccessibleApplication,
  findAccessibleProject,
} from '../../src/modules/freelance/freelance-links';
import { validQuality } from '../../src/modules/freelance/QualityFields';

test.describe('Freelance Fee Formatting, Link Encoding/Fallback, and Quality Validation Bugs (FE-BUG-08)', () => {
  test('BUG01: formatReferenceFee should preserve minus sign for -0.5 and avoid throwing SyntaxError on invalid input', () => {
    expect(formatReferenceFee('-0.5')).toBe('-0,5');
    expect(formatReferenceFee(' -0.00500 ')).toBe('-0,005');
    expect(formatReferenceFee('-9007199254740993.01')).toBe('-9.007.199.254.740.993,01');
    expect(formatReferenceFee('1.2.3')).toBe('1.2.3');
    expect(() => formatReferenceFee('not-a-number')).not.toThrow();
  });

  test('BUG02: findAccessibleProject must URL-encode project id in direct /projects/:id fallback request', async () => {
    const requestedUrls: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/me/projects') || url.includes('/review-queue')) {
        return new Response(JSON.stringify({ content: [], nextCursor: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ id: '../admin?x=1', title: 'Injected' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      await findAccessibleProject('../admin?x=1', () => true);
      const directUrl = requestedUrls.find(u => u.includes('/projects/'));
      expect(directUrl).toBe('/api/v1/freelance/projects/..%2Fadmin%3Fx%3D1');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('BUG03: findAccessibleApplication must URL-encode project.id in /projects/:id/applications request', async () => {
    const requestedUrls: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/me/applications')) {
        return new Response(JSON.stringify({ content: [], nextCursor: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/me/projects')) {
        return new Response(JSON.stringify({ content: [{ id: 'proj/1?evil=1' }], nextCursor: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ content: [{ id: 'app-99' }], nextCursor: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      await findAccessibleApplication('app-99', () => true);
      const appListUrl = requestedUrls.find(u => u.includes('/applications') && u.includes('/projects/'));
      expect(appListUrl).toBe('/api/v1/freelance/projects/proj%2F1%3Fevil%3D1/applications');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('BUG04: findAccessibleProject should continue to /review-queue when /me/projects returns 403 Forbidden', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const url = String(input);
      if (url.includes('/me/projects')) {
        return new Response(JSON.stringify({ errorCode: 'ACCESS_DENIED', message: 'Forbidden' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/review-queue')) {
        return new Response(JSON.stringify({ content: [{ id: 'proj-review-1', title: 'Queue Project' }], nextCursor: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ errorCode: 'RESOURCE_NOT_FOUND' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const found = await findAccessibleProject('proj-review-1', () => true);
      expect(found?.id).toBe('proj-review-1');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('BUG05: validQuality should reject null values and non-decimal numeric literals like hex or scientific notation', () => {
    expect(validQuality({
      QUALITY: null as unknown as string,
      TIMELINESS: '4',
      COMMUNICATION: '5',
    })).toBe(false);

    expect(validQuality({
      QUALITY: '0x4',
      TIMELINESS: '1e0',
      COMMUNICATION: '3',
    })).toBe(false);
  });
});

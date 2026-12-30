import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import { entryScreens } from '../../src/navigation/entryPoints';
import { readRoute, routeHref, view } from '../../src/routing/routes';
import type { Grant, Me } from '../../src/api';

test('DataFlow route reuses the student workspace entry boundary', () => {
  const route = readRoute('/thuc-tap/dataflow');
  expect(route).toMatchObject({ kind: 'workspace', screen: 'student-internship', dataflowPreview: true });
  expect(routeHref(route)).toBe('/thuc-tap/dataflow');
  expect(routeHref(view('student-internship'))).toBe('/thuc-tap/cua-toi');
  expect(routeHref(readRoute('/thuc-tap/bao-cao-danh-gia'))).toBe('/thuc-tap/bao-cao-danh-gia');
  expect(readRoute('/thuc-tap/dataflow', '?caseId=foreign')).toEqual({ kind: 'not-found' });

  const me: Me = { userId: 'synthetic', email: 'synthetic@example.invalid', displayName: 'Mẫu', memberships: [] };
  const student: Grant = {
    role: 'STUDENT', organizationId: 'demo-school',
    permissions: ['student_profile:self:read', 't3:workspace:read'],
  };
  if (route.kind !== 'workspace') throw new Error('Expected an authenticated workspace route');
  const allowed = (grants: Grant[]) =>
    entryScreens(me, grants, route).some(item => item.id === route.screen);
  expect(allowed([student])).toBe(true);
  expect(allowed([])).toBe(false);
  expect(allowed([{ ...student, permissions: ['student_profile:self:read'] }])).toBe(false);
  expect(allowed([{ ...student, role: 'ENTERPRISE' }])).toBe(false);
});

test('DataFlow renders four states with labeled controls and no report write form', () => {
  // Shared UI imports styles. Bundle the SSR entry the same way Vite handles those imports.
  const { outputFiles } = buildSync({
    stdin: {
      resolveDir: process.cwd(),
      contents: [
        "import { createElement } from 'react';",
        "import { renderToStaticMarkup } from 'react-dom/server';",
        "import { DataflowPage } from './src/modules/dataflow/DataflowPage';",
        'export function render(initialState) {',
        '  return renderToStaticMarkup(createElement(DataflowPage, { initialState }));',
        '}',
      ].join('\n'),
    },
    platform: 'node',
    packages: 'external',
    format: 'cjs',
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    bundle: true,
    write: false,
  });
  const isolatedModule = { exports: {} };
  const loadBundle = new Function('module', 'exports', 'require', outputFiles[0].text);
  loadBundle(isolatedModule, isolatedModule.exports, createRequire(import.meta.url));
  const { render } = isolatedModule.exports as { render: (state: string) => string };
  for (const [state, label] of [
    ['synthetic', 'Chưa xác minh'],
    ['empty', 'Chưa có minh chứng cho tuần này'],
    ['error', 'Không đọc được minh chứng'],
    ['loading', 'Đang tải danh sách minh chứng mẫu'],
  ] as const) {
    const html = render(state);
    expect(html).toContain('SYNTHETIC');
    expect(html).toContain(label);
    expect(html).toContain('Trạng thái mô phỏng');
    expect(html).toMatch(/<label for="[^"]+">Trạng thái mô phỏng/);
    expect(html).not.toContain('<form');
  }
});

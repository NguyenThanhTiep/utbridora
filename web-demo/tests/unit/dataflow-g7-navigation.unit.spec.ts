import { test, expect } from '@playwright/test';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { readRoute, view } from '../../src/routing/routes';

test('DataFlow and the existing internship entry have independent active states without changing screen authority', () => {
  const built = buildSync({ stdin: { resolveDir: process.cwd(), contents:
    "export { nodeActive } from './src/navigation/WorkspaceNavigation';" },
    platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic', loader: { '.css': 'empty' }, bundle: true, write: false });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', built.outputFiles[0].text)(module, module.exports, createRequire(import.meta.url));
  const { nodeActive } = module.exports as { nodeActive: (node: unknown, route: unknown) => boolean };
  const native = view('student-internship'), dataflow = readRoute('/thuc-tap/dataflow');
  const node = (route: unknown) => ({ screen: 'student-internship', route });
  expect(nodeActive(node(native), native)).toBe(true);
  expect(nodeActive(node(dataflow), dataflow)).toBe(true);
  expect(nodeActive(node(native), dataflow)).toBe(false);
  expect(nodeActive(node(dataflow), native)).toBe(false);
  expect(nodeActive(node(dataflow), view('student-reports'))).toBe(false);
});

import { expect, test } from '@playwright/test';
import { describePublication } from '../../src/modules/cooperation/proposals/publicationState';

test('describes unpublished, scheduled, active and closed publication windows clearly', () => {
  const now = Date.parse('2026-12-02T10:00:00Z');

  const unpublished = describePublication({ cooperationId: 'c1', publishedAt: null, closedAt: null, version: 1 }, now);
  expect(unpublished.phase).toBe('unpublished');
  expect(unpublished.configured).toBe(false);
  expect(unpublished.badge).toBe('Chưa công bố');

  const invalidRange = describePublication({
    cooperationId: 'c1',
    publishedAt: '2026-12-10T10:00:00Z',
    closedAt: '2026-12-05T10:00:00Z',
    version: 1,
  }, now);
  expect(invalidRange.phase).toBe('unpublished');
  expect(invalidRange.configured).toBe(false);

  const scheduled = describePublication({
    cooperationId: 'c1',
    publishedAt: '2026-12-03T10:00:00Z',
    closedAt: '2026-12-10T10:00:00Z',
    version: 2,
  }, now);
  expect(scheduled.phase).toBe('scheduled');
  expect(scheduled.configured).toBe(true);
  expect(scheduled.badge).toBe('Sắp mở công bố');

  const active = describePublication({
    cooperationId: 'c1',
    publishedAt: '2026-12-01T10:00:00Z',
    closedAt: '2026-12-10T10:00:00Z',
    version: 3,
  }, now);
  expect(active.phase).toBe('active');
  expect(active.configured).toBe(true);
  expect(active.badge).toBe('Đang công bố');

  const closed = describePublication({
    cooperationId: 'c1',
    publishedAt: '2026-11-20T10:00:00Z',
    closedAt: '2026-12-01T10:00:00Z',
    version: 4,
  }, now);
  expect(closed.phase).toBe('closed');
  expect(closed.configured).toBe(true);
  expect(closed.badge).toBe('Đã hết hạn công bố');
});

import { expect, test } from '@playwright/test';
import { screenDestination } from '../../src/navigation/transitions';
import { readRoute, routeHref, view } from '../../src/routing/routes';

const id = '77777777-7777-4777-8777-777777777777';
for (const focus of ['assignment', 'meeting', 'case', 'result'] as const) {
  test('repeated same-screen navigation preserves notification focus and ID: ' + focus, () => {
    const route = view('internship', { section: 'overview', notificationFocus: focus, notificationFocusId: id });
    const before = routeHref(route);
    const first = screenDestination(route, 'internship');
    expect(first).not.toBeNull();
    const second = screenDestination(first!, 'internship');
    expect(second).toMatchObject({ notificationFocus: focus, notificationFocusId: id });
    expect(routeHref(second!)).toBe(before);
    const url = new URL(routeHref(second!), 'https://fixture.invalid');
    expect(readRoute(url.pathname, url.search, url.hash)).toMatchObject({ notificationFocus: focus, notificationFocusId: id });
    expect(route).toMatchObject({ notificationFocus: focus, notificationFocusId: id });
  });
}
test('a different-screen menu jump clears notification context without mutating the current route', () => {
  const route = view('internship', { notificationFocus: 'case', notificationFocusId: id });
  const next = screenDestination(route, 'account');
  expect(next?.screen).toBe('account');
  expect(next?.notificationFocus).toBeUndefined();
  expect(next?.notificationFocusId).toBeUndefined();
  expect(route.notificationFocusId).toBe(id);
});
test('same-screen canonicalization still discards malformed notification identifiers', () => {
  const route = view('internship', { notificationFocus: 'assignment', notificationFocusId: 'invalid-id' });
  const next = screenDestination(route, 'internship');
  expect(next).not.toBeNull();
  expect(next?.notificationFocus).toBeUndefined();
  expect(next?.notificationFocusId).toBeUndefined();
});

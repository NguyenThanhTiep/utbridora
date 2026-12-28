import {test,expect} from '@playwright/test';
import {readRoute,routeHref} from '../../src/routing/routes';
const id='00000000-0000-4000-8000-000000000003';
test('G4C-D: notification route retains exact case and Monday across canonicalization',()=>{
  const route=readRoute('/thuc-tap/bao-cao-danh-gia','','#case='+id+'&weekStart=2026-12-21');
  expect(route).toMatchObject({kind:'workspace',screen:'student-reports',notificationFocus:'case',notificationFocusId:id,weekStart:'2026-12-21'});
  expect(routeHref(route)).toBe('/thuc-tap/bao-cao-danh-gia#case='+id+'&weekStart=2026-12-21');
});
test('G4C-D: older case-only links still roundtrip',()=>{const route=readRoute('/thuc-tap/bao-cao-danh-gia','','#case='+id);expect(routeHref(route)).toBe('/thuc-tap/bao-cao-danh-gia#case='+id);});
test('G4C-D: a date is never accepted as a generic redirect or task scope',()=>{const route=readRoute('/thuc-tap/nhiem-vu','','#case='+id+'&weekStart=2026-12-21');expect(route).not.toHaveProperty('weekStart');});
test('G4C-C16: non-Monday and impossible civil dates cannot be applied through a route',()=>{for(const week of ['2026-12-22','2026-02-30','malformed'])expect(readRoute('/thuc-tap/bao-cao-danh-gia','','#case='+id+'&weekStart='+week)).not.toHaveProperty('weekStart');});

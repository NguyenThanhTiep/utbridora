import {test,expect} from '@playwright/test';
import {civilAdd,phaseDates,roadmapError,vietnamInstant} from '../../src/modules/internship/pages/taskPlanning';
for(const weeks of [2,8,12])test(`${weeks} weeks within term and placement`,()=>{
  expect(roadmapError('2027-01-01',weeks,{startDate:'2027-01-01',endDate:'2027-06-01'})).toBe('');
});
for(const weeks of [1,13,2.5])test(`${weeks} weeks rejected without clipping`,()=>{
  expect(roadmapError('2027-01-01',weeks,{startDate:'2027-01-01',endDate:'2027-06-01'})).toContain('2 đến 12');
});
test('civil inclusive dates cross year and leap month',()=>{
  expect(civilAdd('2026-12-25',13)).toBe('2027-01-07');expect(civilAdd('2028-02-25',13)).toBe('2028-03-09');
  expect(civilAdd('2027-02-30',1)).toBe('');
});
test('phase details cover only selected interval',()=>{
  expect(phaseDates('2027-01-01',{name:'Test',goal:'Test',fromWeek:3,toWeek:4,deliverable:'Test',criteria:'Test'})).toEqual({phaseStart:'2027-01-15',phaseEnd:'2027-01-28'});
});
test('placement window and Vietnam instant are explicit',()=>{
  expect(roadmapError('2027-01-01',12,{startDate:'2027-01-01',endDate:'2027-02-01'})).toContain('thời gian thực tập');
  expect(vietnamInstant('2027-01-01T17:00')).toBe('2027-01-01T10:00:00.000Z');
});

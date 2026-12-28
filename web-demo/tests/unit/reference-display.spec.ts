import {test,expect} from '@playwright/test';
import {formatGroupTitle} from '../../src/modules/internship/displayLabels';
import {myInternshipCaseLabel,type MyInternshipCase} from '../../src/modules/student/my-cases';
import {screeningContext,screeningLabel,screeningDateTime} from '../../src/modules/screening/screeningLabels';
import {academicTermScopeLabel} from '../../src/ui/academicTerms';
test('cooperation suffix is not described as a named internship cohort',()=>{
  const label='Doanh nghiệp A · Đại học Cần Thơ · Đợt 3f8c88de';
  expect(screeningLabel(label)).toBe('Doanh nghiệp A · Đại học Cần Thơ · Hợp tác #3F8C88DE');
  expect(screeningContext(label)).toMatchObject({school:'Đại học Cần Thơ',reference:'3F8C88DE'});
  expect(screeningLabel(label,{title:'Thực tập kiểm soát chất lượng',school:'Đại học Cần Thơ',enterprise:'Doanh nghiệp A',period:'01/01/2027 – 01/04/2027'})).toContain('Thực tập kiểm soát chất lượng · Đại học Cần Thơ');
});
test('a real descriptive label is preserved and missing names are not fabricated',()=>{
  expect(screeningLabel('Tuyển thực tập xây dựng C14')).toBe('Tuyển thực tập xây dựng C14');
  expect(screeningLabel(undefined)).toBe('Kế hoạch tuyển chọn');
});
test('group name does not change with list order or page position',()=>{
  const group={code:'G-12345678-1234-1234-1234-123456789012'};
  expect(formatGroupTitle(group,1)).toBe(formatGroupTitle(group,9));
  expect(formatGroupTitle(group,1)).toBe('Nhóm chưa đặt tên · G-123456');
  expect(formatGroupTitle({...group,name:'Nhóm Quan trắc'},99)).toBe('Nhóm Quan trắc');
});
test('readable legacy codes and stable demo group numbers remain available',()=>{
  expect(formatGroupTitle({code:'Tổ kiểm nghiệm mẫu'})).toBe('Tổ kiểm nghiệm mẫu');
  expect(formatGroupTitle({code:'utb-synth-20261128-v1-ENV-3'},1)).toBe('Nhóm 3');
});
test('student result picker uses authorized company and term rather than an ordinal name',()=>{
  const item={caseId:'11111111-1111-4111-8111-111111abcdef',enterpriseName:'Công ty Kiểm nghiệm',termCode:'2026-2027-HK1',state:'IN_PROGRESS'} as MyInternshipCase;
  expect(myInternshipCaseLabel(item,item.caseId)).toContain('Công ty Kiểm nghiệm');
  expect(myInternshipCaseLabel(item,item.caseId)).toContain('Học kỳ 1');
  expect(myInternshipCaseLabel(item,item.caseId)).toContain('Đang thực tập');
  expect(myInternshipCaseLabel(undefined,item.caseId)).toBe('Hồ sơ đã xác minh #ABCDEF');
});
test('readable custom term names survive scope labels without inventing a semester',()=>{
  expect(academicTermScopeLabel('Đợt thực tập doanh nghiệp hè 2027')).toBe('Đợt thực tập doanh nghiệp hè 2027');
  expect(academicTermScopeLabel('11111111-1111-4111-8111-111111111111')).toBe('Kỳ thực tập');
});

test('SC timestamp display crosses midnight in Vietnam without altering the Instant',()=>{const instant='2027-01-31T23:30:41.123Z';expect(screeningDateTime(instant)).toBe('01/02/2027 · 06:30:41 (giờ Việt Nam)');expect(instant).toBe('2027-01-31T23:30:41.123Z');});

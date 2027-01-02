import type { ApiFieldError } from '../../../api';
import type { Demand, DemandInput, SkillCriterion } from '../types';
export type SkillRow = { id: string; skillCode: string; minLevel: string; minYearsPractice: string };
export type FormData = {
  schoolOrgId: string; termId: string; title: string; quantity: string; description: string;
  location: string; benefits: string; deadline: string; majorCodes: string; startDate: string; endDate: string;
  academicCatalogVersion: string; taxonomyVersion: string; required: SkillRow[]; preferred: SkillRow[];
};
export const skillRow = (skill?: SkillCriterion): SkillRow => ({ id: crypto.randomUUID(), skillCode: skill?.skillCode || '',
  minLevel: skill?.minLevel?.toString() || '', minYearsPractice: skill?.minYearsPractice?.toString() || '' });
export function localDateTime(value: string) {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value));
  const at=(name:string)=>parts.find(p=>p.type===name)?.value||'';
  return `${at('year')}-${at('month')}-${at('day')}T${at('hour')}:${at('minute')}:${at('second')}`;
}
export function initialForm(existing: Demand | null): FormData {
  const data = existing?.data;
  return { schoolOrgId: data?.schoolOrgId || '', termId: data?.termId || '', title: data?.title || '', quantity: data?.quantity.toString() || '1',
    description: data?.description || '', location: data?.location || '', benefits: data?.benefits || '',
    deadline: data ? localDateTime(data.deadline) : '', majorCodes: data?.required.majorCodes.join(', ') || '',
    startDate: data?.required.dateRange.startDate || '', endDate: data?.required.dateRange.endDate || '',
    academicCatalogVersion: data?.academicCatalogVersion || '', taxonomyVersion: data?.taxonomyVersion || '',
    required: data?.required.skills.map(skillRow) || [], preferred: data?.preferred.map(skillRow) || [] };
}
export function validateDemandForm(form: FormData): ApiFieldError[] {
  const errors: ApiFieldError[] = [];
  if (!form.schoolOrgId.trim()) errors.push({ field: 'schoolOrgId', code: 'REQUIRED', message: 'Chọn trường nhận nhu cầu.' });
  if (!form.termId.trim()) errors.push({ field: 'termId', code: 'REQUIRED', message: 'Chọn kỳ thực tập.' });
  if (!form.academicCatalogVersion.trim()) errors.push({ field: 'academicCatalogVersion', code: 'REQUIRED', message: 'Chọn phiên bản danh mục học vụ.' });
  if (!form.taxonomyVersion.trim()) errors.push({ field: 'taxonomyVersion', code: 'REQUIRED', message: 'Chọn phiên bản danh mục kỹ năng.' });
  if (!form.title.trim()) errors.push({ field: 'title', code: 'REQUIRED', message: 'Nhập tên nhu cầu (không chỉ có khoảng trắng).' });
  if (!form.description.trim()) errors.push({ field: 'description', code: 'REQUIRED', message: 'Nhập mô tả công việc.' });
  const qty = Number(form.quantity);
  if (!form.quantity.trim() || !Number.isInteger(qty) || qty < 1 || qty > 5000) {
    errors.push({ field: 'quantity', code: 'INVALID_VALUE', message: 'Nhập số lượng vị trí nguyên từ 1 đến 5.000.' });
  }
  if (!form.deadline.trim() || Number.isNaN(new Date(form.deadline).getTime())) {
    errors.push({ field: 'deadline', code: 'REQUIRED', message: 'Chọn hạn tuyển hợp lệ.' });
  }
  if (!form.startDate.trim()) {
    errors.push({ field: 'required.dateRange.startDate', code: 'REQUIRED', message: 'Chọn ngày bắt đầu thực tập.' });
  }
  if (!form.endDate.trim()) {
    errors.push({ field: 'required.dateRange.endDate', code: 'REQUIRED', message: 'Chọn ngày kết thúc thực tập.' });
  } else if (form.startDate.trim() && form.endDate < form.startDate) {
    errors.push({ field: 'required.dateRange.endDate', code: 'INVALID_RANGE', message: 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.' });
  }
  const requiredCodes = form.required.map(row => row.skillCode.trim());
  const preferredCodes = form.preferred.map(row => row.skillCode.trim());
  const allCodes = [...requiredCodes, ...preferredCodes];
  if (requiredCodes.some(code => !code)) {
    errors.push({ field: 'required.skills', code: 'REQUIRED', message: 'Mã kỹ năng bắt buộc không được để trống.' });
  }
  if (preferredCodes.some(code => !code)) {
    errors.push({ field: 'preferred', code: 'REQUIRED', message: 'Mã kỹ năng ưu tiên không được để trống.' });
  }
  if (allCodes.every(Boolean) && new Set(allCodes).size !== allCodes.length) {
    errors.push({ field: 'required.skills', code: 'DUPLICATE_SKILL', message: 'Mỗi mã kỹ năng chỉ xuất hiện một lần trong cả phần Bắt buộc và Ưu tiên.' });
  }
  return errors;
}
export function demandInput(form: FormData, existing: Demand | null): DemandInput {
  const toSkills = (rows: SkillRow[]) => rows.map(row => ({ skillCode: row.skillCode.trim(),
    minLevel: row.minLevel === '' ? null : Number(row.minLevel),
    minYearsPractice: row.minYearsPractice === '' ? null : Number(row.minYearsPractice) }));
  const required = toSkills(form.required), preferred = toSkills(form.preferred);
  const codes = [...required, ...preferred].map(skill => skill.skillCode);
  if (!form.schoolOrgId || !form.termId) throw new Error('Chọn trường và kỳ thực tập trước khi lưu bản nháp.');
  if (codes.some(code => !code)) throw new Error('Mã kỹ năng không được để trống hoặc chỉ có khoảng trắng.');
  if (new Set(codes).size !== codes.length) throw new Error('Mỗi mã kỹ năng chỉ xuất hiện một lần trong cả phần Bắt buộc và Ưu tiên.');
  if (form.endDate < form.startDate) throw new Error('Ngày kết thúc thực tập phải bằng hoặc sau ngày bắt đầu.');
  if (!form.title.trim() || !form.description.trim()) throw new Error('Tên nhu cầu và mô tả không được chỉ có khoảng trắng.');
  if (!form.academicCatalogVersion.trim() || !form.taxonomyVersion.trim()) throw new Error('Chọn danh mục ngành của trường và danh mục kỹ năng trước khi lưu.');
  return { schoolOrgId: form.schoolOrgId.trim(), termId: form.termId.trim(), title: form.title.trim(), quantity: Number(form.quantity),
    description: form.description.trim(), location: form.location.trim() || null, benefits: form.benefits.trim() || null,
    deadline: existing && form.deadline === localDateTime(existing.data.deadline) ? existing.data.deadline : new Date(form.deadline+'+07:00').toISOString(),
    required: { majorCodes: form.majorCodes.split(/[,;]+/).map(code => code.trim()).filter(Boolean), skills: required,
      dateRange: { startDate: form.startDate, endDate: form.endDate } }, preferred,
    academicCatalogVersion: form.academicCatalogVersion.trim(), taxonomyVersion: form.taxonomyVersion.trim() };
}

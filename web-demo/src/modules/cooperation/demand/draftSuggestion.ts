import { api } from '../../../api';
import { academicTermDisplay } from '../../../ui/academicTerms';
import { readDemandMajors, type MajorOption } from '../referenceNames';
import { readDemandAcademic, readDemandTerms, type DemandSchool } from './DemandReferenceFields';
import type { FormData } from './form';
import { readSkillCatalog, type CatalogSkill } from './skillCatalog';

export const draftFields = {
  title: 'Tên nhu cầu', quantity: 'Số lượng vị trí', location: 'Địa điểm', description: 'Mô tả công việc',
  benefits: 'Quyền lợi', startDate: 'Ngày bắt đầu thực tập', endDate: 'Ngày kết thúc thực tập', deadline: 'Hạn tuyển',
} as const;

export type DraftField = keyof typeof draftFields;
export type DraftSuggestion = {
  fields: Partial<Record<DraftField, string>>;
  skills: { name: string; code: string; group: 'required' | 'preferred'; version: string; minLevel: number | null; minYearsPractice: number | null }[];
  majorNames: string[];
  unresolved: string[];
};

export type DraftScope = {
  school: DemandSchool;
  term?: { termId: string; label: string };
  academicVersion?: string;
  majors: MajorOption[];
};

export type AiSkillHint = {
  name: string;
  minLevel?: number | null;
  minYearsPractice?: number | null;
};

export type AiDemandDraft = {
  title?: string;
  description?: string;
  benefits?: string;
  quantity?: number | null;
  location?: string;
  startDate?: string;
  endDate?: string;
  deadline?: string;
  requiredSkills?: AiSkillHint[];
  preferredSkills?: AiSkillHint[];
  majorNames?: string[];
};

export function previewDemandWithAi(organizationId: string, description: string, signal: AbortSignal) {
  return api<AiDemandDraft | undefined>('/enterprise/demands/ai-preview', {
    method: 'POST',
    headers: { 'X-Organization-Id': organizationId },
    body: JSON.stringify({ description: description.trim() }),
    signal,
  });
}

const fold = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();

export async function suggestDraftScope(org: string, source: string, fields: DraftSuggestion['fields'],
    form: Pick<FormData, 'schoolOrgId' | 'termId'>, schools: DemandSchool[], signal: AbortSignal): Promise<DraftScope | undefined> {
  if (form.termId) return undefined;
  const text = fold(source).replace(/[–—]/gu, '-');
  const namedSchools = schools.filter(school => text.includes(fold(school.name)));
  const school = form.schoolOrgId ? schools.find(item => item.schoolOrgId === form.schoolOrgId)
    : namedSchools.length === 1 ? namedSchools[0] : undefined;
  if (!school || (namedSchools.length > 0 && !namedSchools.includes(school))) return undefined;

  const scope: DraftScope = { school, majors: [] };
  const terms = await readDemandTerms(org, school.schoolOrgId, signal).catch(error => {
    if (signal.aborted) throw error;
    return [];
  });
  const termText = /\b(?:ky(?: thuc tap)?|nam hoc)\s+(\d{4})\s*-\s*(\d{4})\b/u.exec(text);
  const namedTerms = terms.filter(term => text.includes(fold(term.termCode).replace(/[–—]/gu, '-'))
    || text.includes(fold(academicTermDisplay(term).name).replace(/[–—]/gu, '-')));
  const fitsDates = (term: (typeof terms)[number]) =>
    !!(fields.startDate && fields.endDate && fields.startDate >= term.startDate && fields.endDate <= term.endDate);
  const candidates = namedTerms.length > 0 ? namedTerms.filter(term => !fields.startDate || !fields.endDate || fitsDates(term)) : terms.filter(term => {
    return termText
      ? term.startDate.startsWith(termText[1]) && term.endDate.startsWith(termText[2]) && (!(fields.startDate && fields.endDate) || fitsDates(term))
      : fitsDates(term);
  });
  if (candidates.length !== 1) return scope;
  const term = candidates[0];
  scope.term = { termId: term.termId, label: academicTermDisplay(term).name };
  const [academic, majors] = await Promise.allSettled([
    readDemandAcademic(org, school.schoolOrgId, term.termId, signal),
    readDemandMajors(org, school.schoolOrgId, term.termId, signal),
  ]);
  if (academic.status === 'fulfilled' && academic.value.schoolOrgId === school.schoolOrgId && academic.value.termId === term.termId) {
    scope.academicVersion = academic.value.academicCatalogVersion;
    if (majors.status === 'fulfilled' && Array.isArray(majors.value)) {
      scope.majors = majors.value.filter(major => !major.status || major.status === 'ACTIVE');
    }
  }
  return scope;
}

export function matchDraftMajor(value: string, options: MajorOption[]) {
  const reference = /^(.*?)\s*\(([a-z\d_-]+)\)$/iu.exec(value);
  const name = fold(reference?.[1] || value);
  const matches = options.filter(option => reference ? fold(option.code) === fold(reference[2]) && fold(option.name) === name
    : fold(option.name) === name || fold(option.code) === name);
  return matches.length === 1 ? matches[0] : undefined;
}

function dateValue(input: string, withTime = false) {
  const match = /^(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))(?:[ T](\d{2}):(\d{2}))?$/.exec(input.trim());
  if (!match || withTime !== !!match[7]) return '';
  const [, year, month, day, localDay, localMonth, localYear, hour, minute] = match;
  const dayString = `${year || localYear}-${(month || localMonth).padStart(2, '0')}-${(day || localDay).padStart(2, '0')}`;
  const date = new Date(dayString + 'T00:00:00Z');
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dayString || Number(hour) > 23 || Number(minute) > 59) return '';
  return withTime ? `${dayString}T${hour}:${minute}` : dayString;
}

const listSeparator = /(?<!\d),|,(?!\d)|;|\s+(?:và|va)\s+/iu;
const practiceYears = /\s+(?:tối thiểu\s+)?(\d+(?:[.,]\d+)?)\s+năm(?:\s+thực hành)?$/iu;

function skillCriteria(value: string) {
  return value.split(listSeparator).flatMap(item => {
    const text = item.trim().replace(/[.!?]$/u, '').replace(/^(?:biết|biet)\s+/iu, '');
    const years = practiceYears.exec(text);
    const ranked = years ? text.slice(0, years.index) : text;
    const level = /\s+(?:ở\s+)?(?:cấp(?:\s+độ)?|mức|cap(?:\s+do)?|muc)\s+(\d+)(?:\s*\/\s*(\d+))?$/iu.exec(ranked);
    const name = (level ? ranked.slice(0, level.index) : ranked).trim();
    const score = Number(level?.[1]);
    const minLevel = score >= 1 && score <= 5 && (!level?.[2] || level[2] === '5') ? score : null;
    const count = Number(years?.[1].replace(',', '.'));
    const minYearsPractice = count >= 0 && count <= 50 && Number.isInteger(count * 4) ? count : null;
    return name && name.length <= 80 ? [{ name, minLevel, minYearsPractice }] : [];
  });
}

const writtenDate = String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\b`;
const writtenTime = String.raw`(\d{1,2}[:h]\d{2})`;
const deadline = String.raw`\b(?:hạn tuyển|hạn nộp hồ sơ|nhận hồ sơ đến)\s*(?:là\s+|:\s*)?`;
const deadlineTimeFirst = new RegExp(String.raw`${deadline}(?:lúc\s+)?${writtenTime}\s+(?:ngày\s+)?(${writtenDate})`, 'iu');
const deadlineDateFirst = new RegExp(String.raw`${deadline}(?:ngày\s+)?(${writtenDate})(?:\s+lúc)?[ T]+${writtenTime}\b`, 'iu');
const internshipRange = new RegExp(String.raw`\b(?:thời gian\s+)?thực tập\s+từ\s+(?:ngày\s+)?(${writtenDate})\s+(?:đến|tới|[-–])\s+(?:ngày\s+)?(${writtenDate})`, 'iu');
const asTime = (value: string) => value.toLowerCase().replace('h', ':').padStart(5, '0');
const recruiting = /^(?:(?:cần tuyển(?: dụng)?|tuyển(?: dụng)?|cần tìm|can tuyen|tuyen)\s+)(\d+)\s+(?:vị trí\s+)?/iu;

export async function suggestDemandDraft(source: string, signal: AbortSignal): Promise<DraftSuggestion> {
  const labels = new Map<string, string>();
  for (const line of source.split(/\r?\n|;\s*(?=[^:;.!?]{1,35}:)|(?<=[.!?])\s+(?=[^:;.!?]{1,35}:)/u)) {
    const field = /^([^:]{1,35}):\s*(.+)$/u.exec(line.trim());
    if (field) labels.set(fold(field[1]), field[2].trim());
  }
  const read = (...names: string[]) => names.map(name => labels.get(name)).find(Boolean) || '';
  const sentences = source.split(/\r?\n|(?<=[.!?])\s+/u).map(sentence => sentence.trim());
  const headline = sentences.find(sentence => recruiting.test(sentence)) || '';
  const natural = recruiting.exec(headline);
  const position = natural && /^(.+?)(?=\s+(?:tại|tai|ở|biết|biet|bắt buộc|ưu tiên|uu tien)\s|[,;.!?]|$)/iu.exec(headline.slice(natural[0].length))?.[1];
  const location = /\s(?:tại|tai|ở)\s+(.+?)(?=[,;.!?]|\s+(?:(?:và|va)\s+)?(?:biết|biet|bắt buộc|ưu tiên|uu tien)\s|$)/iu.exec(headline)?.[1];
  const skillSentence = sentences.find(sentence => /^(?:bắt buộc|bat buoc|ưu tiên|uu tien)\s+/iu.test(sentence)) || '';
  const skillText = skillSentence || headline;
  const knownRequired = /(?:^|\s)(?:biết|biet|bắt buộc|bat buoc)\s+(.+?)(?=[;!?]|,?\s+(?:(?:và|va)\s+)?(?:ưu tiên|uu tien)\s|$)/iu.exec(skillText)?.[1];
  const knownPreferred = /(?:^|\s)(?:ưu tiên|uu tien)\s+(.+?)(?=[;!?]|$)/iu.exec(skillText)?.[1];
  const majorText = read('nganh', 'nganh hoc', 'nganh hoc ap dung')
    || /\b(?:sinh viên\s+ngành|ngành học áp dụng|ngành)\s+([^.!?;]+?)(?=\s+của\s+|,\s*(?:kỳ|trường)|[.!?;]|$)/iu.exec(source)?.[1] || '';
  const majorNames = majorText.replace(/[.!?]$/u, '').split(listSeparator).map(name => name.trim()).filter(Boolean).slice(0, 12);
  const work = sentences.find(sentence => /^(?:công việc gồm|nhiệm vụ(?: chính)? gồm|sinh viên sẽ)\s+/iu.test(sentence));
  const benefits = sentences.find(sentence => /^(?:thực tập sinh được|quyền lợi là|có hỗ trợ|được hỗ trợ)\s+/iu.test(sentence));
  const timeFirst = deadlineTimeFirst.exec(source);
  const dateFirst = deadlineDateFirst.exec(source);
  const range = internshipRange.exec(source);
  const role = read('ten nhu cau', 'vi tri', 'ten vi tri') || position || '';
  const quantity = read('chi tieu', 'so luong', 'so luong vi tri') || natural?.[1] || '';
  const fields: DraftSuggestion['fields'] = {
    title: role && (role[0].toLocaleUpperCase('vi') + role.slice(1)).slice(0, 200),
    quantity: /^\d{1,4}$/u.test(quantity) && Number(quantity) >= 1 && Number(quantity) <= 5000 ? String(Number(quantity)) : '',
    location: (read('dia diem', 'dia diem lam viec') || location || '').trim().slice(0, 500),
    description: (read('mo ta cong viec', 'mo ta', 'cong viec') || work || headline).slice(0, 10000),
    benefits: (read('quyen loi') || benefits || '').slice(0, 2000),
    startDate: dateValue(read('ngay bat dau', 'ngay bat dau thuc tap', 'bat dau') || range?.[1] || ''),
    endDate: dateValue(read('ngay ket thuc', 'ngay ket thuc thuc tap', 'ket thuc') || range?.[2] || ''),
    deadline: dateValue(read('han tuyen', 'han nop ho so'), true)
      || dateValue(timeFirst ? `${timeFirst[2]} ${asTime(timeFirst[1])}` : dateFirst ? `${dateFirst[1]} ${asTime(dateFirst[2])}` : '', true),
  };
  const requested = new Map<string, { name: string; group: 'required' | 'preferred'; minLevel: number | null; minYearsPractice: number | null }>();
  const levels = new Map(skillCriteria(read('muc ky nang mong muon', 'cap do ky nang')).map(skill => [fold(skill.name), skill.minLevel]));
  const experience = sentences.find(sentence => /^số năm (?:thực hành )?tối thiểu\s*:/iu.test(sentence));
  const years = new Map(skillCriteria(experience?.slice(experience.indexOf(':') + 1) || '').map(skill => [fold(skill.name), skill.minYearsPractice]));
  for (const group of ['required', 'preferred'] as const) {
    const text = group === 'required' ? read('bat buoc', 'ky nang bat buoc') || knownRequired : read('uu tien', 'ky nang uu tien') || knownPreferred;
    for (const skill of skillCriteria(text || '').slice(0, 8)) {
      const term = fold(skill.name);
      if (!requested.has(term)) requested.set(term, {
        ...skill, group, minLevel: skill.minLevel ?? levels.get(term) ?? null, minYearsPractice: skill.minYearsPractice ?? years.get(term) ?? null,
      });
    }
  }

  const resolved = await resolveRequestedSkills([...requested], signal);
  return {
    fields, majorNames, skills: resolved.skills, unresolved: resolved.unresolved,
  };
}

type RequestedSkill = { name: string; group: 'required' | 'preferred'; minLevel: number | null; minYearsPractice: number | null };

async function resolveRequestedSkills(entries: [string, RequestedSkill][], signal: AbortSignal) {
  const matches = await Promise.all(entries.map(async ([term, item]) => {
    try {
      const catalog = await readSkillCatalog(item.name, 0, signal);
      const candidates = catalog.skills.content.filter((skill: CatalogSkill) => skill.status === 'ACTIVE'
        && (fold(skill.name) === term || fold(skill.skillCode) === term));
      if (candidates.length === 1 && catalog.taxonomyVersion) {
        return { ...item, name: candidates[0].name, code: candidates[0].skillCode, version: catalog.taxonomyVersion };
      }
    } catch (error) {
      if (signal.aborted) throw error;
    }
    return item.name;
  }));
  return {
    skills: matches.filter(item => typeof item !== 'string'),
    unresolved: matches.filter(item => typeof item === 'string'),
  };
}

function normalizeAiLevel(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
}

function normalizeAiYears(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 50 && Number.isInteger(value * 4) ? value : null;
}

export async function mergeAiDemandDraft(draft: DraftSuggestion, ai: AiDemandDraft | undefined, signal: AbortSignal): Promise<DraftSuggestion> {
  if (!ai) return draft;
  const aiQuantity = typeof ai.quantity === 'number' && Number.isInteger(ai.quantity) && ai.quantity >= 1 && ai.quantity <= 5000
    ? String(ai.quantity) : '';
  const aiStart = dateValue(ai.startDate || '');
  const aiEnd = dateValue(ai.endDate || '');
  const fields: DraftSuggestion['fields'] = {
    ...draft.fields,
    title: ai.title?.trim().slice(0, 200) || draft.fields.title,
    description: ai.description?.trim().slice(0, 10000) || draft.fields.description,
    benefits: ai.benefits?.trim().slice(0, 2000) || draft.fields.benefits,
    quantity: draft.fields.quantity || aiQuantity,
    location: draft.fields.location || (ai.location?.trim().slice(0, 500) || ''),
    startDate: draft.fields.startDate || aiStart,
    endDate: draft.fields.endDate || (aiEnd && (!aiStart || aiEnd >= aiStart) ? aiEnd : ''),
    deadline: draft.fields.deadline || dateValue(ai.deadline || '', true),
  };

  const mergedMajors = [...draft.majorNames];
  const seenMajors = new Set(mergedMajors.map(fold));
  for (const name of ai.majorNames || []) {
    const clean = name.trim();
    const key = fold(clean);
    if (clean && !seenMajors.has(key) && mergedMajors.length < 12) {
      seenMajors.add(key);
      mergedMajors.push(clean);
    }
  }

  const mergedSkills = draft.skills.map(skill => ({ ...skill }));
  const skillByTerm = new Map<string, (typeof mergedSkills)[number]>();
  const usedCodes = new Set<string>();
  for (const skill of mergedSkills) {
    skillByTerm.set(fold(skill.name), skill);
    skillByTerm.set(fold(skill.code), skill);
    usedCodes.add(skill.code);
  }

  const extraRequested = new Map<string, RequestedSkill>();
  const unresolvedSet = new Set(draft.unresolved.map(fold));
  const groups: ['required' | 'preferred', AiSkillHint[] | undefined][] = [
    ['required', ai.requiredSkills],
    ['preferred', ai.preferredSkills],
  ];
  for (const [group, list] of groups) {
    for (const hint of list || []) {
      const name = hint?.name?.trim() || '';
      const term = fold(name);
      if (!name || name.length > 80) continue;
      const minLevel = normalizeAiLevel(hint.minLevel);
      const minYearsPractice = normalizeAiYears(hint.minYearsPractice);
      const existing = skillByTerm.get(term);
      if (existing) {
        if (existing.minLevel === null && minLevel !== null) existing.minLevel = minLevel;
        if (existing.minYearsPractice === null && minYearsPractice !== null) existing.minYearsPractice = minYearsPractice;
      } else if (!extraRequested.has(term) && !unresolvedSet.has(term) && extraRequested.size < 12) {
        extraRequested.set(term, { name, group, minLevel, minYearsPractice });
      }
    }
  }

  const unresolved = [...draft.unresolved];
  if (extraRequested.size > 0) {
    const resolved = await resolveRequestedSkills([...extraRequested], signal);
    for (const skill of resolved.skills) {
      if (!usedCodes.has(skill.code)) {
        usedCodes.add(skill.code);
        mergedSkills.push(skill);
      }
    }
    for (const name of resolved.unresolved) {
      const term = fold(name);
      if (!unresolvedSet.has(term)) {
        unresolvedSet.add(term);
        unresolved.push(name);
      }
    }
  }

  return { fields, majorNames: mergedMajors, skills: mergedSkills, unresolved };
}

const ownLabel = (map: Record<string, string>, key: string): string | undefined =>
  key && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;

export function resolveSkillLabel(
  skillNames: Record<string, string>,
  skillCode?: string | null,
  inlineName?: string | null,
): string {
  const code = (skillCode || '').trim();
  return ownLabel(skillNames, code) || inlineName?.trim() || code;
}

export function resolveMajorLabel(
  majorNames: Record<string, string>,
  majorCode?: string | null,
): string {
  const code = (majorCode || '').trim();
  return ownLabel(majorNames, code) || code;
}

export function formatCriterionDisplay(
  criterionCode: string,
  skillNames: Record<string, string>,
  majorNames: Record<string, string> = {},
  requiredMajorCodes: string[] = [],
  kind?: string,
): string {
  if (kind === 'MAJOR' || criterionCode === 'MAJOR') {
    const resolved = requiredMajorCodes
      .map(code => resolveMajorLabel(majorNames, code))
      .filter(Boolean);
    return resolved.length > 0 ? `Ngành ${resolved.join(', ')}` : 'Ngành học';
  }
  if (kind === 'AVAILABILITY' || criterionCode === 'AVAILABILITY') return 'Lịch thực tập';
  if (criterionCode === 'TERM') return 'Kỳ thực tập';
  const raw = criterionCode.startsWith('SKILL:') ? criterionCode.slice(6) : criterionCode;
  const trimmed = raw.trim();
  return ownLabel(skillNames, trimmed) || raw.replace(/_/g, ' ');
}

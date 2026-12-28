/** School presentation only. Entry candidates and current-scope authority stay module-owned. */
export const schoolSidebarOrder: Readonly<Record<string, readonly string[]>> = {
  overview: ['school:overview'],
  students: ['school:students', 'school-preferences'],
  partners: ['partner-discovery', 'partner-full', 'network-connections', 'school:verifications', 'school:cooperations'],
  opportunities: ['screening', 'freelance'],
  internship: ['school:matching', 'school:proposals', 'school:placements', 'assignment-management', 'internship-operations', 'school-internship-cases', 'evaluations'],
  reports: ['school:reports'],
};

export const schoolAccountSections = [
  {id: 'school-organization', label: 'Tổ chức và phân quyền', ids: ['organization-operations', 'partner-manage', 'delegations', 'permission-management']},
  {id: 'school-invitations', label: 'Lời mời và đăng ký', ids: ['organization-nominations', 'organization-invitations', 'onboarding', 'mentor-invitations']},
  {id: 'school-utilities', label: 'Tiện ích và hỗ trợ', ids: ['taxonomy', 'network-cases']},
] as const;

export const schoolSupplementaryIds = new Set<string>(schoolAccountSections
  .filter(section => section.id !== 'school-invitations').flatMap(section => [...section.ids]));

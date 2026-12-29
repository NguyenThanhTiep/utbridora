/** Contextual guidance only. It never interprets a 404 as proof of a hidden resource. */
export function permissionHelpArea(path: string): string {
  const route = path.split('?')[0];
  if (/^\/(screening|tuyen-chon)(\/|$)/.test(route)) return 'screening';
  if (/^\/freelance(\/|$)/.test(route)) return 'freelance';
  if (/^\/(t3|meetings|collaboration)(\/|$)/.test(route)) return 'internship';
  if (/^\/(school|school-delegations|students|matching)(\/|$)/.test(route)) return 'school';
  if (/^\/(onboarding|organization|organizations|partner|partner-directory|partner-discovery|partner-profiles|network)(\/|$)/.test(route)) return 'organization';
  if (/^\/(organization-applications|organization-mandates|organization-member-invitations|partners|partner-media|network-notifications)(\/|$)/.test(route)) return 'organization';
  return route.startsWith('/admin/') ? 'admin' : 'general';
}
export const permissionHelpHref = (path: string) => '/workspace/permissions?area=' + permissionHelpArea(path);

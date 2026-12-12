type MeetingResume = {
  userId: string;
  groupId: string;
  meetingId: string;
  scheduleVersion: number;
  pathname: string;
  recordedAt: number;
};

const key = 'utbridora:meeting-resume';
const maxAge = 9 * 60 * 60 * 1000;
const attempted = new Set<string>();

export function readMeetingResume(userId: string): MeetingResume | null {
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navigation?.type !== 'reload') return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null') as Partial<MeetingResume> | null;
    if (!saved || saved.userId !== userId || saved.pathname !== location.pathname
        || typeof saved.groupId !== 'string' || typeof saved.meetingId !== 'string'
        || !Number.isSafeInteger(saved.scheduleVersion) || typeof saved.recordedAt !== 'number'
        || Date.now() - saved.recordedAt > maxAge || attempted.has(saved.meetingId)) return null;
    return saved as MeetingResume;
  } catch { return null; }
}

export function takeMeetingResume(userId: string, groupId: string) {
  const saved = readMeetingResume(userId);
  if (saved?.groupId !== groupId) return null;
  attempted.add(saved.meetingId);
  return saved;
}

export function rememberMeeting(userId: string, groupId: string, meetingId: string, scheduleVersion: number) {
  try { sessionStorage.setItem(key, JSON.stringify({ userId, groupId, meetingId, scheduleVersion, pathname: location.pathname, recordedAt: Date.now() })); }
  catch { /* Tab storage can be unavailable. */ }
}

export function forgetMeeting(userId: string, meetingId: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null') as Partial<MeetingResume> | null;
    if (saved?.userId === userId && saved.meetingId === meetingId) sessionStorage.removeItem(key);
  } catch { /* Tab storage can be unavailable. */ }
}

import type { Command, Plan, Projection, Refresh, Revision, WorkStatus, Snapshot } from './contracts';

export const emptyPlan = (): Plan => ({ links: [], statusResolutions: [], selectionDecisions: [], acknowledgedWarnings: [] });
export const planSize = (plan: Plan) => plan.links.length + plan.statusResolutions.length + plan.selectionDecisions.length + plan.acknowledgedWarnings.length;
export const codepoints = (text: string) => [...text].length;
export function reasonError(value: string) {
  const length = codepoints(value.trim().normalize('NFC'));
  return length < 1 || length > 500 ? 'Nhập lý do từ 1 đến 500 ký tự.' : '';
}
export const statusLabel: Record<WorkStatus | Revision['state'], string> = {
  OPEN: 'Chưa bắt đầu', IN_PROGRESS: 'Đang làm', DONE: 'Hoàn thành', DRAFT: 'Bản nháp',
  SUBMITTED: 'Đã nộp', REVIEWED: 'Đã nhận xét',
};
export const coverageLabel: Record<string, string> = {
  SOURCE_SNAPSHOT_COMPLETE: 'Đã xử lý đầy đủ', MISSING: 'Chưa tiếp nhận nguồn', PARTIAL: 'Đã xử lý một phần',
  STALE: 'Có dữ liệu mới chưa xử lý đủ', UNVERIFIED: 'Chưa xác minh', RESTRICTED: 'Không còn quyền',
};
export function projectionEqual(a?: Projection | null, b?: Projection | null) {
  return !!a && !!b && a.completedWork === b.completedWork && a.difficulties === b.difficulties && a.nextPlan === b.nextPlan
    && a.evidenceFileIds.length === b.evidenceFileIds.length && a.evidenceFileIds.every((id, i) => id === b.evidenceFileIds[i]);
}
export function updateAllowed(observation: Refresh | null, delivered: Projection | null) {
  return !!observation?.current && observation.current.state === 'DRAFT' && observation.syncState === 'SYNCED'
    && observation.comparison === 'SAME_CONTENT' && observation.commitOutcome === 'COMMITTED'
    && projectionEqual(observation.current.projection, delivered);
}
export function retryBinding(command: Command, observation: Refresh | null) {
  return observation?.recovery?.commandId === command.commandId && observation.recovery.retryEligible === true
    && observation.commitOutcome === 'NOT_COMMITTED' && command.dispatchAttempt < 3 && Date.parse(command.deadline) > Date.now();
}
export function currentMonday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (key: string) => parts.find(p => p.type === key)!.value;
  const day = new Date(`${part('year')}-${part('month')}-${part('day')}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
  return day.toISOString().slice(0, 10);
}
export const isMonday = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value
  && new Date(value + 'T00:00:00Z').getUTCDay() === 1;

/** Metadata supplied by the authorized snapshot read projection, never reconstructed from raw input. */
export function drawerHistory(history: Snapshot[], target: { kind: 'WORK' | 'EVIDENCE'; id: string; workId?: string | null }) {
  return history.flatMap(snapshot => (snapshot.events ?? []).filter(event =>
    event.targetKind === target.kind && event.targetId === target.id
    || target.kind === 'EVIDENCE' && event.targetKind === 'WORK' && event.targetId === target.workId
    || target.kind === 'WORK' && event.action === 'LINK' && event.linkedWorkId === target.id
  ).map(event => ({ ...event, snapshotId: snapshot.snapshotId, snapshotVersion: snapshot.snapshotVersion })));
}

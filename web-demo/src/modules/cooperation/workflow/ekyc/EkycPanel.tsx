import { useEffect, useState } from 'react';
import { ApiError } from '../../../../api';
import { Icon } from '../../../../components';
import type { Verification } from '../types';
import { FACE_PASS_SIMILARITY, fetchEkyc, type EkycCheck, type EkycResult } from './ekycApi';
import '../tax-verification.css';
import './ekyc.css';

const headings = {
  school: { VERIFIED: 'Người nộp hồ sơ đã xác minh eKYC', FAILED: 'eKYC chưa đạt — kiểm tra người nộp hồ sơ thủ công',
    NOT_PROVIDED: 'Người nộp hồ sơ chưa xác minh eKYC', DISABLED: '' },
  enterprise: { VERIFIED: 'Đã xác minh eKYC', FAILED: 'eKYC chưa đạt — xem các mục chưa đạt bên dưới', NOT_PROVIDED: 'Chưa xác minh eKYC', DISABLED: '' },
} as const;
const stateText = { PASS: 'Đạt', FAIL: 'Chưa đạt', UNKNOWN: 'Chưa kiểm được' } as const;
const when = (value: string | null) => value ? new Date(value).toLocaleString('vi-VN') : '—';
/** yyyy-MM-dd as written on the card, dd/mm/yyyy. */
const day = (value: string | null) => value ? value.split('-').reverse().join('/') : '—';

/** Same layout as the digital-signature result: verdict, the facts kept, then one plain sentence per check. */
export function EkycResultView({ result, audience }: { result: EkycResult; audience: keyof typeof headings }) {
  const tone = result.status === 'VERIFIED' ? 'success' : result.status === 'FAILED' ? 'danger' : 'neutral';
  const inspected = result.status === 'VERIFIED' || result.status === 'FAILED';
  const failed = result.reasons.filter(reason => !reason.startsWith('Chế độ DEMO'));
  return <div className={'tax-verdict tax-tone-' + tone} role="status">
    <div className="tax-result-heading">
      <span className="tax-result-icon" aria-hidden="true"><Icon name={tone === 'success' ? 'user' : tone === 'danger' ? 'alert' : 'info'} size={19} /></span>
      <strong>{headings[audience][result.status]}</strong>
    </div>
    {result.status === 'FAILED' && failed[0] && <p className="ekyc-line"><b>Lý do:</b> {failed[0]}</p>}
    {inspected && <>
      <dl className="ekyc-facts">
        <dt>Họ tên trên CCCD</dt><dd>{result.fullName || 'Không đọc được'}</dd>
        <dt>Số CCCD</dt><dd>{result.cardLast4 ? '•••• •••• ' + result.cardLast4 : '—'}</dd>
        <dt>Ngày sinh</dt><dd>{day(result.birthDate)}</dd>
        <dt>Điểm giống khuôn mặt</dt><dd>{result.faceSimilarity === null ? '—' : `${result.faceSimilarity}/100 (đạt từ ${FACE_PASS_SIMILARITY})`}</dd>
        <dt>Lúc kiểm</dt><dd>{when(result.checkedAt)}</dd>
      </dl>
      <p className="ekyc-line ekyc-checks-title">Hệ thống đã kiểm {result.checks.length} điều:</p>
      <ul className="ekyc-checks" aria-label="Các điều eKYC đã kiểm">
        {result.checks.map((item: EkycCheck) => <li key={item.key} className={'is-' + item.state.toLowerCase()}>
          <Icon name={item.state === 'PASS' ? 'check' : item.state === 'FAIL' ? 'alert' : 'info'} size={16} />
          <span><span className="ekyc-sr-only">{stateText[item.state]}: </span>{item.label}</span>
        </li>)}
      </ul>
    </>}
    {!!result.reasons.length && <details className="tax-result-details"><summary>Ghi chú kiểm tra</summary>
      <ul>{result.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul></details>}
  </div>;
}

/** School view of the dossier: the eKYC DEMO of the person who submitted it, next to the signature result. */
export function EkycPanel({ org, record }: { org: string; record: Verification }) {
  const identity = `${org}:${record.verificationId}:${record.submissionNo}:${record.version}`;
  const [slot, setSlot] = useState<{ key: string; result: EkycResult } | null>(null);
  const [loading, setLoading] = useState(true), [denied, setDenied] = useState(false), [refresh, setRefresh] = useState(0);
  const result = slot?.key === identity ? slot.result : null;
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setDenied(false);
    fetchEkyc(org, record.verificationId, 'school', controller.signal)
      .then(value => { if (!controller.signal.aborted) setSlot({ key: identity, result: value }); })
      .catch(error => { if (!controller.signal.aborted) { setSlot(null); setDenied(error instanceof ApiError && [401, 403, 404].includes(error.status)); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [org, record.verificationId, record.submissionNo, record.version, identity, refresh]);
  if (result?.status === 'DISABLED') return null;
  return <section className="tax-assessment ekyc" aria-label="eKYC người nộp hồ sơ">
    <div className="tax-assessment-heading">
      <div><h4>Người nộp hồ sơ (eKYC)<span className="ekyc-badge">Chế độ DEMO</span></h4>
        <p className="tax-section-hint">Doanh nghiệp chụp CCCD và khuôn mặt người nộp hồ sơ để chứng minh đúng người liên hệ đã khai.</p></div>
      <button type="button" className="secondary" disabled={loading} onClick={() => setRefresh(n => n + 1)}><Icon name="refresh" size={16} />Tải lại</button>
    </div>
    {loading ? <p role="status">Đang tải kết quả eKYC…</p> : result
      ? <EkycResultView result={result} audience="school" />
      : <p role="status">{denied ? 'Không còn quyền đọc kết quả eKYC trong phạm vi này.' : 'Chưa tải được kết quả eKYC. Bấm Tải lại để thử lại.'}</p>}
    <p className="tax-review-note">eKYC DEMO chỉ để trình diễn. Quyết định xác minh hồ sơ do nhà trường thực hiện.</p>
  </section>;
}

import { useEffect, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon } from '../../../components';
import { fetchSignatureCheck, signatureTime, type SignatureCheck } from './signatureApi';
import type { Verification } from './types';
import './tax-verification.css';
import './signature-attestation.css';

const summaries = {
  school: {
    VALID: 'Đã xác thực bằng chữ ký số', INVALID: 'Phiếu ký số không hợp lệ — cần kiểm tra thủ công',
    NOT_PROVIDED: 'Chưa có phiếu ký số — mức tin cậy cơ bản (dựa trên MST và minh chứng)', DISABLED: 'Chức năng kiểm chữ ký số đang tắt',
  },
  enterprise: {
    VALID: 'Chữ ký số hợp lệ — nhà trường sẽ thấy hồ sơ "Đã xác thực bằng chữ ký số"', INVALID: 'Phiếu ký số chưa hợp lệ — xem các mục chưa đạt bên dưới',
    NOT_PROVIDED: 'Chưa có phiếu ký số trong các minh chứng đã lưu', DISABLED: 'Chức năng kiểm chữ ký số đang tắt',
  },
  registration: {
    VALID: 'Chữ ký số hợp lệ — quản trị viên sẽ thấy quyền đại diện đã xác thực bằng chữ ký số', INVALID: 'Phiếu ký số chưa hợp lệ — xem các mục chưa đạt bên dưới',
    NOT_PROVIDED: 'Chưa có phiếu ký số trong các minh chứng đã lưu', DISABLED: 'Chức năng kiểm chữ ký số đang tắt',
  },
  admin: {
    VALID: 'Quyền đại diện đã xác thực bằng chữ ký số', INVALID: 'Phiếu ký số không hợp lệ — cần kiểm tra quyền đại diện thủ công',
    NOT_PROVIDED: 'Chưa có phiếu ký số — quyền đại diện cần kiểm tra thủ công', DISABLED: 'Chức năng kiểm chữ ký số đang tắt',
  },
} as const;

/** `announce=false` drops role="status" on pages whose action messages already own that role. */
export function SignatureResult({ check, declaredTaxCode, audience, announce = true }: { check: SignatureCheck; declaredTaxCode: string; audience: keyof typeof summaries; announce?: boolean }) {
  const tone = check.status === 'VALID' ? 'success' : check.status === 'INVALID' ? 'danger' : 'neutral';
  const inspected = check.status === 'VALID' || check.status === 'INVALID';
  return <div className={'tax-verdict tax-tone-' + tone} role={announce ? 'status' : undefined}>
    <div className="tax-result-heading">
      <span className="tax-result-icon" aria-hidden="true"><Icon name={tone === 'success' ? 'shield' : tone === 'danger' ? 'alert' : 'info'} size={19} /></span>
      <strong>{summaries[audience][check.status]}</strong>
    </div>
    {inspected && <>
      <dl className="signature-facts">
        <dt>Người ký theo chứng thư</dt><dd>{check.signerName || '—'}</dd>
        <dt>MST trong chứng thư</dt><dd>{check.certificateTaxCode || 'Không đọc được'} · MST đã khai: {declaredTaxCode || '—'}</dd>
        <dt>Đơn vị cấp chứng thư</dt><dd>{check.issuerName || '—'}</dd>
        <dt>Thời điểm ký</dt><dd>{signatureTime(check.signedAt)}</dd>
        <dt>Hiệu lực chứng thư</dt><dd>{signatureTime(check.certificateValidFrom)} đến {signatureTime(check.certificateValidUntil)}</dd>
        <dt>Tệp đã kiểm</dt><dd>{check.fileName || '—'}</dd>
      </dl>
      <ul className="signature-checks" aria-label="Các điều kiện kiểm chữ ký">
        {check.checks.map(item => <li key={item.key} className={item.passed ? 'is-pass' : 'is-fail'}>
          <Icon name={item.passed ? 'check' : 'alert'} size={16} /><span>{item.passed ? 'Đạt' : 'Chưa đạt'}: {item.label}</span></li>)}
      </ul>
    </>}
    {!!check.reasons.length && <details className="tax-result-details"><summary>Ghi chú kiểm tra</summary><ul>{check.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul></details>}
  </div>;
}

/** School view: the enterprise's optional digital-signature attestation for the submitted snapshot. */
export function SignaturePanel({ org, record }: { org: string; record: Verification }) {
  const identity = `${org}:${record.verificationId}:${record.submissionNo}:${record.version}`;
  const [slot, setSlot] = useState<{ key: string; check: SignatureCheck } | null>(null);
  const [loading, setLoading] = useState(true), [denied, setDenied] = useState(false), [refresh, setRefresh] = useState(0);
  const check = slot?.key === identity ? slot.check : null;
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setDenied(false);
    fetchSignatureCheck(org, record.verificationId, 'school', controller.signal)
      .then(value => { if (!controller.signal.aborted) setSlot({ key: identity, check: value }); })
      .catch(error => { if (!controller.signal.aborted) { setSlot(null); setDenied(error instanceof ApiError && [401, 403, 404].includes(error.status)); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [org, record.verificationId, record.submissionNo, record.version, identity, refresh]);
  if (check?.status === 'DISABLED') return null;
  return <section className="tax-assessment signature-attestation" aria-label="Chữ ký số của doanh nghiệp">
    <div className="tax-assessment-heading">
      <div><h4>Chữ ký số của doanh nghiệp{check?.mode === 'MOCK' && <span className="signature-demo-badge">Chế độ DEMO</span>}</h4>
        <p className="tax-section-hint">Doanh nghiệp ký số phiếu xác nhận để chứng minh người làm hồ sơ được công ty cho phép đại diện.</p></div>
      <button type="button" className="secondary" disabled={loading} onClick={() => setRefresh(n => n + 1)}><Icon name="refresh" size={16} />Kiểm tra lại chữ ký</button>
    </div>
    {loading ? <p role="status">Đang kiểm tra chữ ký số…</p> : check
      ? <SignatureResult check={check} declaredTaxCode={record.data.registrationCode} audience="school" />
      : <p role="status">{denied ? 'Không còn quyền đọc kết quả chữ ký số trong phạm vi này.' : 'Chưa tải được kết quả chữ ký số. Bấm Kiểm tra lại chữ ký để thử lại.'}</p>}
    <p className="tax-review-note">Kết quả chữ ký số hỗ trợ đối chiếu. Quyết định xác minh hồ sơ do nhà trường thực hiện.</p>
  </section>;
}

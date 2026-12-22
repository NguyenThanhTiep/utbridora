import { useEffect, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon } from '../../../components';
import { fetchSignatureCheck, signatureTime, type SignatureCheck, type SignatureCheckItem } from './signatureApi';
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
type Audience = keyof typeof summaries;

/** What to do after a failed check: [reviewer of the dossier, company that signs it]. */
const nextSteps: Record<string, readonly [string, string]> = {
  TAX_CODE: ['Yêu cầu công ty ký lại bằng chữ ký số của chính công ty, đúng MST đã khai.', 'Ký lại bằng chữ ký số của chính công ty, đúng MST đã khai.'],
  TRUSTED_ISSUER: ['Yêu cầu công ty ký bằng chữ ký số mua từ đơn vị được cấp phép (USB token hoặc ký số từ xa).', 'Ký bằng chữ ký số mua từ đơn vị được cấp phép (USB token hoặc ký số từ xa).'],
  INTEGRITY: ['Yêu cầu công ty tải phiếu gốc, ký lại và không chỉnh sửa tệp sau khi ký.', 'Tải lại phiếu gốc, ký lại và không chỉnh sửa tệp sau khi ký.'],
  CERTIFICATE_VALIDITY: ['Chữ ký số của công ty đã hết hạn. Công ty cần gia hạn rồi ký lại.', 'Chữ ký số của công ty đã hết hạn. Gia hạn với đơn vị cấp rồi ký lại.'],
  REVOCATION: ['Chữ ký số này đã bị thu hồi. Yêu cầu công ty ký lại bằng chữ ký số còn hiệu lực.', 'Chữ ký số này đã bị thu hồi. Ký lại bằng chữ ký số còn hiệu lực.'],
  ATTESTATION_CODE: ['Yêu cầu công ty tải đúng phiếu xác nhận của hồ sơ này rồi ký lại.', 'Tải đúng phiếu xác nhận của hồ sơ này rồi ký lại.'],
};
const stateText = { PASS: 'Đạt', FAIL: 'Chưa đạt', UNKNOWN: 'Chưa kiểm được' } as const;
const stateOf = (item: SignatureCheckItem) => item.state ?? (item.passed ? 'PASS' : 'FAIL');

function summary(check: SignatureCheck, mock: boolean) {
  const signer = (check.signerName || 'Công ty') + (check.certificateTaxCode ? ` (MST ${check.certificateTaxCode})` : '');
  const issuer = check.issuerName ? ` Chữ ký do ${check.issuerName} phát hành, ${mock ? 'là đơn vị cấp DEMO, không có giá trị pháp lý' : 'là đơn vị được Nhà nước cấp phép'}.` : '';
  return `Phiếu do ${signer} ký số${check.signedAt ? ' lúc ' + signatureTime(check.signedAt) : ''}.${issuer}`;
}

/** `announce=false` drops role="status" on pages whose action messages already own that role. */
export function SignatureResult({ check, declaredTaxCode, audience, announce = true }: { check: SignatureCheck; declaredTaxCode: string; audience: Audience; announce?: boolean }) {
  const tone = check.status === 'VALID' ? 'success' : check.status === 'INVALID' ? 'danger' : 'neutral';
  const inspected = check.status === 'VALID' || check.status === 'INVALID';
  const mock = check.mode === 'MOCK', signer = audience === 'enterprise' || audience === 'registration';
  const steps = [...new Set(check.checks.filter(item => stateOf(item) === 'FAIL').map(item => nextSteps[item.key]?.[signer ? 1 : 0]).filter(Boolean))];
  const pending = check.status === 'VALID' && check.checks.some(item => stateOf(item) === 'UNKNOWN');
  return <div className={'tax-verdict tax-tone-' + tone} role={announce ? 'status' : undefined}>
    <div className="tax-result-heading">
      <span className="tax-result-icon" aria-hidden="true"><Icon name={tone === 'success' ? 'shield' : tone === 'danger' ? 'alert' : 'info'} size={19} /></span>
      <strong>{summaries[audience][check.status]}</strong>
    </div>
    {check.status === 'VALID' && <p className="signature-summary">{summary(check, mock)}</p>}
    {check.status === 'INVALID' && check.reasons[0] && <p className="signature-summary"><b>Lý do:</b> {check.reasons[0]}</p>}
    {!!steps.length && <div className="signature-next"><b>Nên làm:</b>{steps.length === 1 ? <> {steps[0]}</> : <ul>{steps.map(step => <li key={step}>{step}</li>)}</ul>}</div>}
    {pending && <p className="signature-pending"><Icon name="info" size={16} /><span>Chưa hỏi được đơn vị cấp chữ ký số đã bị thu hồi hay chưa. Bấm <b>Kiểm tra lại chữ ký</b> sau ít phút.</span></p>}
    {inspected && <>
      <dl className="signature-facts">
        <dt>Người ký theo chữ ký số</dt><dd>{check.signerName || '—'}</dd>
        <dt>MST trong chữ ký số</dt><dd>{check.certificateTaxCode || 'Không đọc được'} · MST đã khai: {declaredTaxCode || '—'}</dd>
        <dt>Đơn vị cấp</dt><dd>{check.issuerName || '—'}</dd>
        <dt>Giờ ký ghi trong tệp</dt><dd>{signatureTime(check.signedAt)}</dd>
        <dt>Lúc hệ thống nhận tệp</dt><dd>{signatureTime(check.submittedAt)}</dd>
        <dt>Thời hạn chữ ký số</dt><dd>{signatureTime(check.certificateValidFrom)} đến {signatureTime(check.certificateValidUntil)}</dd>
        <dt>Số sê-ri</dt><dd>{check.serialNumber || '—'}</dd>
        <dt>Tệp đã kiểm</dt><dd>{check.fileName || '—'}</dd>
      </dl>
      <p className="signature-checks-title">Hệ thống đã kiểm {check.checks.length} điều:</p>
      {/* Each label already states its outcome; the icon colour repeats it and the hidden word serves screen readers. */}
      <ul className="signature-checks" aria-label="Các điều hệ thống đã kiểm">
        {check.checks.map(item => {
          const state = stateOf(item);
          return <li key={item.key} className={'is-' + state.toLowerCase()}>
            <Icon name={state === 'PASS' ? 'check' : state === 'FAIL' ? 'alert' : 'info'} size={16} />
            <span><span className="signature-sr-only">{stateText[state]}: </span>{item.label}</span>
          </li>;
        })}
      </ul>
    </>}
    {check.status !== 'DISABLED' && <details className="tax-result-details signature-explainer"><summary>Chữ ký số là gì?</summary>
      <p>Chữ ký số giống con dấu điện tử của công ty. Công ty mua chữ ký số từ đơn vị được Nhà nước cấp phép (như VNPT, Viettel, FPT), rồi ký bằng USB token hoặc ký số từ xa.</p>
      <p>Chữ ký gắn với đúng nội dung phiếu: sửa dù một chữ là chữ ký báo hỏng, và chỉ người giữ chữ ký số của công ty mới ký được. Mỗi phiếu mang mã xác nhận riêng của hồ sơ, nên không dùng lại được cho hồ sơ khác.</p>
    </details>}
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

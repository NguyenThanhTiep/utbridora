import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../components';
import { workflowError } from '../proposals/api';
import type { VerificationRecord } from '../WorkflowViews';
import { downloadAttestation, fetchSignatureCheck, type SignatureCheck } from './signatureApi';
import { SignatureResult } from './SignaturePanel';
import './tax-verification.css';
import './signature-attestation.css';

/** Enterprise editor: download the attestation, sign it with the company's certificate, upload it as evidence. */
export function SignatureAttestationSection({ org, record }: { org: string; record: VerificationRecord }) {
  const [check, setCheck] = useState<SignatureCheck | null>(null);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [refresh, setRefresh] = useState(0);
  const life = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController(); life.current = controller;
    setLoading(true); setError('');
    fetchSignatureCheck(org, record.verificationId, 'enterprise', controller.signal)
      .then(value => { if (!controller.signal.aborted) setCheck(value); })
      .catch(reason => { if (!controller.signal.aborted) { setCheck(null); setError(workflowError(reason)); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [org, record.verificationId, record.version, refresh]);
  async function download(demoSigned: boolean) {
    const signal = life.current?.signal; if (!signal || busy) return;
    setBusy(true); setError('');
    try { await downloadAttestation(org, record.verificationId, demoSigned, check?.attestationCode ?? null, signal); }
    catch (reason) { if (!signal.aborted) setError(workflowError(reason)); }
    finally { if (!signal.aborted) setBusy(false); }
  }
  if (check?.status === 'DISABLED') return null;
  const mock = check?.mode === 'MOCK';
  return <section className="tax-assessment signature-attestation" aria-label="Xác thực bằng chữ ký số">
    <div className="tax-assessment-heading"><div>
      <h4>Xác thực bằng chữ ký số (khuyến nghị){mock && <span className="signature-demo-badge">Chế độ DEMO</span>}</h4>
      <p className="tax-section-hint">Chứng minh người làm hồ sơ được công ty cho phép đại diện. Không bắt buộc, nhưng tin cậy hơn chỉ đối chiếu MST.</p>
    </div></div>
    <ol>
      <li>Bấm <b>Tải phiếu xác nhận</b>. Phiếu đã điền sẵn MST, tên công ty, trường nhận hồ sơ và mã xác nhận{check?.attestationCode && <> <span className="signature-code">{check.attestationCode}</span></>}.</li>
      <li>Người giữ chữ ký số của công ty (USB token hoặc ký số từ xa) ký vào phiếu.</li>
      <li>Tải tệp đã ký lên phần <b>Minh chứng</b> bên dưới, đợi quét an toàn rồi bấm <b>Lưu hồ sơ xác minh</b>.</li>
    </ol>
    <div className="button-row">
      <button type="button" className="secondary" disabled={busy} onClick={() => void download(false)}><Icon name="download" size={16} />Tải phiếu xác nhận (PDF)</button>
      {mock && <button type="button" className="secondary" disabled={busy} onClick={() => void download(true)}><Icon name="key" size={16} />Tải phiếu đã ký thử (chứng thư DEMO)</button>}
      <button type="button" className="secondary" disabled={loading} onClick={() => setRefresh(n => n + 1)}><Icon name="refresh" size={16} />Kiểm tra lại chữ ký</button>
    </div>
    {mock && <p className="tax-section-hint">Nút ký thử chỉ có ở chế độ DEMO, dùng để trình diễn khi không có USB token. Chữ ký DEMO không có giá trị pháp lý.</p>}
    {error && <p role="alert" className="tax-validation is-warning">{error}</p>}
    {loading ? <p role="status">Đang kiểm tra chữ ký số…</p>
      : check && <SignatureResult check={check} declaredTaxCode={record.data.registrationCode} audience="enterprise" />}
    <p className="tax-review-note">Hệ thống chỉ kiểm các tệp đã lưu trong hồ sơ. Kết quả hỗ trợ nhà trường đối chiếu, không tự duyệt hồ sơ.</p>
  </section>;
}

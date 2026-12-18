import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api';
import { Icon } from '../../components';
import { downloadRegistrationAttestation, fetchRegistrationSignatureCheck, type SignatureCheck } from '../cooperation/workflow/signatureApi';
import { SignatureResult } from '../cooperation/workflow/SignaturePanel';
import '../cooperation/workflow/tax-verification.css';
import '../cooperation/workflow/signature-attestation.css';

const errorText = (error: unknown) => error instanceof ApiError ? error.message : 'Chưa tải được kết quả chữ ký số. Vui lòng thử lại.';

/** Reloads whenever the saved application version changes, so newly saved evidence is checked without a manual refresh. */
function useRegistrationCheck(applicationId: string, admin: boolean, version: number) {
  const [check, setCheck] = useState<SignatureCheck | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    fetchRegistrationSignatureCheck(applicationId, admin, controller.signal)
      .then(value => { if (!controller.signal.aborted) setCheck(value); })
      .catch(reason => { if (!controller.signal.aborted) { setCheck(null); setError(errorText(reason)); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [applicationId, admin, version, refresh]);
  return { check, loading, error, reload: () => setRefresh(n => n + 1) };
}

/** Applicant: download the registration attestation, sign it with the company certificate, upload it as representative evidence. */
export function RegistrationSignatureSection({ applicationId, version, taxCode }: { applicationId: string; version: number; taxCode: string }) {
  const { check, loading, error, reload } = useRegistrationCheck(applicationId, false, version);
  const [busy, setBusy] = useState(false), [downloadError, setDownloadError] = useState('');
  const life = useRef<AbortController | null>(null);
  useEffect(() => { const controller = new AbortController(); life.current = controller; return () => controller.abort(); }, [applicationId]);
  async function download(demoSigned: boolean) {
    const signal = life.current?.signal; if (!signal || busy) return;
    setBusy(true); setDownloadError('');
    try { await downloadRegistrationAttestation(applicationId, demoSigned, check?.attestationCode ?? null, signal); }
    catch (reason) { if (!signal.aborted) setDownloadError(errorText(reason)); }
    finally { if (!signal.aborted) setBusy(false); }
  }
  if (check?.status === 'DISABLED') return null;
  const mock = check?.mode === 'MOCK';
  return <section className="org-card tax-assessment signature-attestation" aria-label="Xác thực quyền đại diện bằng chữ ký số">
    <div className="tax-assessment-heading"><div>
      <h3>Xác thực quyền đại diện bằng chữ ký số (khuyến nghị){mock && <span className="signature-demo-badge">Chế độ DEMO</span>}</h3>
      <p className="tax-section-hint">Chứng minh người làm hồ sơ được công ty cho phép đại diện. Không bắt buộc, nhưng giúp quản trị viên xác nhận quyền đại diện chắc chắn hơn chỉ dựa vào giấy tờ.</p>
    </div></div>
    <ol>
      <li>Bấm <b>Tải phiếu xác nhận</b>. Phiếu đã điền sẵn tên công ty, MST và mã xác nhận{check?.attestationCode && <> <span className="signature-code">{check.attestationCode}</span></>}.</li>
      <li>Người giữ chữ ký số của công ty (USB token hoặc ký số từ xa) ký vào phiếu.</li>
      <li>Tải tệp đã ký lên phần <b>Minh chứng quyền đại diện</b> ở trên, chọn loại <b>Minh chứng quyền đại diện</b>, rồi bấm <b>Lưu thay đổi</b>.</li>
    </ol>
    <div className="button-row">
      <button type="button" className="secondary" disabled={busy} onClick={() => void download(false)}><Icon name="download" size={16} />Tải phiếu xác nhận (PDF)</button>
      {mock && <button type="button" className="secondary" disabled={busy} onClick={() => void download(true)}><Icon name="key" size={16} />Tải phiếu đã ký thử (chứng thư DEMO)</button>}
      <button type="button" className="secondary" disabled={loading} onClick={reload}><Icon name="refresh" size={16} />Kiểm tra lại chữ ký</button>
    </div>
    {mock && <p className="tax-section-hint">Nút ký thử chỉ có ở chế độ DEMO, dùng để trình diễn khi không có USB token. Chữ ký DEMO không có giá trị pháp lý.</p>}
    {(error || downloadError) && <p role="alert" className="tax-validation is-warning">{downloadError || error}</p>}
    <div aria-live="polite">{loading ? <p>Đang kiểm tra chữ ký số…</p>
      : check && <SignatureResult check={check} declaredTaxCode={taxCode} audience="registration" announce={false} />}</div>
    <p className="tax-review-note">Hệ thống chỉ kiểm các tệp đã lưu trong hồ sơ. Kết quả hỗ trợ quản trị viên đối chiếu, không tự duyệt hồ sơ.</p>
  </section>;
}

/** Admin review: the applicant's signature result next to the representative-authority checklist item. */
export function RegistrationSignaturePanel({ applicationId, version, taxCode }: { applicationId: string; version: number; taxCode: string }) {
  const { check, loading, error, reload } = useRegistrationCheck(applicationId, true, version);
  if (check?.status === 'DISABLED') return null;
  return <section className="org-card tax-assessment signature-attestation" aria-label="Chữ ký số xác nhận quyền đại diện">
    <div className="tax-assessment-heading">
      <div><h3>Chữ ký số xác nhận quyền đại diện{check?.mode === 'MOCK' && <span className="signature-demo-badge">Chế độ DEMO</span>}</h3>
        <p className="tax-section-hint">Doanh nghiệp ký số phiếu xác nhận để chứng minh người làm hồ sơ được công ty cho phép đại diện. Dùng để đối chiếu mục Thẩm quyền đại diện trong checklist.</p></div>
      <button type="button" className="secondary" disabled={loading} onClick={reload}><Icon name="refresh" size={16} />Kiểm tra lại chữ ký</button>
    </div>
    <div aria-live="polite">{loading ? <p>Đang kiểm tra chữ ký số…</p> : check
      ? <SignatureResult check={check} declaredTaxCode={taxCode} audience="admin" announce={false} />
      : <p>{error || 'Chưa tải được kết quả chữ ký số. Bấm Kiểm tra lại chữ ký để thử lại.'}</p>}</div>
    <p className="tax-review-note">Kết quả chữ ký số hỗ trợ đối chiếu. Quyết định hồ sơ do quản trị viên thực hiện.</p>
  </section>;
}

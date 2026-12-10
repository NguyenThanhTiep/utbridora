import {RegistrationSignatureSection} from './RegistrationSignature';
import { PagerNav } from '../../ui/PagerNav';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api, apiBlob, ApiError, type Me } from '../../api';
import { useBrowserRouting } from '../../routing/BrowserRouting';
import { view } from '../../routing/routes';
import { EyeToggleIcon, Icon } from '../../components';
import registrationHero from '../../assets/partners/registration-hero.webp';
import './onboarding.css';
import './registration.css';

type Evidence = { fileId: string; category: string };
type Data = {
  registeredName: string;
  identityKey: { namespace: string; code: string };
  address: string;
  website: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  representativeBasis: string;
  evidence: Evidence[];
  policyVersion: string;
  representationConsent: boolean;
};
type Application = {
  id: string;
  organizationType: string;
  purpose: string;
  state: string;
  version: number;
  submissionNo: number;
  data: Data;
  missingFields: string[];
  publicReasonCode: string | null;
};
type Page<T> = { content: T[]; page: number; size: number; totalElements: number; totalPages: number };
type Metadata = { fileId: string; originalName: string; scanStatus: 'PENDING' | 'CLEAN' | 'REJECTED' };
type Check = {
  state: string;
  attemptCount: number;
  context: { inputKind: string; inputVersion: number; submissionNo: number | null };
  results: {
    checkType: string;
    outcome: string;
    reasonCode: string;
    sourceMode: string;
    provider: string | null;
    sourceName: string | null;
    sourceAddress: string | null;
  }[];
};

const states: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ quản trị viên duyệt',
  NEEDS_CHANGES: 'Cần bổ sung',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  WITHDRAWN: 'Đã rút',
  EXPIRED: 'Hết hạn',
};
const categories: Record<string, string> = {
  REGISTRATION: 'Giấy đăng ký tổ chức',
  REPRESENTATIVE_AUTHORITY: 'Minh chứng quyền đại diện',
  CONTACT: 'Thông tin liên hệ',
  RESTORE_REMEDIATION: 'Minh chứng khắc phục',
};
const checkTypes: Record<string, string> = {
  STRUCTURE: 'Định dạng mã đăng ký',
  LEGAL_IDENTITY: 'Thông tin pháp lý',
  NAME_ADDRESS: 'Tên và địa chỉ',
  CONTACT: 'Thông tin liên hệ',
  FILE_SAFETY: 'An toàn minh chứng',
  REPRESENTATIVE_AUTHORITY: 'Quyền đại diện',
};
const outcomes: Record<string, string> = {
  PASS: 'Phù hợp',
  MISMATCH: 'Có khác biệt',
  NEEDS_REVIEW: 'Cần đối chiếu',
  UNAVAILABLE: 'Chưa tra cứu được',
  NOT_APPLICABLE: 'Không áp dụng',
};
const eventsText: Record<string, string> = {
  ORG_APPLICATION_CREATED: 'Tạo hồ sơ',
  ORG_APPLICATION_SAVED: 'Lưu thay đổi',
  ORG_APPLICATION_SUBMITTED: 'Gửi xét duyệt',
  ORG_APPLICATION_WITHDRAWN: 'Rút hồ sơ',
  ORG_APPLICATION_EXPIRED: 'Hết hạn bản nháp',
  ORG_APPLICATION_CHANGES_REQUESTED: 'Yêu cầu bổ sung',
  ORG_APPLICATION_APPROVED: 'Phê duyệt hồ sơ',
  ORG_APPLICATION_REJECTED: 'Từ chối hồ sơ',
};
const reasonLabels: Record<string, string> = {
  EVIDENCE_ACCEPTED: 'Minh chứng hợp lệ, đã chấp thuận',
  EVIDENCE_INCOMPLETE: 'Thiếu minh chứng bắt buộc',
  IDENTITY_MISMATCH: 'Thông tin định danh chưa khớp',
  AUTHORITY_UNVERIFIED: 'Chưa xác minh được quyền đại diện',
  POLICY_VIOLATION: 'Chưa đáp ứng chính sách hồ sơ',
  DUPLICATE_ORGANIZATION: 'Tổ chức đã tồn tại trong hệ thống',
};

const formatReason = (code: string | null) => (code ? reasonLabels[code] || code : '');

function errorText(e: unknown) {
  return e instanceof ApiError
    ? `${e.message}${e.errorCode ? ' (' + e.errorCode + ')' : ''}${e.retryAfterSeconds ? ' Thử lại sau ' + e.retryAfterSeconds + ' giây.' : ''}`
    : e instanceof Error
      ? e.message
      : 'Không thể xử lý. Vui lòng thử lại.';
}

function useCommand() {
  const keys = useRef(new Map<string, string>());
  return <T,>(path: string, method: string, body: unknown) => {
    const signature = method + path + JSON.stringify(body);
    let key = keys.current.get(signature);
    if (!key) {
      key = crypto.randomUUID();
      keys.current.set(signature, key);
    }
    return api<T>(path, { method, headers: { 'Idempotency-Key': key }, body: JSON.stringify(body) });
  };
}

export function OrganizationRegistration({ verify, token, clearToken, me }: { verify: boolean; token: string; clearToken: () => void; me: Me | null }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [existing, setExisting] = useState(!!me);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [complete, setComplete] = useState(false);
  const passwordId = useId();
  const confirmId = useId();

  useEffect(() => {
    document.title = (verify ? 'Xác thực email tổ chức' : 'Đăng ký tổ chức') + ' | UTBridora';
    return () => {
      setPassword('');
      setConfirmPassword('');
    };
  }, [verify]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    setError(false);
    if (verify && !existing) {
      if (password !== confirmPassword) {
        setError(true);
        setMessage('Mật khẩu xác nhận chưa khớp.');
        return;
      }
      if ([...password].length < 12 || new TextEncoder().encode(password).length > 72) {
        setError(true);
        setMessage('Mật khẩu cần ít nhất 12 ký tự, tối đa 72 byte UTF-8.');
        return;
      }
    }
    setBusy(true);
    try {
      const result = await api<{ message: string }>(verify ? '/onboarding/email-verifications/accept' : '/onboarding/registrations', {
        method: 'POST',
        body: JSON.stringify(verify ? { token, displayName: existing ? null : name, newPassword: existing ? null : password } : { email }),
      });
      setMessage(result.message);
      setComplete(true);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirm(false);
      if (verify) clearToken();
    } catch (e) {
      setError(true);
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="org-public org-registration">
      <div className="living-bg living-bg-registration" aria-hidden="true">
        <div className="living-aurora" />
        <div className="living-mesh" />
        <svg aria-hidden="true" className="living-silk" preserveAspectRatio="none" viewBox="0 0 1440 900">
          <defs>
            <linearGradient id="livingGlassRegistration" x1="0" x2="1" y1="0" y2="1">
              <stop stopColor="#56bfa5" stopOpacity=".22" />
              <stop offset=".48" stopColor="#fff" stopOpacity=".75" />
              <stop offset="1" stopColor="#d6b78c" stopOpacity=".25" />
            </linearGradient>
          </defs>
          <g className="living-wave">
            <path d="M-100 180Q170 10 360 200T900 200T1540 65L1540 145Q1250 340 900 275T360 280T-100 260Z" fill="url(#livingGlassRegistration)" stroke="#58bfa5" strokeOpacity=".25" />
            <path d="M-80 740Q220 480 500 740T1050 720T1520 560V650Q1230 850 1050 790T500 810T-80 820Z" fill="url(#livingGlassRegistration)" />
            <path d="M-60 560Q260 365 570 660T1500 570" fill="none" stroke="#299f88" strokeOpacity=".16" />
            <path d="M-60 585Q260 390 570 680T1500 595" fill="none" stroke="#299f88" strokeOpacity=".16" />
            <path d="M-60 610Q260 415 570 700T1500 620" fill="none" stroke="#299f88" strokeOpacity=".16" />
            <path d="M-60 635Q260 440 570 720T1500 645" fill="none" stroke="#299f88" strokeOpacity=".16" />
            <path d="M-60 660Q260 465 570 740T1500 670" fill="none" stroke="#299f88" strokeOpacity=".16" />
            <path d="M-60 685Q260 490 570 760T1500 695" fill="none" stroke="#299f88" strokeOpacity=".16" />
          </g>
        </svg>
        <i className="living-orb living-o1" />
        <i className="living-orb living-o2" />
        <i className="living-orb living-o3" />
      </div>
      <header className="org-registration-header">
        <a className="org-registration-brand" href="/mang-luoi-doi-tac">
          <span className="org-registration-monogram" aria-hidden="true">
            <span className="ut-header-u-spin">U</span>
          </span>
          <span>
            <b>UTBridora</b>
            <small>Kết nối đào tạo và thực tiễn</small>
          </span>
        </a>
        <a className="org-registration-back" href="/mang-luoi-doi-tac" aria-label="Về mạng lưới đối tác">
          <Icon name="arrow-left" size={17} />
          <span>Tổng quan</span>
        </a>
      </header>
      <div className="org-registration-layout">
        <svg className="registration-energy-border" viewBox="0 0 1380 860" preserveAspectRatio="none" aria-hidden="true">
          <rect x="1" y="1" width="1378" height="858" rx="22" ry="22" pathLength={1000} stroke="#39c9af" strokeDasharray="85 915" strokeWidth="2.5" />
        </svg>
        <aside className="org-registration-story" aria-label="Giới thiệu đăng ký tổ chức">
          <p className="org-registration-kicker">NHÀ TRƯỜNG &amp; DOANH NGHIỆP</p>
          <h2 className="reg-cinematic-title">
            <span className="reg-reveal-line reg-reveal-first">Kết nối hôm nay.</span>
            <br />
            <span className="reg-reveal-line reg-reveal-second">Cùng phát triển ngày mai.</span>
          </h2>
          <div className="registration-orbit reg-photo-cinema" role="img" aria-label="Hình minh họa kết nối nhà trường và doanh nghiệp">
            <img className="rpc-photo" src={registrationHero} alt="" decoding="async" />
            <svg className="rpc-energy" viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="rpcTrail">
                  <stop stopColor="#c5e4d8" />
                  <stop offset=".5" stopColor="#fffdf7" />
                  <stop offset="1" stopColor="#cfba91" />
                </linearGradient>
              </defs>
              <path className="rpc-line" d="M365 288 Q440 267 516 232 Q558 211 590 177" />
              <path className="rpc-flow" d="M365 288 Q440 267 516 232 Q558 211 590 177" />
              <path className="rpc-flow rpc-reverse" d="M365 288 Q440 267 516 232 Q558 211 590 177" />
            </svg>
            <div className="rpc-core" aria-hidden="true">
              <i className="rpc-ring" />
              <div className="rpc-glass">
                <div className="rpc-spin">
                  <span style={{ ['--depth' as string]: '-3px' }}>U</span>
                  <span style={{ ['--depth' as string]: '-2px' }}>U</span>
                  <span style={{ ['--depth' as string]: '-1px' }}>U</span>
                  <span style={{ ['--depth' as string]: '0px' }}>U</span>
                  <span style={{ ['--depth' as string]: '1px' }}>U</span>
                  <span style={{ ['--depth' as string]: '2px' }}>U</span>
                  <span style={{ ['--depth' as string]: '3px' }}>U</span>
                </div>
                <b>UTBridora</b>
              </div>
            </div>
          </div>
          <ul className="org-registration-benefits">
            <li>
              <span className="org-registration-feature-icon" aria-hidden="true">
                <Icon name="mail" size={20} />
              </span>
              <div>
                <b>Xác thực email an toàn</b>
                <p>Bảo vệ thông tin đăng ký</p>
              </div>
            </li>
            <li>
              <span className="org-registration-feature-icon" aria-hidden="true">
                <Icon name="building" size={20} />
              </span>
              <div>
                <b>Chủ động giới thiệu tổ chức</b>
                <p>Mở rộng cơ hội hợp tác</p>
              </div>
            </li>
            <li>
              <span className="org-registration-feature-icon" aria-hidden="true">
                <Icon name="shield" size={20} />
              </span>
              <div>
                <b>Quyền truy cập minh bạch</b>
                <p>Xác minh và xét duyệt hồ sơ</p>
              </div>
            </li>
          </ul>
        </aside>
        <section className="org-card org-registration-card" aria-labelledby="org-registration-title">
          <div className="org-registration-card-top">
            <span className="org-registration-card-icon" aria-hidden="true">
              <Icon name={complete ? 'check-circle' : verify ? 'shield' : 'mail'} size={23} />
            </span>
            {verify && <span className="org-registration-kicker">XÁC THỰC EMAIL</span>}
          </div>
          <h1 id="org-registration-title">{verify ? 'Xác thực email tổ chức' : 'Đăng ký tổ chức'}</h1>
          <p className="org-registration-description">
            {verify ? 'Liên kết dùng một lần trong 48 giờ.' : 'Xác thực email để bắt đầu kết nối.'}
          </p>
          {!verify && !complete && (
            <div className="reg-pro-guide">
              <div className="reg-pro-kicker">THAM GIA MẠNG LƯỚI</div>
              <ol className="reg-pro-steps" aria-label="Lộ trình đăng ký">
                <li aria-current="step">
                  <b aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <path d="m3 7 9 6 9-6" />
                    </svg>
                  </b>
                  <span>Xác thực email</span>
                </li>
                <li>
                  <b aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6" />
                    </svg>
                  </b>
                  <span>Gửi hồ sơ</span>
                </li>
                <li>
                  <b aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6" />
                    </svg>
                  </b>
                  <span>Xét duyệt</span>
                </li>
              </ol>
              <p>Bắt đầu bằng email. Hồ sơ và quyền đại diện được xét duyệt ở bước tiếp theo.</p>
            </div>
          )}
          {message && (
            <p role={error ? 'alert' : 'status'} className={error ? 'org-error' : 'org-message'}>
              <Icon name={error ? 'alert' : 'check-circle'} size={19} />
              <span>{message}</span>
            </p>
          )}
          {!complete && (
            <form
              onSubmit={(e) => void submit(e)}
              className="org-form"
              aria-busy={busy}
              aria-label={verify ? 'Biểu mẫu xác thực email tổ chức' : 'Biểu mẫu đăng ký tổ chức'}
            >
              <fieldset disabled={busy}>
                {!verify ? (
                  <>
                    <label>
                      Email
                      <span className="org-registration-input">
                        <input
                          required
                          type="email"
                          maxLength={254}
                          autoComplete="email"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="ban@tochuc.vn"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                        <Icon name="mail" size={19} />
                      </span>
                    </label>
                    <p className="reg-pro-hint">Nhập email bạn có thể truy cập để nhận hướng dẫn.</p>
                  </>
                ) : !token ? (
                  <p role="alert" className="org-registration-guidance">
                    Không có mã xác thực. Mở liên kết trong email hoặc gửi lại.
                  </p>
                ) : (
                  <>
                    <label className="org-registration-existing">
                      <input
                        type="checkbox"
                        checked={existing}
                        onChange={(e) => {
                          setExisting(e.target.checked);
                          setPassword('');
                          setConfirmPassword('');
                          setShowPassword(false);
                          setShowConfirm(false);
                          setMessage('');
                          setError(false);
                        }}
                      />{' '}
                      Tôi đã có tài khoản UTBridora
                    </label>
                    {existing ? (
                      <p className="org-registration-guidance">
                        {me ? `Đang xác thực cho ${me.email}.` : 'Hãy đăng nhập và yêu cầu liên kết mới cho tài khoản này.'}
                      </p>
                    ) : (
                      <>
                        <label>
                          Họ tên
                          <span className="org-registration-input">
                            <input
                              required
                              minLength={2}
                              maxLength={150}
                              autoComplete="name"
                              placeholder="Nhập họ và tên"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                            />
                            <Icon name="user" size={19} />
                          </span>
                        </label>
                        <div className="org-registration-field">
                          <label htmlFor={passwordId}>Mật khẩu</label>
                          <div className="org-registration-input has-toggle">
                            <input
                              id={passwordId}
                              required
                              type={showPassword ? 'text' : 'password'}
                              minLength={12}
                              maxLength={128}
                              autoComplete="new-password"
                              placeholder="Tạo mật khẩu"
                              value={password}
                              onChange={(e) => {
                                setPassword(e.target.value);
                                if (error) {
                                  setError(false);
                                  setMessage('');
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="password-toggle org-registration-password-toggle"
                              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                              aria-pressed={showPassword}
                              title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                              onClick={() => setShowPassword((prev) => !prev)}
                            >
                              <EyeToggleIcon />
                            </button>
                          </div>
                          <small>Tối thiểu 12 ký tự (tối đa 72 byte UTF-8).</small>
                        </div>
                        <div className="org-registration-field">
                          <label htmlFor={confirmId}>Xác nhận mật khẩu</label>
                          <div className="org-registration-input has-toggle">
                            <input
                              id={confirmId}
                              required
                              type={showConfirm ? 'text' : 'password'}
                              minLength={12}
                              maxLength={128}
                              autoComplete="new-password"
                              placeholder="Nhập lại mật khẩu"
                              value={confirmPassword}
                              onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                if (error) {
                                  setError(false);
                                  setMessage('');
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="password-toggle org-registration-password-toggle"
                              aria-label={showConfirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                              aria-pressed={showConfirm}
                              title={showConfirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                              onClick={() => setShowConfirm((prev) => !prev)}
                            >
                              <EyeToggleIcon />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
                <button className={'org-registration-submit' + (busy ? ' is-busy' : '')} disabled={verify && (!token || (existing && !me))}>
                  <span>{busy ? 'Đang xử lý…' : verify ? 'Xác thực email' : 'Gửi hướng dẫn qua email'}</span>
                  <Icon name={busy ? 'refresh' : 'arrow-right'} size={18} />
                </button>
              </fieldset>
            </form>
          )}
          <nav className="org-actions" aria-label="Điều hướng đăng ký">
            <span>Đã có tài khoản?</span>
            <a href="/dang-nhap">Đăng nhập</a>
            {me && <a href="/onboarding">Hồ sơ của tôi</a>}
            {verify && <a href="/dang-ky-to-chuc">Yêu cầu liên kết mới</a>}
          </nav>
          {!verify && (
            <details className="reg-pro-help">
              <summary>
                Cần hỗ trợ đăng ký? <span aria-hidden="true">+</span>
              </summary>
              <div>
                <p>
                  <strong>Ai có thể tham gia?</strong> Nhà trường và doanh nghiệp.
                </p>
                <p>
                  <strong>Sau khi xác thực?</strong> Gửi hồ sơ và minh chứng quyền đại diện để quản trị viên xem xét.
                </p>
              </div>
            </details>
          )}
          <p className="org-muted org-registration-policy">
            <Icon name="shield" size={17} />
            <span>
              Liên kết dùng một lần, hiệu lực 48 giờ. Xác thực email chưa cấp vai trò; hồ sơ và minh chứng quyền đại diện cần được quản trị viên xét duyệt.
            </span>
          </p>
        </section>
      </div>
      <footer className="org-registration-footer">
        <div className="footer-grid">
          <div>
            <strong>UTBridora</strong>
            <p>Kết nối đào tạo và thực tiễn.</p>
          </div>
          <div>
            <b>Khám phá</b>
            <a href="/mang-luoi-doi-tac">Tổng quan</a>
            <a href="/dang-ky-to-chuc">Đăng ký tổ chức</a>
            <a href="/mang-luoi-doi-tac#bai-viet">Tin tức &amp; hoạt động</a>
          </div>
          <div>
            <b>Hỗ trợ</b>
            <a href="/mang-luoi-doi-tac#faq">Câu hỏi thường gặp</a>
            <a href="/mang-luoi-doi-tac#quy-trinh">Quy trình hợp tác</a>
          </div>
          <div>
            <b>Liên hệ</b>
            <p>Điện thoại: đang cập nhật</p>
            <p>Email: đang cập nhật</p>
            <p>Địa chỉ: đang cập nhật</p>
            <div className="marketing-social">
              <span>Facebook · đang cập nhật</span>
              <span>Instagram · đang cập nhật</span>
            </div>
          </div>
        </div>
        <div className="footer-bottom">UTBridora · Không công bố danh bạ riêng tư cho khách chưa đăng nhập.</div>
      </footer>
    </main>
  );
}

export function OrganizationOnboarding({ me }: { me: Me }) {
  const router = useBrowserRouting()!;
  const command = useCommand();
  const route = router.route.kind === 'workspace' ? router.route : null;
  const id = route?.recordId;
  const [items, setItems] = useState<Application[]>([]);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [verified, setVerified] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    const current = ++generation.current;
    setLoaded(false);
    setItems([]);
    setMessage('');
    Promise.all([
      api<{ emailVerifiedForOnboarding: boolean }>('/onboarding/status'),
      api<Page<Application>>('/organization-applications?page=' + page + '&size=25'),
    ])
      .then(([s, p]) => {
        if (current !== generation.current) return;
        setVerified(s.emailVerifiedForOnboarding);
        setItems(p.content);
        setPages(p.totalPages);
        setLoaded(true);
      })
      .catch((e) => {
        if (current === generation.current) setMessage(errorText(e));
      });
    return () => {
      generation.current++;
    };
  }, [me.userId, page, id]);

  if (id) return <ApplicationEditor key={me.userId + id + (route?.detailId || '')} me={me} id={id} historyOnly={route?.detailId === 'history'} />;

  return (
    <section className="org-page org-onb-page">
      <header className="org-onb-head">
        <div className="org-onb-head-copy">
          <h2>Hồ sơ đăng ký của tôi</h2>
          <p>Quản lý hồ sơ xác minh tổ chức, minh chứng quyền đại diện và theo dõi tiến độ xét duyệt.</p>
        </div>
        {verified && (
          <button className="org-onb-primary-btn" onClick={() => router.go(view('onboarding', { recordId: 'new' }))}>
            <Icon name="plus" size={16} />
            Tạo hồ sơ tổ chức
          </button>
        )}
      </header>

      {message && (
        <p role="alert" className="org-error">
          {message}
        </p>
      )}

      {loaded && verified && (
        <section className="org-onb-banner">
          <div className="org-onb-banner-left">
            <span className="org-onb-banner-icon" aria-hidden="true">
              <Icon name="building" size={19} />
            </span>
            <div>
              <h3>Khám phá mạng lưới đối tác</h3>
              <p>Xem trước các hồ sơ tổ chức chủ động chia sẻ ngay sau khi xác thực email mà chưa cần tạo hồ sơ mới.</p>
            </div>
          </div>
          <a className="org-onb-banner-link" href="/partners/discovery">
            Mở danh bạ khám phá
            <Icon name="arrow-right" size={14} />
          </a>
        </section>
      )}

      {!loaded && !message && <p role="status">Đang tải hồ sơ…</p>}

      {loaded && !verified && (
        <section className="org-card org-onb-verify">
          <h3>Xác thực email trước khi tạo hồ sơ</h3>
          <p>Hướng dẫn xác thực sẽ được gửi đến {me.email}.</p>
          <button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void command<{ message: string }>('/onboarding/email-verifications/start', 'POST', {})
                .then((r) => setMessage(r.message))
                .catch((e) => setMessage(errorText(e)))
                .finally(() => setBusy(false));
            }}
          >
            Gửi liên kết xác thực
          </button>
        </section>
      )}

      {loaded && (
        <div className="org-card org-onb-sheet">
          <div className="org-onb-sheet-head">
            <h3>Danh sách hồ sơ</h3>
            <span className="org-onb-count">{items.length} hồ sơ</span>
          </div>
          {items.length === 0 ? (
            <div className="org-onb-empty">
              <span className="org-onb-empty-icon" aria-hidden="true">
                <Icon name="file" size={24} />
              </span>
              <p>Bạn chưa có hồ sơ đăng ký tổ chức.</p>
            </div>
          ) : (
            <div className="org-onb-list">
              {items.map((a) => (
                <article
                  className="org-onb-row"
                  key={a.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('a,button')) return;
                    router.go(view('onboarding', { recordId: a.id }));
                  }}
                >
                  <span className="org-onb-row-icon" aria-hidden="true">
                    <Icon name="building" size={19} />
                  </span>
                  <div className="org-onb-row-body">
                    <h3>
                      <a href={'/onboarding/applications/' + a.id}>{a.data.registeredName}</a>
                    </h3>
                    <div className="org-onb-row-meta">
                      <span>{a.organizationType === 'UNIVERSITY' ? 'Nhà trường' : 'Doanh nghiệp'}</span>
                      <span>·</span>
                      <span>Bản nộp {a.submissionNo}</span>
                      {a.publicReasonCode && (
                        <>
                          <span>·</span>
                          <span className="org-onb-reason-text">{formatReason(a.publicReasonCode)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="org-onb-row-right">
                    <span className="org-onb-badge" data-state={a.state}>
                      {states[a.state] || a.state}
                    </span>
                    <a className="org-onb-row-btn" href={'/onboarding/applications/' + a.id}>
                      Xem chi tiết
                      <Icon name="arrow-right" size={14} />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {pages > 1 && (
        <PagerNav
          page={page}
          totalPages={pages}
          onChange={setPage}
          busy={!loaded}
          summary={
            <>
              Trang {page + 1} / {pages}
            </>
          }
          ariaLabel="Phân trang hồ sơ"
        />
      )}
    </section>
  );
}

function initial(me: Me): Data {
  return {
    registeredName: '',
    identityKey: { namespace: 'ENTERPRISE_REG_CODE', code: '' },
    address: '',
    website: null,
    contactName: me.displayName,
    contactEmail: me.email,
    contactPhone: '',
    representativeBasis: '',
    evidence: [],
    policyVersion: 'ORG-OPERATIONAL-2',
    representationConsent: false,
  };
}

function ApplicationEditor({ me, id, historyOnly }: { me: Me; id: string; historyOnly: boolean }) {
  const router = useBrowserRouting()!;
  const command = useCommand();
  const [app, setApp] = useState<Application | null>(null);
  const [data, setData] = useState<Data>(() => initial(me));
  const [type, setType] = useState('ENTERPRISE');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(id !== 'new');
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const [metadata, setMetadata] = useState<Record<string, Metadata>>({});
  const [category, setCategory] = useState('REGISTRATION');
  const [check, setCheck] = useState<Check | null>(null);
  const [history, setHistory] = useState<{ submissionNo: number; data: Data; submittedAt: string }[]>([]);
  const [events, setEvents] = useState<{ event: string; publicReasonCode: string | null; occurredAt: string }[]>([]);
  const [notices, setNotices] = useState<{ id: string; state: string; attempts: number }[]>([]);
  const [purpose, setPurpose] = useState('NEW_ORGANIZATION');
  const [target, setTarget] = useState('');
  const [nominee, setNominee] = useState('');
  const [previous, setPrevious] = useState('');
  const [organizations, setOrganizations] = useState<{ id: string; name: string; type: string; status: string }[]>([]);

  useEffect(() => {
    let alive = true;
    void api<typeof organizations>('/onboarding/organizations')
      .then((r) => {
        if (alive) setOrganizations(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [me.userId]);

  const generation = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      generation.current++;
    };
  }, []);

  const editable = id === 'new' || (!!app && ['DRAFT', 'NEEDS_CHANGES'].includes(app.state));

  async function load() {
    const a = await api<Application>('/organization-applications/' + id);
    if (!alive.current) return;
    setApp(a);
    setData(a.data);
    setType(a.organizationType);
    setDirty(false);
    setConflict(false);
    setLoading(false);
  }

  useEffect(() => {
    if (id === 'new') return;
    const epoch = ++generation.current;
    void load().catch((e) => {
      if (epoch === generation.current) {
        setMessage(errorText(e));
        setLoading(false);
      }
    });
    if (historyOnly) {
      void Promise.all([
        api<Page<{ submissionNo: number; data: Data; submittedAt: string }>>('/organization-applications/' + id + '/submissions?size=100'),
        api<Page<{ event: string; publicReasonCode: string | null; occurredAt: string }>>('/organization-applications/' + id + '/history?size=100'),
      ])
        .then(([s, h]) => {
          if (epoch === generation.current) {
            setHistory(s.content);
            setEvents(h.content);
          }
        })
        .catch((e) => {
          if (epoch === generation.current) setMessage(errorText(e));
        });
    }
    return () => {
      generation.current++;
    };
  }, [id, historyOnly]);

  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const leave = (e: Event) => {
      if (dirty && !window.confirm('Bạn có thay đổi chưa lưu. Rời trang?')) e.preventDefault();
    };
    window.addEventListener('beforeunload', before);
    window.addEventListener('demand-before-leave', leave);
    return () => {
      window.removeEventListener('beforeunload', before);
      window.removeEventListener('demand-before-leave', leave);
    };
  }, [dirty]);

  useEffect(() => {
    if (!app) return;
    let stopped = false;
    async function refresh() {
      const results = await Promise.all(data.evidence.map((e) => api<Metadata>('/files/' + e.fileId + '/metadata')));
      if (!stopped) setMetadata(Object.fromEntries(results.map((m) => [m.fileId, m])));
    }
    void refresh().catch((e) => {
      if (!stopped) setMessage(errorText(e));
    });
    const timer = setInterval(() => void refresh().catch(() => {}), 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [app?.id, data.evidence]);

  useEffect(() => {
    if (!app) return;
    let stopped = false;
    const poll = () =>
      api<Check>('/organization-applications/' + app.id + '/checks/current')
        .then((c) => {
          if (!stopped) setCheck(c);
        })
        .catch((e) => {
          if (!stopped && e instanceof ApiError && [401, 403, 404].includes(e.status)) setCheck(null);
        });
    void poll();
    const timer = setInterval(() => void poll(), 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [app?.id, app?.version]);

  useEffect(() => {
    if (!app) return;
    let stopped = false;
    const poll = () =>
      api<Page<{ id: string; state: string; attempts: number }>>('/organization-applications/' + app.id + '/notifications')
        .then((p) => {
          if (!stopped) setNotices(p.content);
        })
        .catch(() => {});
    void poll();
    const timer = setInterval(() => void poll(), 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [app?.id, app?.version]);

  function change(patch: Partial<Data>) {
    setData((d) => ({ ...d, ...patch }));
    setDirty(true);
    setMessage('');
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await work();
    } catch (e) {
      if (alive.current) {
        setMessage(errorText(e));
        if (e instanceof ApiError && e.status === 409) setConflict(true);
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) {
          setApp(null);
          setMetadata({});
          setCheck(null);
          setHistory([]);
          setEvents([]);
        }
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function save() {
    const a = await command<Application>(
      id === 'new' ? '/organization-applications' : '/organization-applications/' + id,
      id === 'new' ? 'POST' : 'PATCH',
      id === 'new'
        ? {
            purpose,
            organizationType: type,
            targetOrganizationId: purpose === 'NEW_ORGANIZATION' ? null : target || null,
            previousApplicationId: previous || null,
            nomineeEmail: purpose === 'CHANGE_REPRESENTATIVE' ? nominee : null,
            data,
          }
        : { expectedVersion: app!.version, data },
    );
    if (!alive.current) return;
    setDirty(false);
    setApp(a);
    setData(a.data);
    setCheck(null);
    setMessage('Đã lưu hồ sơ.');
    if (id === 'new') router.go(view('onboarding', { recordId: a.id }), { guard: false, replace: true });
  }

  async function upload(file: File) {
    if (file.size > 10485760 || !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)) {
      throw new Error('Chỉ nhận PDF, PNG hoặc JPEG, tối đa 10 MiB mỗi tệp.');
    }
    if (data.evidence.length >= 20) throw new Error('Tối đa 20 minh chứng.');
    const form = new FormData();
    form.set('resourceType', 'ORGANIZATION_APPLICATION');
    form.set('resourceId', app!.id);
    form.set('purpose', 'VERIFICATION');
    form.set('file', file);
    const m = await api<Metadata>('/files', { method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() }, body: form });
    if (!alive.current) return;
    setMetadata((old) => ({ ...old, [m.fileId]: m }));
    change({ evidence: [...data.evidence, { fileId: m.fileId, category }] });
    setMessage('Đã tải tệp. Hãy lưu hồ sơ và chờ kiểm tra an toàn.');
  }

  async function transition(submit: boolean) {
    const a = await command<Application>('/organization-applications/' + id + (submit ? '/submit' : '/withdraw'), 'POST', {
      expectedVersion: app!.version,
    });
    if (!alive.current) return;
    setApp(a);
    setData(a.data);
    setDirty(false);
    setCheck(null);
    setMessage(submit ? 'Đã gửi hồ sơ. Quản trị viên sẽ xét duyệt.' : 'Đã rút hồ sơ.');
  }

  const clean =
    data.evidence.length >= 2 &&
    data.evidence.every((e) => metadata[e.fileId]?.scanStatus === 'CLEAN') &&
    ['REGISTRATION', 'REPRESENTATIVE_AUTHORITY'].every((c) => data.evidence.some((e) => e.category === c));

  if (loading) return <p role="status">Đang tải hồ sơ…</p>;
  if (id !== 'new' && !app) {
    return (
      <section className="org-page">
        <p role="alert" className="org-error">
          {message || 'Không thể mở hồ sơ.'}
        </p>
        <a href="/onboarding">Về danh sách</a>
      </section>
    );
  }

  return (
    <section className="org-page org-onb-page">
      <nav className="org-onb-subnav" aria-label="Điều hướng hồ sơ">
        <a className="org-onb-back" href="/onboarding">
          ← Hồ sơ của tôi
        </a>
        {app && (
          <div className="org-onb-tabs">
            <a className={!historyOnly ? 'is-active' : ''} href={'/onboarding/applications/' + id}>
              Thông tin hồ sơ
            </a>
            <a className={historyOnly ? 'is-active' : ''} href={'/onboarding/applications/' + id + '/history'}>
              Lịch sử bản nộp
            </a>
          </div>
        )}
      </nav>

      <header className="org-card org-onb-hero">
        <div className="org-onb-hero-left">
          <span className="org-onb-hero-icon" aria-hidden="true">
            <Icon name="building" size={22} />
          </span>
          <div className="org-onb-hero-copy">
            <h2>{id === 'new' ? 'Tạo hồ sơ tổ chức' : data.registeredName}</h2>
            {app ? (
              <p className="org-onb-hero-meta">
                <span className="org-onb-badge" data-state={app.state}>
                  {states[app.state]} · Phiên bản {app.version} · Bản nộp {app.submissionNo}
                </span>
              </p>
            ) : (
              <p className="org-onb-hero-sub">Điền thông tin tổ chức và lưu bản nháp để tải lên tài liệu minh chứng.</p>
            )}
          </div>
        </div>
        {app?.publicReasonCode && (
          <div className="org-onb-hero-reason" data-state={app.state} role="alert">
            <Icon name={app.state === 'APPROVED' ? 'check-circle' : 'alert'} size={16} />
            <span>
              {formatReason(app.publicReasonCode)}
              {app.missingFields.length > 0 ? ' · ' + app.missingFields.join(', ') : ''}
            </span>
          </div>
        )}
      </header>

      {message && (
        <p role="status" className="org-message">
          {message}
        </p>
      )}
      {conflict && (
        <p className="org-error">
          Dữ liệu đã thay đổi hoặc thao tác không còn hợp lệ. Nội dung chưa gửi vẫn được giữ.{' '}
          <button
            onClick={() => {
              if (!dirty || confirm('Tải lại sẽ bỏ thay đổi chưa lưu. Tiếp tục?')) void run(load);
            }}
          >
            Tải bản mới
          </button>
        </p>
      )}

      {historyOnly ? (
        <div className="org-onb-history-grid">
          <section className="org-card org-onb-section">
            <div className="org-onb-section-head">
              <h3>Các bản đã nộp</h3>
              <span className="org-onb-count">{history.length} bản</span>
            </div>
            {!history.length ? (
              <p className="org-muted">Chưa có bản nộp.</p>
            ) : (
              <div className="org-onb-history-list">
                {history.map((s) => (
                  <article className="org-onb-submission" key={s.submissionNo}>
                    <div className="org-onb-submission-head">
                      <h4>Bản nộp {s.submissionNo}</h4>
                      <span>{new Date(s.submittedAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <p className="org-onb-submission-name">
                      <strong>{s.data.registeredName}</strong> · <code>{s.data.identityKey.code}</code>
                    </p>
                    <p className="org-muted">{s.data.address}</p>
                    <p className="org-muted">{s.data.representativeBasis}</p>
                    {s.data.evidence.length > 0 && (
                      <ul className="org-onb-chip-list">
                        {s.data.evidence.map((e) => (
                          <li key={e.fileId}>
                            <Icon name="file" size={14} />
                            <span>{categories[e.category] || e.category}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="org-card org-onb-section">
            <div className="org-onb-section-head">
              <h3>Lịch sử xử lý</h3>
              <span className="org-onb-count">{events.length} sự kiện</span>
            </div>
            {!events.length ? (
              <p className="org-muted">Chưa có lịch sử xử lý.</p>
            ) : (
              <ul className="org-onb-event-list">
                {events.map((e, i) => (
                  <li key={i}>
                    <strong>{eventsText[e.event] || e.event}</strong>
                    <time>{new Date(e.occurredAt).toLocaleString('vi-VN')}</time>
                    {e.publicReasonCode && <span className="org-onb-event-reason">{formatReason(e.publicReasonCode)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <>
          <form
            className={'org-form org-card org-onb-form' + (!editable ? ' is-readonly' : '')}
            onSubmit={(e) => {
              e.preventDefault();
              void run(save);
            }}
          >
            <fieldset disabled={busy || !editable}>
              {id === 'new' && (
                <div className="org-onb-group">
                  <h3 className="org-onb-group-title">Mục đích đăng ký</h3>
                  <div className="org-onb-grid-2">
                    <label>
                      Loại hồ sơ
                      <select
                        value={purpose}
                        onChange={(e) => {
                          setPurpose(e.target.value);
                          setTarget('');
                          setDirty(true);
                        }}
                      >
                        <option value="NEW_ORGANIZATION">Đăng ký tổ chức mới</option>
                        <option value="JOIN_REPRESENTATIVE">Xin tư cách đại diện / phục hồi người phụ trách</option>
                        <option value="CHANGE_REPRESENTATIVE">Thay người đại diện</option>
                        <option value="CHANGE_IDENTITY">Cập nhật định danh tổ chức</option>
                        <option value="RESTORE">Khôi phục tổ chức bị đình chỉ</option>
                      </select>
                    </label>
                    <label>
                      Tham chiếu hồ sơ cũ đã kết thúc (không bắt buộc)
                      <input
                        value={previous}
                        onChange={(e) => {
                          setPrevious(e.target.value);
                          setDirty(true);
                        }}
                      />
                    </label>
                    {purpose !== 'NEW_ORGANIZATION' && (
                      <label className="org-onb-span-2">
                        Tổ chức liên quan
                        <select
                          value={target}
                          onChange={(e) => {
                            setTarget(e.target.value);
                            setDirty(true);
                          }}
                          required={purpose === 'CHANGE_IDENTITY'}
                        >
                          <option value="">Nhờ quản trị viên đối chiếu bằng mã định danh trong hồ sơ</option>
                          {organizations
                            .filter((o) => o.type === type)
                            .map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.name} · {o.status}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    {purpose === 'CHANGE_REPRESENTATIVE' && (
                      <label className="org-onb-span-2">
                        Email người được đề nghị làm đại diện
                        <input
                          required
                          type="email"
                          value={nominee}
                          onChange={(e) => {
                            setNominee(e.target.value);
                            setDirty(true);
                          }}
                        />
                        <small>Người được đề nghị đăng nhập và đồng ý ở mục Đề nghị đại diện trước khi bạn gửi hồ sơ.</small>
                      </label>
                    )}
                  </div>
                </div>
              )}

              <div className="org-onb-group">
                <h3 className="org-onb-group-title">Thông tin định danh tổ chức</h3>
                <div className="org-onb-grid-2">
                  <label>
                    Loại tổ chức
                    <select
                      aria-label="Loại tổ chức"
                      disabled={id !== 'new'}
                      value={type}
                      onChange={(e) => {
                        setType(e.target.value);
                        change({ identityKey: { code: '', namespace: e.target.value === 'ENTERPRISE' ? 'ENTERPRISE_REG_CODE' : 'SCHOOL_AUTHORITY_CODE' } });
                      }}
                    >
                      <option value="ENTERPRISE">Doanh nghiệp</option>
                      <option value="UNIVERSITY">Nhà trường</option>
                    </select>
                  </label>
                  <label>
                    {type === 'ENTERPRISE' ? 'Mã số thuế / mã đăng ký' : 'Mã cơ quan quản lý trường'}
                    <input
                      required
                      minLength={2}
                      maxLength={64}
                      pattern={'[A-Z0-9][A-Z0-9._:\\/\\-]{1,63}'}
                      value={data.identityKey.code}
                      onChange={(e) => change({ identityKey: { ...data.identityKey, code: e.target.value.toUpperCase() } })}
                    />
                  </label>
                  <label className="org-onb-span-2">
                    Tên đăng ký
                    <input required maxLength={200} value={data.registeredName} onChange={(e) => change({ registeredName: e.target.value })} />
                  </label>
                  <label className="org-onb-span-2">
                    Địa chỉ
                    <textarea required maxLength={500} value={data.address} onChange={(e) => change({ address: e.target.value })} />
                  </label>
                  <label>
                    Website (không bắt buộc)
                    <input type="url" maxLength={2048} placeholder="Chưa cập nhật" value={data.website || ''} onChange={(e) => change({ website: e.target.value || null })} />
                  </label>
                  <label>
                    Chính sách hồ sơ
                    <select aria-label="Chính sách hồ sơ" value={data.policyVersion} onChange={(e) => change({ policyVersion: e.target.value })}>
                      <option value="ORG-OPERATIONAL-2">Hồ sơ vận hành — cần dữ liệu thật hoặc kiểm tra độc lập</option>
                      <option value="ORG-DEMO-2">Hồ sơ minh họa — dữ liệu MOCK được gắn nhãn</option>
                      {['ORG-DEMO-1', 'ORG-OPERATIONAL-1'].includes(data.policyVersion) && (
                        <option value={data.policyVersion}>{data.policyVersion} (chính sách đã lưu)</option>
                      )}
                    </select>
                  </label>
                </div>
              </div>

              <div className="org-onb-group">
                <h3 className="org-onb-group-title">Thông tin liên hệ & Quyền đại diện</h3>
                <div className="org-onb-grid-2">
                  <label>
                    Người liên hệ
                    <input required minLength={2} maxLength={150} value={data.contactName} onChange={(e) => change({ contactName: e.target.value })} />
                  </label>
                  <label>
                    Điện thoại
                    <input required pattern={'[+0-9 \\(\\)\\-]{7,25}'} value={data.contactPhone} onChange={(e) => change({ contactPhone: e.target.value })} />
                  </label>
                  <label className="org-onb-span-2">
                    Email liên hệ
                    <input required type="email" maxLength={254} value={data.contactEmail} onChange={(e) => change({ contactEmail: e.target.value })} />
                  </label>
                  <label className="org-onb-span-2">
                    Căn cứ quyền đại diện
                    <textarea required minLength={10} maxLength={2000} value={data.representativeBasis} onChange={(e) => change({ representativeBasis: e.target.value })} />
                  </label>
                  <label className="org-onb-span-2">
                    <input type="checkbox" checked={data.representationConsent} onChange={(e) => change({ representationConsent: e.target.checked })} /> Tôi xác nhận quyền đại diện và chịu trách nhiệm về hồ sơ.
                  </label>
                </div>
              </div>

              {editable && (
                <div className="org-onb-form-foot">
                  <button>{busy ? 'Đang lưu…' : id === 'new' ? 'Lưu hồ sơ để tải minh chứng' : 'Lưu thay đổi'}</button>
                </div>
              )}
            </fieldset>
          </form>

          {app && (
            <div className="org-onb-side-grid">
              <section className="org-card org-onb-section">
                <div className="org-onb-section-head">
                  <h3>Minh chứng quyền đại diện</h3>
                  <span className="org-onb-count">{data.evidence.length} tệp</span>
                </div>
                <p className="org-muted">PDF, PNG, JPEG tối đa 10 MiB/tệp; tối đa 20 tệp. Cần hai tệp riêng cho giấy đăng ký và quyền đại diện.</p>
                {editable && (
                  <div className="org-form org-onb-upload-row">
                    <label>
                      Loại minh chứng
                      <select aria-label="Loại minh chứng" value={category} onChange={(e) => setCategory(e.target.value)} disabled={busy}>
                        {Object.entries(categories)
                          .filter(([c]) => c !== 'RESTORE_REMEDIATION' || app.purpose === 'RESTORE')
                          .map(([c, t]) => (
                            <option key={c} value={c}>
                              {t}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Chọn tệp
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        disabled={busy || data.evidence.length >= 20}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void run(() => upload(file));
                        }}
                      />
                    </label>
                    {busy && <progress aria-label="Đang xử lý minh chứng" />}
                  </div>
                )}
                {data.evidence.length === 0 ? (
                  <p className="org-muted">Chưa có tài liệu minh chứng đính kèm.</p>
                ) : (
                  <ul className="org-onb-file-list">
                    {data.evidence.map((e) => {
                      const scan = metadata[e.fileId]?.scanStatus;
                      return (
                        <li key={e.fileId}>
                          <div className="org-onb-file-info">
                            <strong>{categories[e.category] || e.category}</strong>
                            <span>{metadata[e.fileId]?.originalName || e.fileId}</span>
                            <span className="org-onb-scan" data-scan={scan || 'PENDING'}>
                              {scan === 'CLEAN' ? 'Đạt kiểm tra an toàn' : scan === 'REJECTED' ? 'Tệp bị từ chối' : 'Đang kiểm tra an toàn'}
                            </span>
                          </div>
                          <div className="org-onb-file-actions">
                            <button
                              type="button"
                              className="org-onb-secondary-btn"
                              disabled={busy || scan !== 'CLEAN'}
                              onClick={() =>
                                void run(async () => {
                                  const blob = await apiBlob('/files/' + e.fileId + '/content');
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = metadata[e.fileId]?.originalName || 'minh-chung';
                                  a.click();
                                  setTimeout(() => URL.revokeObjectURL(url), 30000);
                                })
                              }
                            >
                              Tải xuống
                            </button>
                            {editable && (
                              <button
                                type="button"
                                className="org-onb-danger-btn"
                                disabled={busy}
                                onClick={() => change({ evidence: data.evidence.filter((x) => x.fileId !== e.fileId) })}
                              >
                                Bỏ khỏi hồ sơ
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {app&&app.organizationType==='ENTERPRISE'&&<RegistrationSignatureSection applicationId={app.id} version={app.version} taxCode={app.data.identityKey.code}/>}
            <section className="org-card org-onb-section">
                <div className="org-onb-section-head">
                  <h3>Kết quả kiểm tra hỗ trợ</h3>
                  {type === 'ENTERPRISE' && editable && (
                    <button
                      type="button"
                      className="org-onb-secondary-btn"
                      disabled={busy || dirty}
                      onClick={() =>
                        void run(async () => {
                          setCheck(await command<Check>('/organization-applications/' + id + '/tax-lookups', 'POST', { expectedVersion: app.version }));
                        })
                      }
                    >
                      Đối chiếu MST theo bản đã lưu
                    </button>
                  )}
                </div>
                <p className="org-muted">Kết quả MST và kiểm tra an toàn chưa xác nhận quyền đại diện. Quản trị viên quyết định trên hồ sơ đã nộp.</p>
                {check ? (
                  <>
                    <p className="org-onb-check-meta">
                      {check.state === 'COMPLETED' ? 'Đã kiểm tra' : check.state === 'FAILED' ? 'Không thể hoàn tất kiểm tra' : 'Đang kiểm tra'} · Lần thử{' '}
                      {check.attemptCount}/4 · {check.context.inputKind === 'DRAFT' ? 'Bản nháp' : 'Bản nộp ' + check.context.submissionNo} · Phiên bản{' '}
                      {check.context.inputVersion}
                    </p>
                    <ul className="org-onb-check-list">
                      {check.results.map((r) => (
                        <li key={r.checkType}>
                          <div className="org-onb-check-row">
                            <span>{checkTypes[r.checkType] || r.checkType}</span>
                            <span className="org-onb-outcome" data-outcome={r.outcome}>
                              {outcomes[r.outcome] || r.outcome}
                            </span>
                          </div>
                          <small>
                            {r.sourceMode === 'MOCK' ? 'Minh họa (MOCK)' : r.sourceMode === 'LIVE' ? 'Nguồn trực tuyến' : 'Đối chiếu độc lập'}
                            {r.provider ? ' · ' + r.provider : ''}
                          </small>
                          {r.reasonCode === 'SOURCE_MODE_MISMATCH' && (
                            <p className="org-onb-check-warn">Chính sách vận hành cần nguồn thật hoặc quản trị viên đối chiếu độc lập; dữ liệu minh họa chưa đáp ứng.</p>
                          )}
                          {r.sourceName && (
                            <p className="org-muted">
                              {r.sourceName} · {r.sourceAddress}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="org-muted">Chưa có bản kiểm tra hỗ trợ cho phiên bản này.</p>
                )}
              </section>
            </div>
          )}

          {app && notices.length > 0 && (
            <section className="org-card org-onb-section">
              <div className="org-onb-section-head">
                <h3>Thư thông báo</h3>
                <span className="org-onb-count">{notices.length} thư</span>
              </div>
              <ul className="org-onb-notice-list">
                {notices.map((n) => (
                  <li key={n.id}>
                    <span className="org-onb-badge" data-state={n.state === 'SENT' ? 'APPROVED' : n.state === 'FAILED' ? 'REJECTED' : 'DRAFT'}>
                      {n.state === 'SENT' ? 'Đã gửi' : n.state === 'FAILED' ? 'Gửi chưa thành công' : n.state === 'CANCELLED' ? 'Đã hủy' : 'Đang gửi'}
                    </span>
                    <span className="org-muted">{n.attempts}/4 lần thử</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {app && (editable || ['DRAFT', 'NEEDS_CHANGES', 'SUBMITTED'].includes(app.state)) && (
            <div className="org-card org-onb-submit-bar">
              {editable && (dirty || !clean) && (
                <small className="org-muted">
                  {dirty ? 'Lưu thay đổi trước khi gửi.' : 'Chờ tất cả minh chứng đạt kiểm tra an toàn và đủ hai loại bắt buộc.'}
                </small>
              )}
              <div className="org-onb-submit-actions">
                {['DRAFT', 'NEEDS_CHANGES', 'SUBMITTED'].includes(app.state) && (
                  <button
                    type="button"
                    className="org-onb-danger-btn"
                    disabled={busy || dirty}
                    onClick={() => {
                      if (confirm('Rút hồ sơ này?')) void run(() => transition(false));
                    }}
                  >
                    Rút hồ sơ
                  </button>
                )}
                {editable && (
                  <button disabled={busy || dirty || !clean || !data.representationConsent} onClick={() => void run(() => transition(true))}>
                    Gửi hồ sơ xét duyệt
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

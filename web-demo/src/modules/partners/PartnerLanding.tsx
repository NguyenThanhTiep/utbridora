import { useRef, useState } from 'react';
import { Icon } from '../../components';
import connectionArtwork from '../../assets/partners/partner-connection.png';
import { usePartnerMotion } from './usePartnerMotion';
import { usePartnerNavigation } from './usePartnerNavigation';
import './partner-landing.css';
import './partner-motion.css';

const benefits = [
  { icon: 'graduation', title: 'Gắn đào tạo với thực tiễn', body: 'Kết nối cơ hội thực tập, dự án và trải nghiệm nghề nghiệp phù hợp.' },
  { icon: 'users', title: 'Tiếp cận nguồn nhân lực', body: 'Kết nối nhà trường và doanh nghiệp cùng phát triển năng lực sinh viên.' },
  { icon: 'layers', title: 'Hợp tác đa dạng', body: 'Mở rộng kết nối trong đào tạo, nghiên cứu và các chương trình chung.' },
  { icon: 'activity', title: 'Lan tỏa giá trị và thương hiệu', body: 'Chủ động giới thiệu thế mạnh và lựa chọn thông tin được công bố.' },
];
const steps = [
  { icon: 'user', title: 'Đăng ký tài khoản', body: 'Tạo tài khoản và xác thực email để bắt đầu khám phá.' },
  { icon: 'file', title: 'Hoàn thiện hồ sơ tổ chức', body: 'Giới thiệu tổ chức, thế mạnh và nhu cầu hợp tác.' },
  { icon: 'shield', title: 'Xác minh bởi trường & nền tảng', body: 'Quyền đại diện, xác minh theo trường và duyệt hợp tác được xét riêng.' },
  { icon: 'handshake', title: 'Kết nối và hợp tác', body: 'Tìm đối tác phù hợp, trao đổi và triển khai chương trình hợp tác.' },
];
const navigation = [
  { href: '#tong-quan', icon: 'grid', label: 'Tổng quan' },
  { href: '#loi-ich', icon: 'layers', label: 'Vì sao tham gia' },
  { href: '/mang-luoi-doi-tac', icon: 'users', label: 'Mạng lưới đối tác' },
  { href: '#quy-trinh', icon: 'shield', label: 'Quy trình hợp tác' },
  { href: '/partners/discovery', icon: 'search', label: 'Khám phá đối tác' },
];

function ProcessIcon({ name }: { name: string }) {
  if (name !== 'handshake') return <Icon name={name} size={31} />;
  return <svg className="icon" width="31" height="31" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m11 17 2 2a1 1 0 1 0 3-3m-2-2 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 2 .06L21 4" />
    <path d="m21 3 1 11h-2l-2 2M3 3 2 14h2l5 5a1 1 0 0 0 3-3M3 4l1.47.85a3 3 0 0 0 3 0l.47-.28a5.79 5.79 0 0 1 3.3-.73" />
  </svg>;
}

/** User-supplied artwork, bundled locally so the public page needs no image service. */
function PartnerIllustration() {
  return <div className="public-illustration" role="img" aria-label="Minh họa nhà trường và doanh nghiệp bắt tay hợp tác qua UT.Bridora">
    <img className="public-hero-artwork" src={connectionArtwork} alt="" width={2149} height={732} fetchPriority="high" decoding="async" />
    <div className="public-bubbles" aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => <span key={index} className={`public-bubble public-bubble-${index + 1}`} />)}
    </div>
    <div className="public-network-node" aria-hidden="true">
      <span className="public-network-orbit" />
      <span className="public-network-ring" />
      <span className="public-network-monogram">U</span>
      <b>UT.Bridora</b>
    </div>
  </div>;
}

export function PartnerLanding() {
  const motionRoot = usePartnerMotion();
  const { activeHref, selectHref } = usePartnerNavigation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  return <div className="partner-public" ref={motionRoot}>
    <a className="public-skip" href="#tong-quan">Đến nội dung chính</a>
    <header className="public-nav" onKeyDown={event => {
      if (event.key === 'Escape' && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); }
    }}>
      <div className="public-nav-inner">
        <a className="public-brand" href="/mang-luoi-doi-tac"><span aria-hidden="true">U</span>UT.Bridora</a>
        <button ref={menuButton} className="public-menu-toggle" type="button" aria-label="Điều hướng mạng lưới" aria-expanded={menuOpen} aria-controls="public-navigation" onClick={() => setMenuOpen(open => !open)}><Icon name={menuOpen ? 'close' : 'menu'} /></button>
        <nav id="public-navigation" className={menuOpen ? 'is-open' : ''} aria-label="Điều hướng mạng lưới">
          {navigation.map(item => <a key={item.href} href={item.href} aria-current={activeHref === item.href ? item.href.startsWith('#') ? 'location' : 'page' : undefined} onClick={event => {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            if (item.href === '/mang-luoi-doi-tac') {
              event.preventDefault();
              if (window.location.hash) window.history.pushState(null, '', item.href);
              selectHref(item.href);
              window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
              setMenuOpen(false);
              return;
            }
            selectHref(item.href);
            setMenuOpen(false);
          }}><Icon name={item.icon} size={18} />{item.label}</a>)}
        </nav>
        <div className="public-nav-actions">
          <a className="public-button public-button-outline" href="/dang-nhap"><Icon name="logout" size={18} />Đăng nhập</a>
          <a className="public-button public-button-light" href="/dang-ky-to-chuc"><Icon name="user" size={18} />Đăng ký</a>
        </div>
      </div>
    </header>
    <main>
      <section id="tong-quan" className="public-hero" aria-labelledby="public-title">
        <div className="public-hero-copy">
          <p className="public-kicker">UT.BRIDORA – KẾT NỐI ĐÀO TẠO VÀ THỰC TIỄN</p>
          <h1 id="public-title">Mạng lưới đối tác<br /><span>Nhà trường – Doanh nghiệp</span></h1>
          <span className="public-heading-rule" aria-hidden="true" />
          <p className="public-description">Kết nối nhà trường và doanh nghiệp trong đào tạo, thực tập và dự án. Cùng phát triển nguồn nhân lực và mở rộng cơ hội hợp tác.</p>
          <div className="public-actions">
            <a className="public-button" href="/dang-ky-to-chuc"><Icon name="user" />Đăng ký tham gia miễn phí<Icon name="arrow-right" size={18} /></a>
            <a className="public-button public-button-secondary" href="/dang-nhap"><Icon name="logout" />Đăng nhập</a>
          </div>
          <p className="public-note"><Icon name="shield" size={16} /><span>Xác thực email để khám phá hồ sơ được chia sẻ. Quyền đại diện và kết nối được xét riêng.</span></p>
        </div>
        <PartnerIllustration />
      </section>
      <section id="loi-ich" className="public-benefits" aria-labelledby="public-benefits-title">
        <div className="public-section-intro public-reveal-item"><h2 id="public-benefits-title">Vì sao nên tham gia mạng lưới đối tác?</h2><span className="public-heading-rule" aria-hidden="true" /></div>
        <div className="public-benefit-grid">
          {benefits.map(item => <article className="public-benefit public-reveal-item" key={item.title}><span className="public-icon-tile"><Icon name={item.icon} size={27} /></span><div><h3>{item.title}</h3><p>{item.body}</p></div></article>)}
        </div>
      </section>
      <section id="quy-trinh" className="public-steps" aria-labelledby="public-steps-title">
        <div className="public-section-intro public-reveal-item"><h2 id="public-steps-title">Quy trình hợp tác trên UT.Bridora</h2><span className="public-heading-rule" aria-hidden="true" /><p>Đơn giản, minh bạch và hiệu quả.</p></div>
        <ol>
          {steps.map((item, index) => <li className="public-reveal-item" key={item.title}>
            <span className="public-step-icon"><ProcessIcon name={item.icon} /></span>
            <div className="public-step-copy"><span className="public-step-number" aria-hidden="true">{index + 1}</span><div><h3>{item.title}</h3><p>{item.body}</p></div></div>
            {index < steps.length - 1 && <Icon name="chevron-right" className="public-step-chevron" size={23} />}
          </li>)}
        </ol>
      </section>
      <section className="public-cta public-reveal-item" aria-labelledby="public-cta-title">
        <div><h2 id="public-cta-title">Sẵn sàng trở thành đối tác của UT.Bridora?</h2><p>Đăng ký để kết nối, hợp tác và cùng phát triển nguồn nhân lực tương lai.</p></div>
        <div className="public-actions">
          <a className="public-button public-button-light" href="/dang-ky-to-chuc"><Icon name="user" />Đăng ký miễn phí<Icon name="arrow-right" size={18} /></a>
          <a className="public-button public-button-outline" href="/dang-nhap"><Icon name="logout" />Đăng nhập</a>
        </div>
      </section>
    </main>
    <footer className="public-footer"><Icon name="shield" size={15} /><p>UT.Bridora · Không công bố danh bạ riêng tư cho khách chưa đăng nhập.</p></footer>
  </div>;
}

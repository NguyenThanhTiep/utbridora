(() => {
  const root = document.getElementById('danh-gia');
  const track = root.querySelector('.ur-track');
  const listStatus = root.querySelector('.ur-note');
  const pagination = root.querySelector('.ur-pagination');
  const range = root.querySelector('.ur-range');
  const arrows = [...root.querySelectorAll('[data-ur-step]')];
  const dialog = document.getElementById('ur-dialog');
  const form = document.getElementById('ur-form');
  const fields = document.getElementById('ur-fields');
  const login = document.getElementById('ur-login');
  const status = document.getElementById('ur-status');
  const audience = document.getElementById('ur-role');
  const attributionChoice = document.getElementById('ur-attribution-choice');
  const attributionPreview = document.getElementById('ur-attribution-preview');
  const publicName = document.getElementById('ur-public-name');
  const message = document.getElementById('ur-message');
  const ratings = document.getElementById('ur-rating');
  const submit = form.querySelector('button[type="submit"]');
  const endpoint = '/api/v1/community-reviews';
  const labels = { SCHOOL_STAFF: 'Nhà trường', ENTERPRISE: 'Doanh nghiệp', STUDENT: 'Sinh viên' };
  const icons = {
    SCHOOL_STAFF: '<path d="m2 9 10-5 10 5-10 5zM5 11v6q7 6 14 0v-6M22 9v7"/>',
    ENTERPRISE: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 13h18M10 13v3h4v-3"/>',
    STUDENT: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/>',
  };
  let reviews = [];
  let filterAudience = 'ALL';
  let filterRating = 0;
  let firstReview = 0;
  let pageSize = 0;
  let score = 0;
  let busy = false;
  let ownedRequest = 0;
  let attributions = [];

  // Build filter bar (Phân loại + 1–5 sao) above .ur-track
  const filterBar = document.createElement('div');
  filterBar.className = 'ur-filter-bar';

  const audienceGroup = document.createElement('div');
  audienceGroup.className = 'ur-filter-group';
  audienceGroup.setAttribute('role', 'group');
  audienceGroup.setAttribute('aria-label', 'Lọc theo phân loại');

  const audienceButtons = [
    { key: 'ALL', text: 'Tất cả' },
    { key: 'SCHOOL_STAFF', text: 'Nhà trường' },
    { key: 'ENTERPRISE', text: 'Doanh nghiệp' },
    { key: 'STUDENT', text: 'Sinh viên' },
  ].map(({ key, text }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ur-filter-chip';
    btn.dataset.urAudience = key;
    btn.setAttribute('aria-pressed', String(key === 'ALL'));
    btn.textContent = text;
    btn.addEventListener('click', () => {
      filterAudience = key;
      firstReview = 0;
      syncFilters();
      render();
    });
    audienceGroup.append(btn);
    return btn;
  });

  const starGroup = document.createElement('div');
  starGroup.className = 'ur-filter-group ur-star-filters';
  starGroup.setAttribute('role', 'group');
  starGroup.setAttribute('aria-label', 'Lọc theo số sao');

  const starButtons = [0, 5, 4, 3, 2, 1].map(star => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ur-filter-chip ur-star-chip';
    btn.dataset.urStar = String(star);
    btn.setAttribute('aria-pressed', String(star === 0));
    btn.textContent = star === 0 ? 'Tất cả sao' : `${star} ★`;
    btn.addEventListener('click', () => {
      filterRating = star;
      firstReview = 0;
      syncFilters();
      render();
    });
    starGroup.append(btn);
    return btn;
  });

  filterBar.append(audienceGroup, starGroup);
  track.parentElement.insertBefore(filterBar, track);

  function syncFilters() {
    audienceButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.urAudience === filterAudience));
    });
    starButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.urStar) === filterRating));
    });
  }

  function filteredReviews() {
    return reviews.filter(r =>
      (filterAudience === 'ALL' || r.audience === filterAudience)
      && (filterRating === 0 || r.rating === filterRating)
    );
  }

  function card(review) {
    const item = document.createElement('article');
    item.className = 'ur-card';
    item.innerHTML = '<div class="ur-id"><span class="ur-icon"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></span><div class="ur-identity"><strong class="ur-name"></strong><span class="ur-role" hidden></span></div></div><div class="ur-stars" role="img"></div><p class="ur-text"></p>';
    item.querySelector('svg').innerHTML = icons[review.audience] ?? '';
    const label = labels[review.audience];
    item.querySelector('.ur-name').textContent = review.publicName || label;
    if (review.publicName) {
      const role = item.querySelector('.ur-role');
      role.textContent = label;
      role.hidden = false;
    }
    const stars = item.querySelector('.ur-stars');
    stars.textContent = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
    stars.setAttribute('aria-label', review.rating + ' trên 5 sao');
    item.querySelector('.ur-text').textContent = review.message;
    return item;
  }

  function render() {
    const visible = filteredReviews();
    pageSize = Number(getComputedStyle(track).getPropertyValue('--ur-columns')) || 1;
    if (firstReview >= visible.length) firstReview = 0;
    firstReview = Math.floor(firstReview / pageSize) * pageSize;
    const end = Math.min(firstReview + pageSize, visible.length);
    track.replaceChildren(...visible.slice(firstReview, end).map(card));
    pagination.hidden = visible.length <= pageSize;
    const shown = end === firstReview + 1 ? String(end) : `${firstReview + 1}–${end}`;
    range.textContent = visible.length ? `${shown} / ${visible.length} đánh giá` : '';
    arrows[0].disabled = firstReview === 0;
    arrows[1].disabled = end === visible.length;
    if (!reviews.length) {
      listStatus.textContent = 'Chưa có đánh giá được công bố.';
    } else if (!visible.length) {
      listStatus.textContent = 'Chưa có đánh giá nào khớp bộ lọc đã chọn.';
    } else {
      listStatus.textContent = '';
    }
  }

  async function load() {
    try {
      const response = await fetch(endpoint, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      reviews = await response.json();
      render();
    } catch {
      listStatus.textContent = 'Không tải được đánh giá. Vui lòng tải lại trang.';
    }
  }

  function move(direction) {
    const visible = filteredReviews();
    const next = firstReview + pageSize * direction;
    if (next < 0 || next >= visible.length) return;
    firstReview = next;
    render();
  }

  function setScore(value) {
    score = value;
    [...ratings.children].forEach((button, index) => {
      button.textContent = index < value ? '★' : '☆';
      button.setAttribute('aria-pressed', String(index + 1 === value));
    });
  }

  for (let rating = 1; rating <= 5; rating += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', rating + ' sao');
    button.addEventListener('click', () => setScore(rating));
    ratings.append(button);
  }
  setScore(0);
  arrows.forEach(button => button.addEventListener('click', () => move(Number(button.dataset.urStep))));
  addEventListener('resize', () => {
    if (Number(getComputedStyle(track).getPropertyValue('--ur-columns')) !== pageSize) render();
  });

  function signIn() {
    fields.hidden = true;
    login.hidden = false;
    status.textContent = 'Đăng nhập để gửi đánh giá bằng tài khoản UTBridora.';
  }

  function selectedAttribution() {
    return audience.value === '' ? undefined : attributions[Number(audience.value)];
  }

  function previewAttribution() {
    const attribution = selectedAttribution();
    publicName.textContent = attribution?.publicName ?? '';
    attributionPreview.hidden = !attribution;
  }

  function setAttributions(choices, review) {
    attributions = choices;
    audience.replaceChildren(...choices.map((choice, index) =>
      new Option(labels[choice.audience] + ' · ' + choice.publicName, String(index))));
    const multiple = choices.length > 1;
    attributionChoice.hidden = !multiple;
    audience.disabled = !multiple;
    if (multiple) {
      const placeholder = new Option('Chọn tên hiển thị', '');
      placeholder.disabled = true;
      audience.prepend(placeholder);
      const previous = choices.findIndex(choice => review && choice.audience === review.audience
        && choice.organizationId === review.organizationId);
      audience.value = previous < 0 ? '' : String(previous);
    }
    previewAttribution();
  }

  audience.addEventListener('change', previewAttribution);

  async function open() {
    const request = ++ownedRequest;
    fields.hidden = true;
    login.hidden = true;
    status.textContent = 'Đang kiểm tra tài khoản…';
    if (!dialog.open) dialog.showModal();
    try {
      const response = await fetch(endpoint + '/mine', { cache: 'no-store' });
      if (request !== ownedRequest || !dialog.open) return;
      if (response.status === 401) return signIn();
      if (!response.ok) throw new Error();
      const { attributions: choices, review } = await response.json();
      if (request !== ownedRequest || !dialog.open) return;
      if (review?.status === 'PUBLISHED') {
        status.textContent = 'Đánh giá của bạn đã được công bố.';
      } else if (!choices.length) {
        status.textContent = 'Tài khoản chưa có quyền gửi đánh giá. Bạn cần là sinh viên, có quyền đại diện tổ chức hoặc có phân công nhân sự còn hiệu lực.';
      } else {
        setAttributions(choices, review);
        message.value = review?.message ?? '';
        setScore(review?.rating ?? 0);
        fields.hidden = false;
        status.textContent = review ? 'Đánh giá trước đã được ẩn. Bạn có thể chỉnh sửa và gửi lại.' : '';
      }
    } catch {
      if (request === ownedRequest && dialog.open) status.textContent = 'Không kiểm tra được tài khoản. Hãy đóng và mở lại biểu mẫu.';
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || fields.hidden) return;
    const attribution = selectedAttribution();
    if (!attribution) {
      status.textContent = 'Hãy chọn tên hiển thị công khai.';
      return;
    }
    const text = message.value.trim();
    if (!score || text.length < 5) {
      status.textContent = 'Hãy chọn số sao và nhập ít nhất 5 ký tự.';
      return;
    }
    busy = true;
    submit.disabled = true;
    status.textContent = 'Đang gửi đánh giá…';
    try {
      const csrfResponse = await fetch('/api/v1/auth/csrf', { cache: 'no-store' });
      if (!csrfResponse.ok) throw new Error();
      const { headerName, token } = await csrfResponse.json();
      const response = await fetch(endpoint + '/mine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [headerName]: token },
        body: JSON.stringify({
          audience: attribution.audience,
          organizationId: attribution.organizationId,
          rating: score,
          message: text,
        }),
      });
      if (response.status === 401) return signIn();
      if (response.status === 409) return await open();
      if (response.status === 403) {
        status.textContent = 'Không thể gửi bằng phiên hoặc vai trò hiện tại. Hãy mở lại biểu mẫu để kiểm tra tài khoản.';
        return;
      }
      if (!response.ok) throw new Error();
      fields.hidden = true;
      status.textContent = 'Cảm ơn bạn! Đánh giá đã được công bố ngay.';
      filterAudience = 'ALL';
      filterRating = 0;
      firstReview = 0;
      syncFilters();
      await load();
    } catch {
      status.textContent = 'Chưa thể xác nhận đã gửi. Bạn có thể thử lại.';
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });

  document.getElementById('ur-open').addEventListener('click', open);
  dialog.querySelector('.ur-close').addEventListener('click', () => dialog.close());
  void load();
  const url = new URL(location.href);
  if (url.searchParams.get('viet-danh-gia') === '1') {
    url.searchParams.delete('viet-danh-gia');
    history.replaceState(history.state, '', url);
    if (document.documentElement.classList.contains('ut-intro-running')) {
      document.addEventListener('ut-intro-done', open, { once: true });
    } else void open();
  }
})();

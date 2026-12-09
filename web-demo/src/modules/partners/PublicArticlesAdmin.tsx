import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { api, send } from '../../api';
import { Icon } from '../../components';
import { askConfirm } from '../../confirm';
import './public-articles-admin.css';

export type ArticleCategory = 'hop-tac' | 'dao-tao' | 'sinh-vien';
export type ArticleStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export type PublicArticle = {
  id: string;
  category: ArticleCategory;
  title: string;
  summary: string;
  content: string;
  coverUrl: string;
  photoCredit: string;
  featured: boolean;
  status: ArticleStatus;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};

type FormState = {
  id: string | null;
  category: ArticleCategory;
  title: string;
  summary: string;
  content: string;
  coverUrl: string;
  photoCredit: string;
  featured: boolean;
  status: ArticleStatus;
  displayOrder: number;
};

const CATEGORIES: { id: ArticleCategory; label: string }[] = [
  { id: 'hop-tac', label: 'Hợp tác' },
  { id: 'dao-tao', label: 'Đào tạo' },
  { id: 'sinh-vien', label: 'Sinh viên' },
];

const STATUS_META: Record<ArticleStatus, { label: string; tone: string }> = {
  PUBLISHED: { label: 'Đang hiển thị', tone: 'published' },
  DRAFT: { label: 'Bản nháp', tone: 'draft' },
  ARCHIVED: { label: 'Đã lưu trữ', tone: 'archived' },
};

const CATEGORY_LABEL: Record<ArticleCategory, string> = {
  'hop-tac': 'Hợp tác',
  'dao-tao': 'Đào tạo',
  'sinh-vien': 'Sinh viên',
};

const emptyForm = (): FormState => ({
  id: null,
  category: 'hop-tac',
  title: '',
  summary: '',
  content: '',
  coverUrl: '',
  photoCredit: '',
  featured: false,
  status: 'PUBLISHED',
  displayOrder: 0,
});

function formatDate(value: string | null) {
  if (!value) return 'Chưa xuất bản';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function PublicArticlesAdmin() {
  const [articles, setArticles] = useState<PublicArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [categoryFilter, setCategoryFilter] = useState<'all' | ArticleCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ArticleStatus>('all');
  const [query, setQuery] = useState('');

  const [composerOpen, setComposerOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api<PublicArticle[]>('/admin/public-articles');
      setArticles(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải danh sách bài viết.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const stats = useMemo(() => ({
    total: articles.length,
    published: articles.filter((a) => a.status === 'PUBLISHED').length,
    draft: articles.filter((a) => a.status === 'DRAFT').length,
    featured: articles.filter((a) => a.featured && a.status === 'PUBLISHED').length,
  }), [articles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q && !`${a.title} ${a.summary} ${a.content}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [articles, categoryFilter, statusFilter, query]);

  const openCreate = () => {
    setForm(emptyForm());
    setFormError('');
    setComposerOpen(true);
  };

  const openEdit = (article: PublicArticle) => {
    setForm({
      id: article.id,
      category: article.category,
      title: article.title,
      summary: article.summary,
      content: article.content,
      coverUrl: article.coverUrl,
      photoCredit: article.photoCredit || '',
      featured: article.featured,
      status: article.status,
      displayOrder: article.displayOrder,
    });
    setFormError('');
    setComposerOpen(true);
  };

  const closeComposer = () => {
    if (saving || uploading) return;
    setComposerOpen(false);
    setFormError('');
  };

  const normalizeCoverFile = async (file: File): Promise<File> => {
    const needsConvert = !['image/jpeg', 'image/png'].includes(file.type) || file.size > 1.5 * 1024 * 1024;
    if (!needsConvert) return file;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không đọc được ảnh đã chọn.'));
        el.src = url;
      });
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (!blob) return file;
      return new File([blob], 'cover.jpg', { type: 'image/jpeg' });
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleUploadCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Vui lòng chọn tệp hình ảnh (PNG, JPG hoặc WebP).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setFormError('Ảnh bìa vượt quá dung lượng tối đa 15MB.');
      return;
    }
    setUploading(true);
    setFormError('');
    try {
      const ready = await normalizeCoverFile(file);
      const fd = new FormData();
      fd.append('file', ready);
      const uploaded = await api<{ id: string; coverUrl: string }>('/admin/public-articles/covers', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, coverUrl: uploaded.coverUrl }));
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Không thể tải ảnh bìa lên. Vui lòng thử lại.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: FormEvent, overrideStatus?: ArticleStatus) => {
    e.preventDefault();
    const targetStatus = overrideStatus ?? form.status;
    if (form.title.trim().length < 2) {
      setFormError('Vui lòng nhập tiêu đề bài viết.');
      return;
    }
    if (form.summary.trim().length < 2) {
      setFormError('Vui lòng nhập tóm tắt ngắn.');
      return;
    }
    if (form.content.trim().length < 2) {
      setFormError('Vui lòng nhập nội dung bài viết.');
      return;
    }
    if (!form.coverUrl.trim()) {
      setFormError('Vui lòng chọn hoặc tải lên ảnh bìa.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        category: form.category,
        title: form.title.trim(),
        summary: form.summary.trim(),
        content: form.content.trim(),
        coverUrl: form.coverUrl.trim(),
        photoCredit: form.photoCredit.trim(),
        featured: form.featured,
        status: targetStatus,
        displayOrder: form.displayOrder,
      };
      if (form.id) {
        await send<PublicArticle>(`/admin/public-articles/${form.id}`, 'PUT', payload);
        setNotice('Đã cập nhật bài viết thành công.');
      } else {
        await send<PublicArticle>('/admin/public-articles', 'POST', payload);
        setNotice(targetStatus === 'PUBLISHED' ? 'Đã xuất bản bài viết mới lên trang Góc kết nối.' : 'Đã lưu bản nháp bài viết.');
      }
      setComposerOpen(false);
      await loadArticles();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu bài viết. Vui lòng kiểm tra lại dữ liệu.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (article: PublicArticle) => {
    const nextStatus: ArticleStatus = article.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    setBusyId(article.id);
    setError('');
    try {
      await send<PublicArticle>(`/admin/public-articles/${article.id}/status`, 'PATCH', { status: nextStatus });
      setNotice(nextStatus === 'PUBLISHED' ? `Đã xuất bản “${article.title}”.` : `Đã chuyển “${article.title}” về bản nháp.`);
      await loadArticles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi trạng thái bài viết.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (article: PublicArticle) => {
    const confirmed = await askConfirm({
      title: 'Xóa bài viết này?',
      message: `Bài viết “${article.title}” sẽ bị xóa vĩnh viễn khỏi trang Góc kết nối và không thể khôi phục.`,
      confirmLabel: 'Xóa bài viết',
      tone: 'danger',
    });
    if (!confirmed) return;
    setBusyId(article.id);
    setError('');
    try {
      await send(`/admin/public-articles/${article.id}`, 'DELETE');
      setNotice(`Đã xóa bài viết “${article.title}”.`);
      await loadArticles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa bài viết.');
    } finally {
      setBusyId(null);
    }
  };

  const previewParagraphs = useMemo(
    () => form.content.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
    [form.content],
  );

  return (
    <div className="pa-studio">
      <div className="pa-hero-bar">
        <div className="pa-stats">
          <div className="pa-stat">
            <span className="pa-stat-label">Tổng bài viết</span>
            <strong>{stats.total}</strong>
          </div>
          <div className="pa-stat is-published">
            <span className="pa-stat-label">Đang hiển thị</span>
            <strong>{stats.published}</strong>
          </div>
          <div className="pa-stat is-draft">
            <span className="pa-stat-label">Bản nháp</span>
            <strong>{stats.draft}</strong>
          </div>
          <div className="pa-stat is-featured">
            <span className="pa-stat-label">Bài nổi bật</span>
            <strong>{stats.featured}</strong>
          </div>
        </div>
        <div className="pa-hero-actions">
          <a className="pa-btn-ghost" href="/mang-luoi-doi-tac#bai-viet" target="_blank" rel="noopener noreferrer">
            <span>Xem trang Góc kết nối</span>
            <Icon name="arrow-right" size={16} />
          </a>
          <button type="button" className="pa-btn-primary" onClick={openCreate}>
            <Icon name="plus" size={17} />
            <span>Viết bài mới</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="pa-banner is-success" role="status">
          <Icon name="check-circle" size={18} />
          <span>{notice}</span>
          <button type="button" className="pa-banner-close" onClick={() => setNotice('')} aria-label="Đóng thông báo">×</button>
        </div>
      )}
      {error && (
        <div className="pa-banner is-error" role="alert">
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="pa-toolbar">
        <div className="pa-chips" role="group" aria-label="Lọc theo chuyên mục">
          <button
            type="button"
            className={'pa-chip' + (categoryFilter === 'all' ? ' is-active' : '')}
            onClick={() => setCategoryFilter('all')}
          >
            Tất cả
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={'pa-chip' + (categoryFilter === c.id ? ' is-active' : '')}
              onClick={() => setCategoryFilter(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="pa-toolbar-right">
          <select
            className="pa-select"
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ArticleStatus)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="PUBLISHED">Đang hiển thị</option>
            <option value="DRAFT">Bản nháp</option>
            <option value="ARCHIVED">Đã lưu trữ</option>
          </select>
          <input
            type="search"
            className="pa-search"
            placeholder="Tìm theo tiêu đề, nội dung..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="pa-empty">Đang tải danh sách bài viết…</div>
      ) : filtered.length === 0 ? (
        <div className="pa-empty">
          <p>Chưa có bài viết nào khớp với bộ lọc hiện tại.</p>
          <button type="button" className="pa-btn-primary" onClick={openCreate}>
            <Icon name="plus" size={16} />
            <span>Tạo bài viết đầu tiên</span>
          </button>
        </div>
      ) : (
        <div className="pa-grid">
          {filtered.map((article) => {
            const st = STATUS_META[article.status];
            const busy = busyId === article.id;
            return (
              <article key={article.id} className={'pa-card' + (article.featured ? ' is-featured' : '')}>
                <div className="pa-card-media">
                  <img src={article.coverUrl} alt={article.title} loading="lazy" />
                  <div className="pa-card-badges">
                    <span className={`pa-badge is-${st.tone}`}>{st.label}</span>
                    {article.featured && <span className="pa-badge is-gold">★ Nổi bật</span>}
                  </div>
                </div>
                <div className="pa-card-body">
                  <div className="pa-card-meta">
                    <span className="pa-cat">{CATEGORY_LABEL[article.category]}</span>
                    <span className="pa-date">{formatDate(article.publishedAt || article.updatedAt)}</span>
                  </div>
                  <h3>{article.title}</h3>
                  <p>{article.summary}</p>
                </div>
                <div className="pa-card-actions">
                  <button type="button" className="pa-action" disabled={busy} onClick={() => openEdit(article)}>
                    Chỉnh sửa
                  </button>
                  <button
                    type="button"
                    className={'pa-action' + (article.status === 'PUBLISHED' ? '' : ' is-publish')}
                    disabled={busy}
                    onClick={() => void handleToggleStatus(article)}
                  >
                    {article.status === 'PUBLISHED' ? 'Chuyển nháp' : 'Xuất bản'}
                  </button>
                  <button
                    type="button"
                    className="pa-action is-danger"
                    disabled={busy}
                    onClick={() => void handleDelete(article)}
                  >
                    Xóa
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {composerOpen && (
        <div className="pa-modal-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) closeComposer(); }}>
          <div className="pa-modal" role="dialog" aria-modal="true" aria-labelledby="pa-composer-title">
            <header className="pa-modal-head">
              <div>
                <span className="pa-modal-kicker">GÓC KẾT NỐI · BIÊN TẬP BÀI VIẾT</span>
                <h2 id="pa-composer-title">{form.id ? 'Chỉnh sửa bài viết' : 'Thêm bài viết mới'}</h2>
              </div>
              <button type="button" className="pa-modal-close" onClick={closeComposer} aria-label="Đóng trình soạn thảo">
                ×
              </button>
            </header>

            <div className="pa-modal-body">
              <form className="pa-editor" onSubmit={(e) => void handleSave(e)}>
                {formError && (
                  <div className="pa-banner is-error" role="alert">
                    <Icon name="alert" size={17} />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="pa-field">
                  <label>Chuyên mục</label>
                  <div className="pa-cat-picker" role="radiogroup" aria-label="Chọn chuyên mục">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={form.category === c.id}
                        className={'pa-cat-option' + (form.category === c.id ? ' is-selected' : '')}
                        onClick={() => setForm((prev) => ({ ...prev, category: c.id }))}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pa-field">
                  <label htmlFor="pa-title">Tiêu đề bài viết</label>
                  <input
                    id="pa-title"
                    required
                    maxLength={180}
                    placeholder="Ví dụ: Lễ ký kết hợp tác đào tạo thực tiễn năm 2026"
                    value={form.title}
                    onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  />
                </div>

                <div className="pa-field">
                  <div className="pa-field-row">
                    <label htmlFor="pa-summary">Tóm tắt ngắn (hiển thị ngoài thẻ)</label>
                    <small>{form.summary.length}/360</small>
                  </div>
                  <textarea
                    id="pa-summary"
                    required
                    rows={2}
                    maxLength={360}
                    placeholder="1–2 câu ngắn gọn mô tả nội dung nổi bật của bài viết."
                    value={form.summary}
                    onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
                  />
                </div>

                <div className="pa-field">
                  <div className="pa-field-row">
                    <label htmlFor="pa-content">Nội dung chi tiết</label>
                    <small>Tách đoạn bằng 1 dòng trống</small>
                  </div>
                  <textarea
                    id="pa-content"
                    required
                    rows={7}
                    maxLength={12000}
                    placeholder="Nhập nội dung bài viết. Dùng một dòng trống giữa các đoạn văn để hiển thị rõ ràng trong hộp đọc bài."
                    value={form.content}
                    onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                  />
                </div>

                <div className="pa-field">
                  <label>Ảnh bìa bài viết</label>
                  <div className="pa-cover-tools">
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="pa-file-input-hidden"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => void handleUploadCover(e)}
                    />
                    <button
                      type="button"
                      className="pa-upload-btn"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Icon name="plus" size={16} />
                      <span>{uploading ? 'Đang tải ảnh lên…' : form.coverUrl ? 'Đổi ảnh bìa (PNG/JPG/WebP · tối đa 15MB)' : 'Tải ảnh bìa từ máy (PNG/JPG/WebP · tối đa 15MB)'}</span>
                    </button>
                    {form.coverUrl && (
                      <button
                        type="button"
                        className="pa-clear-cover"
                        disabled={uploading}
                        onClick={() => setForm((prev) => ({ ...prev, coverUrl: '' }))}
                      >
                        Xóa ảnh
                      </button>
                    )}
                  </div>
                </div>

                <div className="pa-field-grid">
                  <div className="pa-field">
                    <label htmlFor="pa-credit">Nguồn ảnh / Ghi chú (tùy chọn)</label>
                    <input
                      id="pa-credit"
                      maxLength={240}
                      placeholder="Ví dụ: Ảnh minh họa: UTBridora"
                      value={form.photoCredit}
                      onChange={(e) => setForm((prev) => ({ ...prev, photoCredit: e.target.value }))}
                    />
                  </div>
                  <div className="pa-field">
                    <label htmlFor="pa-order">Thứ tự ưu tiên</label>
                    <input
                      id="pa-order"
                      type="number"
                      min={0}
                      max={999}
                      value={form.displayOrder}
                      onChange={(e) => setForm((prev) => ({ ...prev, displayOrder: Number(e.target.value) || 0 }))}
                    />
                  </div>
                </div>

                <label className="pa-toggle">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm((prev) => ({ ...prev, featured: e.target.checked }))}
                  />
                  <span>
                    <b>Đặt làm bài nổi bật</b>
                    <small>Hiển thị ở khung lớn bên trái mục “Tin tức &amp; hoạt động”</small>
                  </span>
                </label>

                <div className="pa-editor-footer">
                  <button type="button" className="pa-btn-ghost" disabled={saving} onClick={closeComposer}>
                    Hủy
                  </button>
                  <button
                    type="button"
                    className="pa-btn-secondary"
                    disabled={saving || uploading}
                    onClick={(e) => void handleSave(e, 'DRAFT')}
                  >
                    Lưu nháp
                  </button>
                  <button
                    type="button"
                    className="pa-btn-primary"
                    disabled={saving || uploading}
                    onClick={(e) => void handleSave(e, 'PUBLISHED')}
                  >
                    {saving ? 'Đang lưu…' : form.id ? 'Lưu & Xuất bản' : 'Xuất bản ngay'}
                  </button>
                </div>
              </form>

              <aside className="pa-preview" aria-label="Xem trước hiển thị">
                <span className="pa-preview-label">XEM TRƯỚC TRÊN TRANG GÓC KẾT NỐI</span>
                <div className="pa-preview-card">
                  <div className="pa-preview-photo">
                    {form.coverUrl ? (
                      <img src={form.coverUrl} alt="" />
                    ) : (
                      <div className="pa-preview-placeholder">Chưa có ảnh bìa</div>
                    )}
                    {form.featured && <span className="pa-badge is-gold">★ Bài nổi bật</span>}
                  </div>
                  <div className="pa-preview-copy">
                    <small>{CATEGORY_LABEL[form.category]}</small>
                    <h3>{form.title.trim() || 'Tiêu đề bài viết của bạn sẽ hiển thị tại đây'}</h3>
                    <p>{form.summary.trim() || 'Tóm tắt ngắn gọn giúp khách truy cập nắm nhanh nội dung chính.'}</p>
                    <span className="pa-preview-link">Đọc bài viết ↗</span>
                  </div>
                </div>
                {previewParagraphs.length > 0 && (
                  <div className="pa-preview-reader">
                    <small>XEM TRƯỚC NỘI DUNG CHI TIẾT</small>
                    {form.photoCredit.trim() && <p className="pa-preview-credit">{form.photoCredit.trim()}</p>}
                    {previewParagraphs.slice(0, 3).map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                )}
              </aside>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

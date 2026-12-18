import { PagerNav } from '../../ui/PagerNav';
import { Icon } from '../../components';
import { useEffect, useState, type MouseEvent } from 'react';
import { api, type Me } from '../../api';
import { useBrowserRouting } from '../../routing/BrowserRouting';
import { view } from '../../routing/routes';
import { BoundFiles, BoundDownload } from '../files/BoundFiles';
import { recordCard } from '../cooperation/ui/recordRow';
import { usePartnerCommand, partnerError, lost } from './api';
import { type Concern, type ReviewQueue, type Entry, type NetPage, stateNames, localDate, useNetworkDirty } from './network-api';

const kindLabel = (k: string) => (k === 'CONNECTION' ? 'Đề nghị kết nối' : k === 'ORGANIZATION' ? 'Tổ chức' : 'Hồ sơ đăng ký');
type DeletedDraft = { id: string; deleted: true };

export function ConcernWorkspace({
  admin,
  id,
  contextId,
  contextKind,
  me,
}: {
  admin: boolean;
  id?: string;
  contextId?: string;
  contextKind?: 'CONNECTION' | 'ORGANIZATION' | 'APPLICATION';
  me: Me;
}) {
  const router = useBrowserRouting()!;
  const command = usePartnerCommand();

  const [modalId, setModalId] = useState<string | null>(null);
  const activeId = id ?? modalId ?? undefined;
  const inModal = !id && modalId !== null;

  const [items, setItems] = useState<NetPage<Concern | ReviewQueue> | null>(null);
  const [listLoading, setListLoading] = useState(!id);
  const [listError, setListError] = useState('');
  const [listRefresh, setListRefresh] = useState(0);
  const [page, setPage] = useState(0);
  const [state, setState] = useState('');

  const [record, setRecord] = useState<Concern | null>(null);
  const [entries, setEntries] = useState<NetPage<Entry> | null>(null);
  const [detailLoading, setDetailLoading] = useState(Boolean(id));
  const [detailError, setDetailError] = useState('');
  const [detailRefresh, setDetailRefresh] = useState(0);

  const [message, setMessage] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const [ready, setReady] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [versionNotice, setVersionNotice] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [party, setParty] = useState('REQUESTER');
  const [organization, setOrganization] = useState('');
  const [organizations, setOrganizations] = useState<{ id: string; name: string }[]>([]);
  const [apps, setApps] = useState<{ id: string; data?: { registeredName?: string }; state: string }[]>([]);
  const [selectedApp, setSelectedApp] = useState('');
  const [assignees, setAssignees] = useState<{ userId: string; displayName: string; memberships: { role: string }[] }[]>([]);
  const [assignee, setAssignee] = useState('');

  const root = admin ? '/admin/review-cases' : '/review-cases';

  const resetDetailState = () => {
    command.forget();
    setVersionNotice('');
    setOrganizations([]);
    setOrganization('');
    setApps([]);
    setSelectedApp('');
    setAssignee('');
    setParty('REQUESTER');
    setRecord(null);
    setEntries(null);
    setMessage('');
    setEvidence([]);
    setDirty(false);
    setNote('');
    setReason('');
    setAssignees([]);
  };

  const clear = () => {
    resetDetailState();
    setItems(null);
    setModalId(null);
    const msg = 'Phiên hoặc quyền xem đã thay đổi. Nội dung riêng đã được đóng.';
    setListError(msg);
    setDetailError(msg);
  };

  useNetworkDirty(dirty);

  const openModal = (targetId: string) => {
    if (dirty && !window.confirm('Bạn có nội dung chưa lưu. Chuyển sang nội dung khác?')) return;
    resetDetailState();
    setDetailError('');
    setModalId(targetId);
  };

  const closeModal = () => {
    if (dirty && !window.confirm('Bạn có nội dung chưa lưu. Đóng cửa sổ này?')) return;
    resetDetailState();
    setDetailError('');
    setModalId(null);
    setListRefresh((n) => n + 1);
  };

  const finishDeletingDraft = () => {
    resetDetailState();
    setDetailError('');
    setModalId(null);
    setPage(0);
    setListRefresh((n) => n + 1);
    if (id) router.go(view('network-cases'), { guard: false });
  };

  useEffect(() => {
    if (id) setModalId(null);
  }, [id]);

  useEffect(() => {
    if (!inModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inModal, dirty]);

  // Load list when on list route (!id)
  useEffect(() => {
    if (id) return;
    const c = new AbortController();
    setListLoading(true);
    setListError('');
    void (async () => {
      try {
        const q = new URLSearchParams({ page: String(page), size: '25' });
        if (admin && state) q.set('state', state);
        const result = await api<NetPage<Concern | ReviewQueue>>(root + '?' + q, { signal: c.signal });
        if (!c.signal.aborted) setItems(result);
      } catch (e) {
        if (!c.signal.aborted) {
          setListError(partnerError(e));
          if (lost(e)) clear();
        }
      } finally {
        if (!c.signal.aborted) setListLoading(false);
      }
    })();
    return () => c.abort();
  }, [root, id, listRefresh, page, state]);

  // Load active detail or create form (direct route OR modal)
  useEffect(() => {
    if (!activeId) return;
    const c = new AbortController();
    setDetailLoading(true);
    setDetailError('');
    setVersionNotice('');
    setRecord(null);
    setEntries(null);
    void (async () => {
      try {
        if (activeId === 'new') {
          if (admin) throw new Error('Tạo yêu cầu bằng tư cách cá nhân có liên quan.');
          const a = await api<{ content: typeof apps }>('/organization-applications?size=100', { signal: c.signal });
          if (!c.signal.aborted) {
            setApps(a.content);
            if (a.content.length === 1) setSelectedApp(a.content[0].id);
          }
        } else {
          const r = await api<Concern>(root + '/' + activeId, { signal: c.signal });
          const e = await api<NetPage<Entry>>(root + '/' + activeId + '/entries?size=100', { signal: c.signal });
          if (c.signal.aborted) return;
          setRecord(r);
          setEntries(e);
          if (!dirty) {
            setMessage(r.state === 'DRAFT' ? r.message || '' : '');
            setEvidence(r.state === 'DRAFT' ? r.evidence.map((v) => v.fileId) : []);
          }
          if (admin) {
            const names = await api<{ organizationId: string; legalName: string }[]>(root + '/' + activeId + '/parties', { signal: c.signal });
            if (!c.signal.aborted) setOrganizations(names.map((o) => ({ id: o.organizationId, name: o.legalName })));
          }
        }
      } catch (e) {
        if (!c.signal.aborted) {
          setDetailError(partnerError(e));
          if (lost(e)) clear();
        }
      } finally {
        if (!c.signal.aborted) setDetailLoading(false);
      }
    })();
    return () => c.abort();
  }, [root, activeId, detailRefresh]);

  // Poll active case version
  useEffect(() => {
    if (!activeId || activeId === 'new') return;
    const c = new AbortController();
    const timer = setInterval(() => {
      void api<Concern>(root + '/' + activeId, { signal: c.signal })
        .then((r) => {
          if (!c.signal.aborted && record && r.version !== record.version) {
            if (dirty) setVersionNotice('Phiên bản đã thay đổi. Nội dung đang nhập được giữ; đối chiếu trước khi tải lại.');
            else setDetailRefresh((v) => v + 1);
          }
        })
        .catch((e) => {
          if (!c.signal.aborted && lost(e)) clear();
        });
    }, 15000);
    return () => {
      c.abort();
      clearInterval(timer);
    };
  }, [root, activeId, record?.version, dirty]);

  async function mutate(path: string, method: string, payload: unknown) {
    try {
      const r = await command.execute<Concern>(path, method, payload);
      setDirty(false);
      setMessage('');
      setEvidence([]);
      setReason('');
      setNote('');
      if (activeId === 'new') {
        if (inModal) {
          setModalId(r.id);
          setListRefresh((n) => n + 1);
        } else {
          router.go(view('network-cases', { detailId: r.id }), { guard: false });
        }
      } else {
        setRecord(r);
        setDetailRefresh((n) => n + 1);
        if (inModal) setListRefresh((n) => n + 1);
      }
    } catch (e) {
      if (lost(e)) clear();
    }
  }

  const caseAction = (r: Concern | ReviewQueue, action: string) => ({
    expectedVersion: r.version,
    action,
    publicReason: reason.trim() || 'Đã tiếp nhận xem xét theo quyền hiện hành.',
    internalNote: note,
    requestedParty: action === 'REQUEST_INFO' ? party : 'REQUESTER',
    recipientOrganizationId: action === 'REQUEST_INFO' && party === 'AFFECTED' ? organization || null : null,
  });

  const editor = (
    <>
      <label>
        Nội dung {record?.state === 'DRAFT' ? 'yêu cầu xem xét' : 'phản hồi'}
        <textarea
          required
          maxLength={3000}
          placeholder="Nêu rõ sự việc và căn cứ cần xem xét…"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setDirty(true);
          }}
        />
      </label>
      <p className="partner-muted">
        Nêu sự việc và căn cứ cần thiết. Không đưa danh sách sinh viên hoặc dữ liệu riêng ngoài mục đích của vụ việc.
      </p>
      {record && (
        <section className="partner-evidence">
          <h3>
            <Icon name="file" size={17} />
            Tài liệu minh chứng
          </h3>
          <BoundFiles
            key={record.id + ':' + record.state}
            scope={{ resourceType: 'REVIEW_CASE', resourceId: record.id, purpose: 'CONCERN_EVIDENCE' }}
            maximum={10}
            ids={evidence}
            onChange={(v) => {
              setEvidence(v);
              setDirty(true);
            }}
            onReady={setReady}
            onDenied={clear}
            disabled={command.busy || command.pending}
            label="Minh chứng vụ việc"
          />
        </section>
      )}
    </>
  );

  const alertsBlock = (
    <>
      {versionNotice && (
        <section className="partner-notice">
          <p role="alert">{versionNotice}</p>
          <button
            onClick={() => {
              if (window.confirm('Bỏ nội dung đang nhập và tải phiên bản hiện hành?')) {
                setDirty(false);
                setMessage('');
                setEvidence([]);
                setReason('');
                setNote('');
                setDetailRefresh((n) => n + 1);
              }
            }}
          >
            Tải phiên bản hiện hành sau khi đối chiếu
          </button>
        </section>
      )}
      {command.message && <p role="alert">{command.message}</p>}
      {command.pending && (
        <button
          disabled={command.busy}
          onClick={() =>
            void command
              .retry<Concern | DeletedDraft>()
              .then((r) => {
                if ('deleted' in r) {
                  finishDeletingDraft();
                  return;
                }
                setDirty(false);
                setRecord(r);
                if (inModal) {
                  setModalId(r.id);
                  setListRefresh((n) => n + 1);
                } else {
                  router.go(view(admin ? 'network-case-admin' : 'network-cases', { detailId: r.id }), { guard: false });
                }
                setDetailRefresh((n) => n + 1);
              })
              .catch(() => {})
          }
        >
          Thử lại đúng thao tác vừa gửi
        </button>
      )}
    </>
  );

  const timelineSection = record ? (
    <section className="partner-card partner-timeline">
      <div className="partner-timeline-head">
        <h2>Trao đổi bạn được phép xem</h2>
        <span className="partner-concern-count">{entries?.totalElements || 0} mục</span>
      </div>
      {entries?.content.length ? (
        entries.content.map((e) => (
          <article key={e.sequence}>
            <h3>
              Mục {e.sequence} · {localDate(e.createdAt)}
            </h3>
            <p className="partner-prose">{e.message}</p>
            {e.evidence.map((f, i) => (
              <span className="partner-attachment" key={f.fileId}>
                <Icon name="download" size={15} />
                <BoundDownload
                  id={f.fileId}
                  reviewContext={{ type: 'REVIEW_CASE', id: record.id }}
                  label={'Tải tệp mục ' + e.sequence + ' · ' + (i + 1)}
                  onDenied={clear}
                />
              </span>
            ))}
          </article>
        ))
      ) : (
        <p className="partner-timeline-empty">Chưa có trao đổi nào trong vụ việc này.</p>
      )}
      {entries && entries.totalElements > entries.content.length && (
        <button
          className="secondary"
          onClick={() =>
            void api<NetPage<Entry>>(root + '/' + record.id + '/entries?page=' + Math.floor(entries.content.length / 100) + '&size=100')
              .then((p) => setEntries({ ...p, content: [...entries.content, ...p.content] }))
              .catch((e) => setDetailError(partnerError(e)))
          }
        >
          Tải thêm mục được phép xem
        </button>
      )}
    </section>
  ) : null;

  const createOrDetailContent = detailLoading ? (
    <p role="status">Đang tải nội dung trong phạm vi được phép…</p>
  ) : detailError ? (
    <div className="partner-empty">
      <p role="alert">{detailError}</p>
      <button
        onClick={() => {
          if (!dirty || window.confirm('Bỏ nội dung đang nhập để tải phiên bản hiện tại?')) {
            setDirty(false);
            setDetailRefresh((n) => n + 1);
          }
        }}
      >
        Tải lại
      </button>
    </div>
  ) : activeId === 'new' ? (
    <form
      className="partner-card partner-stack partner-concern-form-card"
      onSubmit={(e) => {
        e.preventDefault();
        void mutate('/review-cases', 'POST', { kind: contextKind || 'APPLICATION', contextId: contextId || selectedApp, message });
      }}
    >
      {contextId ? (
        <p className="partner-concern-security">
          <Icon name="shield" size={16} />
          <span>
            Yêu cầu gắn với {contextKind === 'CONNECTION' ? 'đề nghị trao đổi' : contextKind === 'ORGANIZATION' ? 'tổ chức của bạn' : 'hồ sơ đăng ký'} đang xem.
          </span>
        </p>
      ) : apps.length === 1 ? (
        <div className="partner-concern-fixed-app">
          <span className="partner-concern-fixed-label">Hồ sơ đăng ký liên quan</span>
          <div className="partner-concern-fixed-value">
            <Icon name="building" size={18} />
            <strong>{apps[0].data?.registeredName || 'Hồ sơ đăng ký của bạn'}</strong>
            <span className="partner-status" data-state={apps[0].state === 'APPROVED' ? 'ACCEPTED' : apps[0].state}>
              {stateNames[apps[0].state] || apps[0].state}
            </span>
          </div>
        </div>
      ) : (
        <label>
          Hồ sơ đăng ký liên quan
          <select required value={selectedApp} onChange={(e) => setSelectedApp(e.target.value)}>
            <option value="">Chọn hồ sơ của bạn</option>
            {apps.map((a, i) => (
              <option key={a.id} value={a.id}>
                {a.data?.registeredName || 'Hồ sơ đăng ký ' + (i + 1)} · {stateNames[a.state] || a.state}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Nội dung ban đầu
        <textarea
          required
          maxLength={3000}
          placeholder="Mô tả ngắn gọn nội dung cần xem xét và căn cứ liên quan…"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setDirty(true);
          }}
        />
      </label>
      <div className="partner-concern-form-footer">
        <span className="partner-muted">Bản nháp chỉ hiển thị với bạn cho đến khi chủ động gửi xem xét.</span>
        <div className="partner-concern-form-actions">
          {inModal ? (
            <button type="button" className="secondary" onClick={closeModal}>
              Hủy
            </button>
          ) : (
            <a className="partner-link-button secondary" href="/partners/review-cases">
              Hủy
            </a>
          )}
          <button disabled={command.busy || command.pending || !message.trim() || (!contextId && !selectedApp)}>Tạo bản nháp yêu cầu</button>
        </div>
      </div>
    </form>
  ) : record ? (
    <div className={'partner-case-layout' + (admin ? ' is-admin' : '')}>
      <div className="partner-case-main">
        {(admin || record.state !== 'DRAFT' || record.redacted || Boolean(record.publicReason)) && (
          <section className="partner-card partner-case-summary">
            <div className="partner-case-summary-head">
              <h2 className="partner-status" data-state={record.state}>
                {stateNames[record.state]}
              </h2>
              <span className="partner-case-version">
                Phiên bản {record.version} · Cập nhật {localDate(record.updatedAt)}
              </span>
            </div>
            {record.redacted ? (
              <div className="partner-notice">
                Bạn chỉ được xem câu hỏi và nội dung phản hồi thuộc phạm vi của mình. Nội dung gốc và danh tính người phản ánh được bảo vệ.
              </div>
            ) : (
              (admin || record.state !== 'DRAFT') && (
                <div className="partner-case-summary-body">
                  <h3>Nội dung yêu cầu</h3>
                  <p className="partner-prose">{record.message}</p>
                  {record.evidence.length > 0 && (
                    <div className="partner-actions">
                      {record.evidence.map((f, i) => (
                        <span className="partner-attachment" key={f.fileId}>
                          <Icon name="download" size={15} />
                          <BoundDownload
                            id={f.fileId}
                            reviewContext={{ type: 'REVIEW_CASE', id: record.id }}
                            label={'Tải minh chứng ' + (i + 1)}
                            onDenied={clear}
                          />
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
            {record.publicReason && <p className="partner-notice">{record.publicReason}</p>}
          </section>
        )}

        {!admin && record.state === 'DRAFT' && (
          <form
            className="partner-card partner-stack partner-concern-editor-card"
            onSubmit={(e) => {
              e.preventDefault();
              void mutate('/review-cases/' + record.id + '/draft', 'PUT', {
                expectedVersion: record.version,
                message,
                evidence: evidence.map((fileId) => ({ fileId, category: 'CONCERN_EVIDENCE' })),
              });
            }}
          >
            {editor}
            <div className="partner-concern-form-footer">
              <span className="partner-muted">
                {dirty ? 'Lưu nháp và đợi tất cả tệp an toàn trước khi gửi.' : 'Kiểm tra kỹ nội dung và minh chứng trước khi gửi xem xét.'}
              </span>
              <div className="partner-concern-form-actions">
                <button
                  type="button"
                  className="secondary partner-danger"
                  disabled={command.busy || command.pending}
                  onClick={() => {
                    if (!window.confirm('Xóa bản nháp yêu cầu này?')) return;
                    void command.execute<DeletedDraft>(root + '/' + record.id + '/soft-delete', 'POST', {
                      expectedVersion: record.version,
                    }).then(finishDeletingDraft).catch((error) => { if (lost(error)) clear(); });
                  }}
                >
                  Xóa bản nháp
                </button>
                <button className="secondary" disabled={command.busy || command.pending || !dirty}>
                  Lưu nháp yêu cầu
                </button>
                <button
                  type="button"
                  disabled={dirty || !ready || command.busy || command.pending}
                  onClick={() => void mutate('/review-cases/' + record.id + '/submit', 'POST', { expectedVersion: record.version })}
                >
                  Gửi để xem xét
                </button>
              </div>
            </div>
          </form>
        )}

        {!admin && record.state === 'NEEDS_INFORMATION' && record.publicReason !== null && (
          <form
            className="partner-card partner-stack partner-concern-editor-card"
            onSubmit={(e) => {
              e.preventDefault();
              void mutate('/review-cases/' + record.id + '/responses', 'POST', {
                expectedVersion: record.version,
                message,
                evidence: evidence.map((fileId) => ({ fileId, category: 'RESPONSE_EVIDENCE' })),
              });
            }}
          >
            <h2>Phản hồi theo yêu cầu</h2>
            {editor}
            <div className="partner-concern-form-footer">
              <span className="partner-muted">Phản hồi chỉ hiển thị cho các bên được phép xem.</span>
              <div className="partner-concern-form-actions">
                <button disabled={!ready || !message.trim() || command.busy || command.pending}>Gửi phản hồi riêng</button>
              </div>
            </div>
          </form>
        )}

        {admin && timelineSection}
      </div>

      <aside className="partner-case-aside">
        {admin && (
          <section className="partner-card partner-stack partner-admin-decision">
            <h2>Phân xử theo quyền hiện hành</h2>
            <p>Ghi chú nội bộ hiện có: {record.internalNote || 'Chưa có'}</p>
            {['UNDER_REVIEW', 'NEEDS_INFORMATION'].includes(record.state) && (
              <>
                <label>
                  Lý do được phép chia sẻ
                  <textarea
                    maxLength={1000}
                    required
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setDirty(true);
                    }}
                  />
                </label>
                <label>
                  Ghi chú nội bộ
                  <textarea
                    maxLength={2000}
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value);
                      setDirty(true);
                    }}
                  />
                </label>
                <label>
                  Bên cần bổ sung
                  <select aria-label="Bên cần bổ sung" value={party} onChange={(e) => setParty(e.target.value)}>
                    <option value="REQUESTER">Người yêu cầu xem xét</option>
                    <option value="AFFECTED">Tổ chức liên quan</option>
                  </select>
                </label>
                {party === 'AFFECTED' && (
                  <label>
                    Tổ chức trong vụ việc
                    <select aria-label="Tổ chức trong vụ việc" value={organization} onChange={(e) => setOrganization(e.target.value)}>
                      <option value="">Chọn tổ chức liên quan</option>
                      {organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                    <small>Máy chủ chỉ chấp nhận tổ chức thuộc ngữ cảnh vụ việc và resolve người đại diện hiện hành.</small>
                  </label>
                )}
                <div className="partner-actions">
                  <button
                    disabled={!reason.trim() || (party === 'AFFECTED' && !organization) || command.busy || command.pending}
                    className="secondary"
                    onClick={() => void mutate(root + '/' + record.id + '/actions', 'POST', caseAction(record, 'REQUEST_INFO'))}
                  >
                    Yêu cầu bổ sung riêng
                  </button>
                  <button
                    disabled={!reason.trim() || command.busy || command.pending}
                    onClick={() => void mutate(root + '/' + record.id + '/actions', 'POST', caseAction(record, 'RESOLVE'))}
                  >
                    Ghi kết luận giải quyết
                  </button>
                  <button
                    className="secondary partner-danger"
                    disabled={!reason.trim() || command.busy || command.pending}
                    onClick={() => void mutate(root + '/' + record.id + '/actions', 'POST', caseAction(record, 'DISMISS'))}
                  >
                    Kết thúc xem xét
                  </button>
                </div>
                <details className="partner-reassignment">
                  <summary>Chuyển người xử lý độc lập</summary>
                  <button
                    className="secondary"
                    onClick={() =>
                      void api<NetPage<(typeof assignees)[number]>>('/admin/users?status=ACTIVE&size=100')
                        .then((p) => setAssignees(p.content.filter((u) => u.userId !== me.userId && u.memberships.some((m) => m.role === 'ADMIN'))))
                        .catch((e) => setDetailError(partnerError(e)))
                    }
                  >
                    Tải danh sách Admin được phép xem
                  </button>
                  <label>
                    Người nhận xử lý
                    <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                      <option value="">Chọn Admin khác</option>
                      {assignees.map((u) => (
                        <option key={u.userId} value={u.userId}>
                          {u.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    disabled={!assignee || !reason.trim() || command.busy || command.pending}
                    onClick={() =>
                      void command
                        .execute(root + '/' + record.id + '/assignment', 'POST', {
                          expectedVersion: record.version,
                          assigneeUserId: assignee,
                          reason,
                        })
                        .then(() => {
                          setDirty(false);
                          if (inModal) {
                            closeModal();
                          } else {
                            clear();
                            router.go(view('network-case-admin'), { guard: false });
                          }
                        })
                        .catch((e) => setDetailError(partnerError(e)))
                    }
                  >
                    Chuyển và kết thúc quyền xem chi tiết của tôi
                  </button>
                </details>
              </>
            )}
          </section>
        )}
        {!admin && (
          <section className="partner-card partner-case-context">
            <h2>Phạm vi hồ sơ</h2>
            <dl className="partner-case-meta-rows">
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <span className="partner-status" data-state={record.state}>
                    {stateNames[record.state]}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Ngữ cảnh</dt>
                <dd>{kindLabel(record.kind)}</dd>
              </div>
              <div>
                <dt>Phiên bản</dt>
                <dd>Phiên bản {record.version}</dd>
              </div>
              <div>
                <dt>Cập nhật gần nhất</dt>
                <dd>{localDate(record.updatedAt)}</dd>
              </div>
            </dl>
            <p className="partner-case-privacy">
              <Icon name="shield" size={14} />
              <span>Nội dung được chia sẻ theo từng bên trong vụ việc.</span>
            </p>
          </section>
        )}
        {!admin && timelineSection}
      </aside>
    </div>
  ) : null;

  return (
    <section className="partner-stack partner-workflow partner-concern-workspace">
      <header className="partner-concern-top">
        <div className="partner-concern-top-copy">
          <h1>
            {id === 'new'
              ? 'Tạo yêu cầu xem xét'
              : id
                ? admin
                  ? 'Xử lý yêu cầu xem xét'
                  : 'Chi tiết yêu cầu xem xét'
                : admin
                  ? 'Xử lý yêu cầu xem xét'
                  : 'Yêu cầu xem xét của bạn'}
          </h1>
          <p>
            {id === 'new'
              ? 'Tạo bản nháp yêu cầu từ hồ sơ liên quan, sau đó thêm minh chứng và gửi xem xét.'
              : id
                ? 'Xem nội dung, bổ sung minh chứng và theo dõi quá trình xử lý vụ việc.'
                : 'Theo dõi và quản lý các yêu cầu liên quan đến hồ sơ của bạn.'}
          </p>
        </div>
        <div className="partner-concern-top-actions">
          {id ? (
            <a className="partner-link-button secondary" href={admin ? '/admin/review-cases' : '/partners/review-cases'}>
              <Icon name="arrow-left" size={15} />
              Danh sách yêu cầu
            </a>
          ) : (
            !admin && (
              <a
                className="partner-link-button"
                href="/partners/review-cases/new"
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    openModal('new');
                  }
                }}
              >
                <Icon name="plus" size={16} />
                Tạo yêu cầu
              </a>
            )
          )}
        </div>
      </header>

      {!id && (
        <p className="partner-concern-security">
          <Icon name="shield" size={16} />
          <span>
            <strong>Thông tin được bảo mật theo phạm vi quyền.</strong> Nội dung được chia sẻ theo từng bên và không tự cấp quyền hay duyệt hợp tác.
          </span>
        </p>
      )}

      {!inModal && alertsBlock}

      {id ? (
        createOrDetailContent
      ) : listLoading ? (
        <p role="status">Đang tải nội dung trong phạm vi được phép…</p>
      ) : listError ? (
        <div className="partner-empty">
          <p role="alert">{listError}</p>
          <button onClick={() => setListRefresh((n) => n + 1)}>Tải lại</button>
        </div>
      ) : (
        items && (
          <div className={'partner-card partner-concern-sheet' + (admin ? ' is-admin' : '')}>
            <div className="partner-concern-sheet-head">
              <h2>Danh sách yêu cầu</h2>
              <div className="partner-concern-sheet-meta">
                {admin && (
                  <select
                    aria-label="Lọc trạng thái"
                    value={state}
                    onChange={(e) => {
                      setState(e.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="">Tất cả đã gửi</option>
                    {['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFORMATION', 'RESOLVED', 'DISMISSED'].map((s) => (
                      <option value={s} key={s}>
                        {stateNames[s]}
                      </option>
                    ))}
                  </select>
                )}
                <span className="partner-concern-count">{items.totalElements} yêu cầu</span>
              </div>
            </div>
            {items.content.length ? (
              <>
                <div className="partner-concern-table-head" aria-hidden="true">
                  <span>Nội dung yêu cầu</span>
                  <span>Ngữ cảnh</span>
                  <span>Trạng thái</span>
                  <span>Ngày tạo</span>
                  {admin && <span>Thao tác</span>}
                </div>
                <div className="partner-concern-list">
                  {items.content.map((r, i) => {
                    const canOpen = !admin || ('assignedToCurrentActor' in r && r.assignedToCurrentActor);
                    const rowTitle = 'message' in r && r.message?.trim() ? r.message.trim() : 'Yêu cầu xem xét ' + (page * 25 + i + 1);
                    const openLink = {
                      href: (admin ? '/admin/review-cases/' : '/partners/review-cases/') + r.id,
                      'aria-haspopup': 'dialog' as const,
                      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        openModal(r.id);
                      },
                    };
                    return (
                      <article
                        className={'partner-record-card partner-case-record' + (canOpen ? ' is-clickable' : '')}
                        data-case-id={r.id}
                        key={r.id}
                        {...recordCard(() => openModal(r.id), !canOpen)}
                        tabIndex={-1}
                      >
                        <div className="partner-case-col-main">
                          <span className="partner-record-icon" aria-hidden="true">
                            <Icon name="shield" size={18} />
                          </span>
                          <div className="partner-case-row-body">
                            <h3 className="partner-case-title">
                              {admin ? rowTitle : <a className="partner-case-title-link" {...openLink}>{rowTitle}</a>}
                            </h3>
                          </div>
                        </div>
                        <div className="partner-case-col-kind">{kindLabel(r.kind)}</div>
                        <div className="partner-case-col-status">
                          <span className="partner-status" data-state={r.state}>
                            {stateNames[r.state]}
                          </span>
                        </div>
                        <div className="partner-case-col-date">{localDate(r.createdAt)}</div>
                        {admin && <div className="partner-case-col-action">
                          {canOpen ? (
                            <a
                              className="partner-link-button secondary partner-open-btn"
                              {...openLink}
                            >
                              Mở yêu cầu
                              <Icon name="arrow-right" size={14} />
                            </a>
                          ) : r.state === 'SUBMITTED' ? (
                            <button
                              disabled={command.busy || command.pending}
                              onClick={() =>
                                void command
                                  .execute<Concern>(root + '/' + r.id + '/actions', 'POST', caseAction(r, 'TAKE'))
                                  .then((c) => router.go(view('network-case-admin', { detailId: c.id })))
                                  .catch((e) => setListError(partnerError(e)))
                              }
                            >
                              Tiếp nhận xử lý độc lập
                            </button>
                          ) : (
                            <span className="partner-muted">Chỉ mở cho người xử lý được phân công</span>
                          )}
                        </div>}
                      </article>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="partner-concern-empty">
                <span className="partner-concern-empty-icon" aria-hidden="true">
                  <Icon name="layers" size={28} />
                </span>
                <h3>Chưa có yêu cầu trong danh sách này</h3>
                <p>Bạn có thể tạo yêu cầu từ hồ sơ có liên quan. Bản nháp cá nhân không đưa vào hàng đợi Admin.</p>
                {!admin && (
                  <a
                    className="partner-link-button"
                    href="/partners/review-cases/new"
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                        e.preventDefault();
                        openModal('new');
                      }
                    }}
                  >
                    <Icon name="plus" size={16} />
                    Tạo yêu cầu từ hồ sơ
                  </a>
                )}
              </div>
            )}
            <div className="partner-concern-sheet-foot">
              <PagerNav
                page={page}
                totalPages={items.totalPages}
                totalElements={items.totalElements}
                unitLabel="yêu cầu"
                onChange={setPage}
                busy={listLoading}
              />
            </div>
          </div>
        )
      )}

      {inModal && (
        <div
          className="partner-concern-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className={'partner-concern-modal' + (modalId === 'new' ? ' is-create' : '')}
            role="dialog"
            aria-modal="true"
            aria-label={modalId === 'new' ? 'Tạo yêu cầu xem xét' : 'Chi tiết yêu cầu xem xét'}
          >
            <div className="partner-dialog-head">
              <div className="partner-concern-modal-title">
                <h2>{modalId === 'new' ? 'Tạo yêu cầu xem xét' : admin ? 'Xử lý yêu cầu xem xét' : 'Chi tiết yêu cầu xem xét'}</h2>
                <p>
                  {modalId === 'new'
                    ? 'Tạo bản nháp yêu cầu từ hồ sơ liên quan, sau đó thêm minh chứng và gửi xem xét.'
                    : 'Xem nội dung, bổ sung minh chứng và theo dõi quá trình xử lý vụ việc.'}
                </p>
              </div>
              <button type="button" className="secondary partner-concern-modal-close" onClick={closeModal}>
                <Icon name="close" size={15} />
                Đóng
              </button>
            </div>
            <div className="partner-dialog-body partner-stack">
              {alertsBlock}
              {createOrDetailContent}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

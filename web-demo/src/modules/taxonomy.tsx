// DEV08 đã tạo giao diện cây danh mục và biểu mẫu quản lý kỹ năng, trạng thái, tên gọi khác và phân giải tên.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, send } from '../api';
import { EmptyState, Icon, Notice } from '../components';
import './taxonomy.css';

type TaxonomyCategory = { categoryCode: string; name: string; parentCategoryCode: string | null; status: 'ACTIVE' | 'DEPRECATED'; version: number };
type TaxonomySkill = { skillCode: string; name: string; categoryCode: string; parentSkillCode: string | null; status: 'ACTIVE' | 'DEPRECATED'; version: number };
type TaxonomyAlias = { aliasId: string; skillCode: string; alias: string; version: number };
type TaxonomyResolution = { input: string; status: 'RESOLVED' | 'UNKNOWN'; skillCode: string | null };
type TaxonomyPage<T> = { content: T[]; page: number; size: number; totalElements: number; totalPages: number };
type NodeRef = { kind: 'category' | 'skill'; code: string };
const searchKey = (value: string) => value.trim().toLocaleLowerCase('vi-VN');

// DEV08 tải đủ các trang để cây danh mục không bỏ sót dữ liệu khi vượt quá 100 mục.
async function loadAllPages<T>(load: (page: number) => Promise<TaxonomyPage<T>>): Promise<T[]> {
  const firstPage = await load(0);
  const values = [...firstPage.content];
  for (let page = 1; page < firstPage.totalPages; page++) {
    values.push(...(await load(page)).content);
  }
  return values;
}

function CategoryBranch({ category, categories, skills, selected, choose }: {
  category: TaxonomyCategory; categories: TaxonomyCategory[]; skills: TaxonomySkill[];
  selected: NodeRef | null; choose: (node: NodeRef) => void;
}) {
  const children = categories.filter(item => item.parentCategoryCode === category.categoryCode);
  const roots = skills.filter(item => item.categoryCode === category.categoryCode && !item.parentSkillCode);
  return <li>
    <button type="button" className="taxonomy-node category-node" aria-pressed={selected?.kind === 'category' && selected.code === category.categoryCode}
      onClick={() => choose({ kind: 'category', code: category.categoryCode })}>
      <Icon name="layers" size={17} /><span>{category.name}<small>{category.categoryCode}</small></span>
      {category.status === 'DEPRECATED' && <small className="taxonomy-inactive">Đã ngừng</small>}
    </button>
      {(children.length > 0 || roots.length > 0) && <ul>
        {children.map(item => <CategoryBranch key={item.categoryCode} category={item} categories={categories} skills={skills} selected={selected} choose={choose} />)}
        {roots.map(item => <SkillBranch key={item.skillCode} skill={item} allSkills={skills} selected={selected} choose={choose} />)}
      </ul>}
  </li>;
}

function SkillBranch({ skill, allSkills, selected, choose }: {
  skill: TaxonomySkill; allSkills: TaxonomySkill[]; selected: NodeRef | null; choose: (node: NodeRef) => void;
}) {
  const children = allSkills.filter(item => item.parentSkillCode === skill.skillCode);
  return <li>
    <button type="button" className="taxonomy-node skill-node" aria-pressed={selected?.kind === 'skill' && selected.code === skill.skillCode}
      onClick={() => choose({ kind: 'skill', code: skill.skillCode })}>
      <span>{skill.name}<small>{skill.skillCode}</small></span>
      {skill.status === 'DEPRECATED' && <small className="taxonomy-inactive">Đã ngừng</small>}
    </button>
    {children.length > 0 && <ul>{children.map(item => <SkillBranch key={item.skillCode} skill={item} allSkills={allSkills} selected={selected} choose={choose} />)}</ul>}
  </li>;
}

export function SkillTaxonomy() {
  const [tab, setTab] = useState<'tree' | 'aliases'>('tree');
  const [search, setSearch] = useState('');
  const [aliasSearch, setAliasSearch] = useState('');
  const [editorMode, setEditorMode] = useState<'category' | 'skill' | 'edit' | null>(null);
  const [canWrite, setCanWrite] = useState(false);
  const pendingCommands = useRef(new Map<string, string>());
  async function command<T = unknown>(path: string, method: string, body: unknown): Promise<T> {
    if (!canWrite) throw new Error('Tài khoản chưa có quyền biên tập TAX.');
    const payload = JSON.stringify(body), signature = method + path + payload;
    const key = pendingCommands.current.get(signature) || crypto.randomUUID();
    pendingCommands.current.set(signature, key);
    const result = await api<T>(path, { method, body: payload, headers: { 'Idempotency-Key': key } });
    pendingCommands.current.delete(signature);
    return result;
  }
  useEffect(() => { void api<{ allowed: boolean }>('/taxonomy/editor-access').then(value => setCanWrite(value.allowed)).catch(() => setCanWrite(false)); }, []);
  const [categories, setCategories] = useState<TaxonomyCategory[]>([]);
  const [skills, setSkills] = useState<TaxonomySkill[]>([]);
  const [aliases, setAliases] = useState<TaxonomyAlias[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<NodeRef | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [categoryCode, setCategoryCode] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [parentCategoryCode, setParentCategoryCode] = useState('');
  const [skillCode, setSkillCode] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillCategoryCode, setSkillCategoryCode] = useState('');
  const [parentSkillCode, setParentSkillCode] = useState('');
  const [aliasText, setAliasText] = useState('');
  const [lookupText, setLookupText] = useState('');
  const [lookup, setLookup] = useState<TaxonomyResolution[]>([]);
  const [resolving, setResolving] = useState(false);
  const detailPanel = useRef<HTMLElement>(null);
  const aliasSkillList = useRef<HTMLUListElement>(null);

  function focusMobileDetail() {
    if (window.matchMedia('(max-width: 900px)').matches) detailPanel.current?.focus();
  }

  const selectedCategory = selected?.kind === 'category' ? categories.find(item => item.categoryCode === selected.code) : undefined;
  const selectedSkill = selected?.kind === 'skill' ? skills.find(item => item.skillCode === selected.code) : undefined;
  const selectedItem = selectedSkill || selectedCategory;
  const aliasQuery = searchKey(aliasSearch);
  const aliasSkills = aliasQuery ? skills.filter(skill => searchKey(`${skill.name} ${skill.skillCode}`).includes(aliasQuery)) : skills;
  const selectedAliases = aliases.filter(alias => alias.skillCode === selectedSkill?.skillCode);
  const parentName = selectedSkill
    ? skills.find(item => item.skillCode === selectedSkill.parentSkillCode)?.name || categories.find(item => item.categoryCode === selectedSkill.categoryCode)?.name
    : categories.find(item => item.categoryCode === selectedCategory?.parentCategoryCode)?.name;
  const chooseNode = (node: NodeRef) => { setSelected(node); setEditorMode(null); if (tab === 'tree') focusMobileDetail(); };
  const openCreator = (kind: 'category' | 'skill') => {
    if (!canWrite || busy) return;
    const category = selectedCategory?.categoryCode || selectedSkill?.categoryCode || '';
    setSelected(null); setEditorMode(kind);
    if (kind === 'category') { setCategoryCode(''); setCategoryName(''); setParentCategoryCode(category); }
    else { setSkillCode(''); setSkillName(''); setSkillCategoryCode(category); setParentSkillCode(''); }
    focusMobileDetail();
  };
  const filtered = useMemo(() => {
    const query = searchKey(search);
    if (!query) return { categories, skills };
    const categoryCodes = new Set<string>(), skillCodes = new Set<string>();
    const addCategory = (code: string | null) => {
      if (!code || categoryCodes.has(code)) return;
      categoryCodes.add(code);
      addCategory(categories.find(item => item.categoryCode === code)?.parentCategoryCode || null);
    };
    const addSkill = (code: string | null) => {
      if (!code || skillCodes.has(code)) return;
      skillCodes.add(code);
      const skill = skills.find(item => item.skillCode === code);
      if (skill) { addCategory(skill.categoryCode); addSkill(skill.parentSkillCode); }
    };
    categories.filter(item => (item.name + ' ' + item.categoryCode).toLocaleLowerCase('vi-VN').includes(query)).forEach(item => addCategory(item.categoryCode));
    skills.filter(item => (item.name + ' ' + item.skillCode).toLocaleLowerCase('vi-VN').includes(query)).forEach(item => addSkill(item.skillCode));
    return { categories: categories.filter(item => categoryCodes.has(item.categoryCode)), skills: skills.filter(item => skillCodes.has(item.skillCode)) };
  }, [search, categories, skills]);
  const roots = filtered.categories.filter(item => !item.parentCategoryCode);

  async function refresh() {
    const [categoryItems, skillItems] = await Promise.all([
      loadAllPages(page => api<TaxonomyPage<TaxonomyCategory>>(`/taxonomy/categories?page=${page}&size=100`)),
      (async () => {
        const first = await api<{ taxonomyVersion: string; skills: TaxonomyPage<TaxonomySkill> }>(
          '/taxonomy/skills?includeDeprecated=true&page=0&size=100');
        const items = [...first.skills.content];
        for (let page = 1; page < first.skills.totalPages; page++) {
          const next = await api<{ skills: TaxonomyPage<TaxonomySkill> }>(
            `/taxonomy/skills?includeDeprecated=true&page=${page}&size=100`);
          items.push(...next.skills.content);
        }
        return items;
      })()
    ]);
    setCategories(categoryItems);
    setSkills(skillItems);
  }

  async function loadCatalog() {
    setLoading(true); setError('');
    try { await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không tải được danh mục.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void loadCatalog(); }, []);
  useEffect(() => {
    if (!selectedSkill) { setAliases([]); return; }
    let active = true;
    setAliases([]);
    api<TaxonomyAlias[]>(`/taxonomy/skills/${encodeURIComponent(selectedSkill.skillCode)}/aliases`)
      .then(value => { if (active) setAliases(value); }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Không tải được tên gọi khác.'); });
    setSkillCode(selectedSkill.skillCode); setSkillName(selectedSkill.name); setSkillCategoryCode(selectedSkill.categoryCode);
    setParentSkillCode(selectedSkill.parentSkillCode || '');
    return () => { active = false; };
  }, [selected?.kind, selected?.code, selectedSkill?.version]);
  useEffect(() => {
    if (!selectedCategory) return;
    setCategoryCode(selectedCategory.categoryCode); setCategoryName(selectedCategory.name);
    setParentCategoryCode(selectedCategory.parentCategoryCode || '');
  }, [selected?.kind, selected?.code]);

  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true); setError(''); setMessage('');
    try { await work(); await refresh(); setMessage(done); }
    catch (e) { setError(e instanceof Error ? e.message : 'Thao tác chưa hoàn tất.'); }
    finally { setBusy(false); }
  }

  function createCategory(event: FormEvent) {
    event.preventDefault();
    void act(() => command('/taxonomy/categories', 'POST', { categoryCode, name: categoryName, parentCategoryCode: parentCategoryCode || null }), 'Đã thêm danh mục.');
  }
  function saveCategory(event: FormEvent) {
    event.preventDefault(); if (!selectedCategory) return;
    void act(() => command(`/taxonomy/categories/${encodeURIComponent(selectedCategory.categoryCode)}`, 'PATCH', {
      expectedVersion: selectedCategory.version, name: categoryName, status: selectedCategory.status
    }), 'Đã cập nhật danh mục.');
  }
  function createSkill(event: FormEvent) {
    event.preventDefault();
    void act(() => command('/taxonomy/skills', 'POST', { skillCode, name: skillName, categoryCode: skillCategoryCode, parentSkillCode: parentSkillCode || null }), 'Đã thêm kỹ năng.');
  }
  function saveSkill(event: FormEvent) {
    event.preventDefault(); if (!selectedSkill) return;
    void act(() => command(`/taxonomy/skills/${encodeURIComponent(selectedSkill.skillCode)}`, 'PATCH', {
      expectedVersion: selectedSkill.version, name: skillName, categoryCode: skillCategoryCode,
      parentSkillCode: parentSkillCode || null, status: selectedSkill.status
    }), 'Đã cập nhật kỹ năng.');
  }
  function toggleStatus() {
    if (selectedCategory) void act(() => command(`/taxonomy/categories/${encodeURIComponent(selectedCategory.categoryCode)}`, 'PATCH', {
      expectedVersion: selectedCategory.version, name: selectedCategory.name,
      status: selectedCategory.status === 'ACTIVE' ? 'DEPRECATED' : 'ACTIVE'
    }), 'Đã đổi trạng thái danh mục.');
    if (selectedSkill) void act(() => command(`/taxonomy/skills/${encodeURIComponent(selectedSkill.skillCode)}`, 'PATCH', {
      expectedVersion: selectedSkill.version, name: selectedSkill.name, categoryCode: selectedSkill.categoryCode,
      parentSkillCode: selectedSkill.parentSkillCode, status: selectedSkill.status === 'ACTIVE' ? 'DEPRECATED' : 'ACTIVE'
    }), 'Đã đổi trạng thái kỹ năng.');
  }
  function createAlias(event: FormEvent) {
    event.preventDefault(); if (!selectedSkill) return;
    void act(() => command(`/taxonomy/skills/${encodeURIComponent(selectedSkill.skillCode)}/aliases`, 'POST', {
      alias: aliasText, expectedVersion: selectedSkill.version
    }), 'Đã thêm tên gọi khác.');
  }
  function deleteAlias(alias: TaxonomyAlias) {
    if (!selectedSkill) return;
    void act(() => command(`/taxonomy/skills/${encodeURIComponent(selectedSkill.skillCode)}/aliases/${alias.aliasId}`, 'DELETE', { expectedVersion: alias.version }), 'Đã gỡ tên gọi khác.');
  }
  async function resolveNames(event: FormEvent) {
    event.preventDefault();
    const values = lookupText.split('\n').map(value => value.trim()).filter(Boolean);
    if (!values.length || resolving) return;
    setError(''); setLookup([]); setResolving(true);
    try {
      const result = await send<{ items: TaxonomyResolution[] }>('/taxonomy/skills/resolve', 'POST', { values });
      setLookup(result.items);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tra cứu được tên kỹ năng.'); }
    finally { setResolving(false); }
  }

  return <section className="taxonomy-module">
    {error && <Notice message={error} />}{message && <div className="taxonomy-success" role="status">{message}</div>}
    <div className="taxonomy-tabs" role="tablist" aria-label="Chế độ danh mục">
      {([['tree', 'Cây kỹ năng chuẩn', 'layers'], ['aliases', 'Tên thay thế và tra cứu', 'search']] as const).map(([id, title, icon]) => <button
        type="button" role="tab" key={id} id={'taxonomy-tab-' + id} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
        aria-controls={'taxonomy-panel-' + id} onClick={() => setTab(id)} onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 'tree' : event.key === 'End' ? 'aliases' : id === 'tree' ? 'aliases' : 'tree';
          setTab(next); document.getElementById('taxonomy-tab-' + next)?.focus();
        }}><Icon name={icon} size={17} />{title}</button>)}
    </div>
    <div className="taxonomy-layout" role="tabpanel" id="taxonomy-panel-tree" aria-labelledby="taxonomy-tab-tree" hidden={tab !== 'tree'}>
      <section className="panel taxonomy-tree-panel"><div className="taxonomy-heading"><h2>Danh sách kỹ năng</h2>
        <button type="button" className="secondary" disabled={busy || loading} onClick={() => void loadCatalog()}><Icon name="refresh" size={16} /> Tải lại</button></div>
        <label className="taxonomy-search">Tìm kỹ năng<span><Icon name="search" size={17} /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nhập tên hoặc mã kỹ năng" /></span></label>
        {loading && !roots.length ? <p className="taxonomy-empty" role="status">Đang tải danh mục…</p>
          : roots.length === 0 ? <p className="taxonomy-empty">{search.trim() ? 'Không tìm thấy kỹ năng hoặc danh mục phù hợp.' : 'Chưa có danh mục kỹ năng.'}</p>
          : <ul className="taxonomy-tree">{roots.map(item => <CategoryBranch key={item.categoryCode} category={item} categories={filtered.categories} skills={filtered.skills} selected={selected} choose={chooseNode} />)}</ul>}
        {canWrite && <div className="taxonomy-tree-actions"><button type="button" className="secondary" disabled={busy || !canWrite} onClick={() => openCreator('category')}>Thêm danh mục</button>
          <button type="button" className="secondary" disabled={busy || !canWrite || categories.length === 0} onClick={() => openCreator('skill')}>Thêm kỹ năng</button>
        </div>}
      </section>
      <section className="panel taxonomy-editor" ref={detailPanel} tabIndex={-1} aria-label="Chi tiết danh mục kỹ năng">
        {editorMode === 'category' ? <><div className="taxonomy-heading"><h2>Tạo danh mục</h2><button type="button" className="text-button" disabled={busy} onClick={() => setEditorMode(null)}>Đóng biểu mẫu</button></div>
          <form onSubmit={createCategory}><label>Mã danh mục<input required pattern="[A-Z][A-Z0-9_]{0,63}" value={categoryCode} onChange={e => setCategoryCode(e.target.value)} placeholder="PROGRAMMING" /></label>
            <label>Tên danh mục<input required maxLength={128} value={categoryName} onChange={e => setCategoryName(e.target.value)} /></label>
            <label>Mã danh mục cha<select value={parentCategoryCode} onChange={e => setParentCategoryCode(e.target.value)}><option value="">Không có</option>{categories.map(item => <option key={item.categoryCode} value={item.categoryCode}>{item.name} · {item.categoryCode}</option>)}</select></label>
            <button disabled={busy || !canWrite}>Lưu danh mục mới</button></form>
        </> : editorMode === 'skill' ? <><div className="taxonomy-heading"><h2>Tạo kỹ năng</h2><button type="button" className="text-button" disabled={busy} onClick={() => setEditorMode(null)}>Đóng biểu mẫu</button></div>
          <form onSubmit={createSkill}><label>Mã kỹ năng<input required pattern="[A-Z][A-Z0-9_]{0,63}" value={skillCode} onChange={e => setSkillCode(e.target.value)} placeholder="JAVA" /></label>
            <label>Tên chuẩn<input required maxLength={128} value={skillName} onChange={e => setSkillName(e.target.value)} /></label>
            <label>Danh mục<select required value={skillCategoryCode} onChange={e => setSkillCategoryCode(e.target.value)}><option value="">Chọn danh mục</option>{categories.map(item => <option key={item.categoryCode} value={item.categoryCode}>{item.name} · {item.categoryCode}</option>)}</select></label>
            <label>Mã kỹ năng cha (nếu có)<input value={parentSkillCode} onChange={e => setParentSkillCode(e.target.value)} /></label>
            <button disabled={busy || !canWrite || categories.length === 0}>Lưu kỹ năng mới</button></form>
        </> : selectedItem ? <><div className="taxonomy-heading"><h2>{selectedSkill ? 'Chi tiết kỹ năng' : 'Chi tiết danh mục'}</h2>
          <span className={'status-badge ' + selectedItem.status.toLowerCase()}><span className="status-dot" aria-hidden="true" />{selectedItem.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng sử dụng'}</span></div>
          <div className="taxonomy-detail-copy"><h3>{selectedItem.name}</h3>
            <code className="subtle-code">{selectedSkill?.skillCode || selectedCategory?.categoryCode}</code>
            <p>Nhóm cha: <strong>{parentName || 'Không có'}</strong></p>
            {selectedSkill && <p>Tên thay thế: <span>{aliases.length ? aliases.map(alias => alias.alias).join(', ') : 'Chưa có tên thay thế'}</span></p>}</div>
          <div className="button-row">{canWrite && <><button type="button" className="secondary" disabled={busy} aria-expanded={editorMode === 'edit'} onClick={() => setEditorMode(value => value === 'edit' ? null : 'edit')}>Chỉnh sửa</button>
            <button type="button" className="secondary" disabled={busy} onClick={toggleStatus}>{selectedItem.status === 'DEPRECATED' ? 'Kích hoạt lại' : 'Ngừng sử dụng'}</button></>}
            {selectedSkill && <button type="button" onClick={() => setTab('aliases')}>Xem tên thay thế</button>}</div>
        {editorMode === 'edit' && (selectedCategory ? <form onSubmit={saveCategory}><label>Tên danh mục<input required value={categoryName} onChange={e => setCategoryName(e.target.value)} /></label><button disabled={busy || !canWrite}>Lưu thay đổi</button></form>
          : <><form onSubmit={saveSkill}><label>Tên chuẩn<input required value={skillName} onChange={e => setSkillName(e.target.value)} /></label>
            <label>Danh mục<select value={skillCategoryCode} onChange={e => setSkillCategoryCode(e.target.value)}>{categories.map(item => <option key={item.categoryCode} value={item.categoryCode}>{item.name}</option>)}</select></label>
            <label>Kỹ năng cha<input value={parentSkillCode} onChange={e => setParentSkillCode(e.target.value)} /></label><button disabled={busy || !canWrite}>Lưu thay đổi</button></form>
            </>)}
        </> : <div className="taxonomy-detail-empty"><EmptyState icon="layers" title="Chọn một kỹ năng hoặc danh mục để xem chi tiết" /></div>}
      </section>
    </div>
    <div className="taxonomy-alias-layout" role="tabpanel" id="taxonomy-panel-aliases" aria-labelledby="taxonomy-tab-aliases" hidden={tab !== 'aliases'}>
      <section className="panel taxonomy-lookup-card taxonomy-alias-card">
        <h2><span><Icon name="layers" size={18} /></span>Tên thay thế</h2>
        <div className="taxonomy-skill-picker">
          <label className="taxonomy-lookup-field">Tìm kỹ năng<input type="search" value={aliasSearch} placeholder="Nhập tên hoặc mã kỹ năng" onChange={event => {
            setAliasSearch(event.target.value);
            if (aliasSkillList.current) aliasSkillList.current.scrollTop = 0;
          }} /></label>
          {aliasSkills.length > 0 ? <ul className="taxonomy-skill-options taxonomy-scroll-region" ref={aliasSkillList} aria-label="Chọn kỹ năng">
            {aliasSkills.map(skill => <li key={skill.skillCode}>
              <button type="button" aria-pressed={selectedSkill?.skillCode === skill.skillCode} onClick={() => chooseNode({ kind: 'skill', code: skill.skillCode })}>
                <span className="taxonomy-skill-name">{skill.name}</span><span className="taxonomy-skill-code">{skill.skillCode}</span>
                {selectedSkill?.skillCode === skill.skillCode && <Icon name="check" size={16} />}
              </button>
            </li>)}
          </ul> : <p className="taxonomy-alias-empty">{loading ? 'Đang tải kỹ năng…' : aliasQuery ? 'Không tìm thấy kỹ năng phù hợp.' : 'Chưa có kỹ năng để chọn.'}</p>}
        </div>
        {selectedAliases.length > 0 ? <div className="taxonomy-aliases taxonomy-scroll-region" role="region" aria-label="Danh sách tên thay thế" tabIndex={0}>
          <table className="data-table"><thead><tr><th>Tên thay thế</th>{canWrite && <th>Gỡ tên</th>}</tr></thead>
            <tbody>{selectedAliases.map(alias => <tr key={alias.aliasId}><td>{alias.alias}</td>{canWrite && <td><button type="button" className="text-button" disabled={busy} aria-label={'Gỡ ' + alias.alias} onClick={() => deleteAlias(alias)}>Gỡ</button></td>}</tr>)}</tbody></table>
        </div> : selectedSkill && <p className="taxonomy-alias-empty">Kỹ năng này chưa có tên thay thế.</p>}
        {selectedSkill && canWrite && <form className="taxonomy-lookup-form" onSubmit={createAlias}>
          <label className="taxonomy-lookup-field">Thêm tên gọi khác<input required maxLength={128} value={aliasText} onChange={event => setAliasText(event.target.value)} placeholder="Tên thường dùng" /></label>
          <button disabled={busy}>Thêm tên</button>
        </form>}
      </section>
      <section className="panel taxonomy-lookup-card taxonomy-resolver">
        <h2><span><Icon name="search" size={18} /></span>Tra cứu tên kỹ năng</h2>
        <form className="taxonomy-lookup-form" onSubmit={resolveNames} aria-busy={resolving}>
          <label className="taxonomy-lookup-field">Các tên cần tra cứu<textarea rows={3} value={lookupText} onChange={e => setLookupText(e.target.value)} placeholder="Ví dụ: Java Core" aria-describedby="taxonomy-lookup-hint" /></label>
          <p id="taxonomy-lookup-hint">Nhập mỗi tên trên một dòng.</p>
          <button disabled={!lookupText.trim() || resolving}><Icon name="search" size={16} />{resolving ? 'Đang tra cứu…' : 'Tra cứu'}</button>
        </form>
      </section>
      {lookup.length > 0 && <section className="panel taxonomy-lookup-results" aria-label="Kết quả tra cứu">
        <h2>Kết quả tra cứu</h2>
        <div className="table-wrap taxonomy-scroll-region" role="region" aria-label="Bảng kết quả tra cứu" tabIndex={0}><table className="data-table"><thead><tr><th>Tên tra cứu</th><th>Mã kỹ năng</th><th>Kết quả</th></tr></thead>
          <tbody>{lookup.map((item, index) => <tr key={`${index}-${item.input}`}><td>{item.input}</td><td>{item.skillCode || '—'}</td><td><span className="taxonomy-lookup-status" data-resolved={item.status === 'RESOLVED'}>{item.status === 'RESOLVED' ? 'Đã khớp' : 'Chưa khớp'}</span></td></tr>)}</tbody></table></div>
      </section>}
    </div>
  </section>;
}

import { useEffect, useId, useState, type ReactNode } from 'react';
import { Icon, Notice } from '../../../components';
import { PagerNav } from '../../../ui/PagerNav';
import { failureMessage } from './errors';
import { readSkillCatalog, type CatalogSkill, type SkillCatalog } from './skillCatalog';
import { SkillCatalogContext } from './SkillCatalogContext';

type SkillPickGroup = 'required' | 'preferred';

export function SkillCatalogPicker({
  selected,
  requiredCodes = [],
  preferredCodes = [],
  taxonomyVersion = '',
  onPick,
  onVersion,
  children,
}: {
  selected: string[];
  requiredCodes?: string[];
  preferredCodes?: string[];
  taxonomyVersion?: string;
  onPick: (skill: CatalogSkill, group: SkillPickGroup, taxonomyVersion: string) => void;
  onVersion: (version: string) => void;
  children?: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [catalog, setCatalog] = useState<SkillCatalog | null>(null);
  const [knownSkills, setKnownSkills] = useState<Record<string, CatalogSkill>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const searchId = useId();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const delay = query ? 200 : 0;
    const timer = window.setTimeout(async () => {
      try {
        const result = await readSkillCatalog(query, page, controller.signal);
        if (!result?.skills || !Array.isArray(result.skills.content)) {
          if (!controller.signal.aborted) setCatalog(null);
          return;
        }
        setCatalog(result);
        setKnownSkills(previous => {
          const next = { ...previous };
          for (const skill of result.skills.content) next[skill.skillCode] = skill;
          return next;
        });
      } catch (thrown) {
        if (!controller.signal.aborted) {
          setCatalog(null);
          setError(failureMessage(thrown));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, page, refresh]);

  const trimmedQuery = query.trim();

  return (
    <SkillCatalogContext.Provider value={knownSkills}>
      <div className="demand-skills-unified">
        <div className="cooperation-catalog is-open demand-skill-picker">
          <div className="demand-skill-lookup-top">
            <label htmlFor={searchId}>Tìm kỹ năng theo tên hoặc mã</label>
            <div className="demand-skill-search-control">
              <Icon name="search" size={16} />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={event => {
                  setQuery(event.target.value);
                  setPage(0);
                }}
                placeholder="Gõ tên hoặc mã kỹ năng (VD: Java, Excel, CHEM_3)..."
              />
              {query && (
                <button
                  type="button"
                  className="demand-skill-search-clear"
                  aria-label="Xóa từ khóa tìm kỹ năng"
                  onClick={() => {
                    setQuery('');
                    setPage(0);
                  }}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
          </div>

          {catalog && (
            <div className="demand-skill-version-bar">
              <span className="demand-skill-version-meta">
                <strong>Danh mục kỹ năng hiện hành</strong>
                {taxonomyVersion === catalog.taxonomyVersion && (
                  <span className="demand-skill-version-active">Đang áp dụng</span>
                )}
              </span>
              <button
                type="button"
                className="secondary demand-version-apply-btn"
                onClick={() => onVersion(catalog.taxonomyVersion)}
              >
                Áp dụng danh mục kỹ năng
              </button>
            </div>
          )}

          {loading && (
            <div className="demand-skill-catalog-frame is-loading">
              <p className="field-hint">Đang tải danh mục kỹ năng...</p>
            </div>
          )}

          {error && (
            <div className="demand-skill-catalog-frame is-error">
              <Notice message={error} tone="error" />
              <button
                type="button"
                className="secondary demand-retry-catalog-btn"
                onClick={() => setRefresh(count => count + 1)}
              >
                <Icon name="refresh" size={14} />
                Thử tải kỹ năng lại
              </button>
            </div>
          )}

          {catalog && !loading && (
            <div className="demand-skill-catalog-frame">
              {catalog.skills.content.length > 0 ? (
                <ul className="demand-skill-catalog-list" aria-label="Kết quả tra cứu kỹ năng">
                  {catalog.skills.content.map(skill => {
                    const inRequired = requiredCodes.includes(skill.skillCode);
                    const inPreferred = preferredCodes.includes(skill.skillCode);
                    const alreadySelected = selected.includes(skill.skillCode) || inRequired || inPreferred;
                    return (
                      <li
                        key={skill.skillCode}
                        className={'demand-skill-catalog-item' + (alreadySelected ? ' is-selected' : '')}
                      >
                        <div className="demand-skill-catalog-info">
                          <strong>{skill.name}</strong>
                          <span className="demand-skill-code-pill">{skill.skillCode}</span>
                        </div>
                        <div className="demand-skill-catalog-actions">
                          <button
                            type="button"
                            className={'secondary demand-pick-btn' + (inRequired ? ' is-picked' : '')}
                            disabled={alreadySelected}
                            aria-label={`Chọn ${skill.skillCode} bắt buộc`}
                            onClick={() => onPick(skill, 'required', catalog.taxonomyVersion)}
                          >
                            {inRequired ? '✓ Bắt buộc' : '+ Bắt buộc'}
                          </button>
                          <button
                            type="button"
                            className={'secondary demand-pick-btn' + (inPreferred ? ' is-picked' : '')}
                            disabled={alreadySelected}
                            aria-label={`Chọn ${skill.skillCode} ưu tiên`}
                            onClick={() => onPick(skill, 'preferred', catalog.taxonomyVersion)}
                          >
                            {inPreferred ? '✓ Ưu tiên' : '+ Ưu tiên'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="demand-skill-catalog-empty">
                  <p className="field-hint">
                    {trimmedQuery
                      ? `Không tìm thấy kỹ năng khớp “${trimmedQuery}”.`
                      : 'Danh mục kỹ năng chưa có dữ liệu. Cần bổ sung kỹ năng trước khi chọn.'}
                  </p>
                  {trimmedQuery && (
                    <div className="demand-skill-catalog-actions">
                      <button
                        type="button"
                        className="secondary demand-pick-btn"
                        disabled={selected.includes(trimmedQuery)}
                        onClick={() =>
                          onPick(
                            { skillCode: trimmedQuery, name: trimmedQuery } as CatalogSkill,
                            'required',
                            catalog.taxonomyVersion,
                          )
                        }
                      >
                        + Dùng mã “{trimmedQuery}” (Bắt buộc)
                      </button>
                      <button
                        type="button"
                        className="secondary demand-pick-btn"
                        disabled={selected.includes(trimmedQuery)}
                        onClick={() =>
                          onPick(
                            { skillCode: trimmedQuery, name: trimmedQuery } as CatalogSkill,
                            'preferred',
                            catalog.taxonomyVersion,
                          )
                        }
                      >
                        + Ưu tiên
                      </button>
                    </div>
                  )}
                </div>
              )}

              {catalog.skills.totalPages > 1 && (
                <div className="demand-skill-catalog-pager">
                  <PagerNav
                    page={catalog.skills.page}
                    totalPages={catalog.skills.totalPages}
                    totalElements={catalog.skills.totalElements}
                    unitLabel="kỹ năng"
                    busy={loading}
                    inline
                    onChange={setPage}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {children}
      </div>
    </SkillCatalogContext.Provider>
  );
}

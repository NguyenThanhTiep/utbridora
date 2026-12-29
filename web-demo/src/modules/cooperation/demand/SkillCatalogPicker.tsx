import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon, Notice } from '../../../components';
import { failureMessage } from './errors';
import { readSkillCatalog, type CatalogSkill, type SkillCatalog } from './skillCatalog';
import { SkillCatalogContext } from './SkillCatalogContext';
import { SkillFields } from './SkillFields';
import type { SkillRow } from './form';

type SkillPickGroup = 'required' | 'preferred';

const searchFold = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi').trim();

function SkillGroupSearch({
  group,
  skills,
  totalElements,
  serverSearchEnabled,
  requiredCodes,
  preferredCodes,
  taxonomyVersion,
  disabled,
  onPick,
}: {
  group: SkillPickGroup;
  skills: CatalogSkill[];
  totalElements: number;
  serverSearchEnabled: boolean;
  requiredCodes: string[];
  preferredCodes: string[];
  taxonomyVersion: string;
  disabled?: boolean;
  onPick: (skill: CatalogSkill, group: SkillPickGroup, taxonomyVersion: string) => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [remoteSkills, setRemoteSkills] = useState<CatalogSkill[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [placement, setPlacement] = useState({ above: false, height: 240 });

  const isRequired = group === 'required';
  const groupLabel = isRequired ? 'kỹ năng bắt buộc' : 'kỹ năng ưu tiên';
  const trimmed = query.trim();
  const folded = searchFold(trimmed);

  // If the full catalog has > 100 skills, query the server when user types.
  useEffect(() => {
    if (!serverSearchEnabled || !trimmed) {
      setRemoteSkills(null);
      return;
    }
    setRemoteSkills(null);
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await readSkillCatalog(trimmed, 0, controller.signal, 50);
        if (!controller.signal.aborted && Array.isArray(res?.skills?.content)) {
          setRemoteSkills(res.skills.content.filter(s => s.status === 'ACTIVE'));
        }
      } catch {
        // Keep local filter results on transient network error
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [serverSearchEnabled, trimmed]);

  const sourceList = remoteSkills ?? skills;
  const filtered = folded
    ? sourceList.filter(skill => searchFold(`${skill.name} ${skill.skillCode}`).includes(folded))
    : sourceList;

  const isSelected = (code: string) => requiredCodes.includes(code) || preferredCodes.includes(code);
  const selectableIndexes = filtered
    .map((skill, idx) => (isSelected(skill.skillCode) ? -1 : idx))
    .filter(idx => idx >= 0);

  useLayoutEffect(() => {
    const anchor = inputRef.current?.parentElement;
    const panel = popupRef.current;
    const options = listRef.current;
    if (!open || !anchor || !panel || !options) return;
    const updatePlacement = () => {
      const bounds = anchor.getBoundingClientRect();
      const chromeHeight = panel.offsetHeight - options.offsetHeight;
      const below = window.innerHeight - bounds.bottom - 14;
      const above = bounds.top - 14;
      const preferredHeight = chromeHeight + Math.min(250, options.scrollHeight);
      const placeAbove = below < preferredHeight && above > below;
      const height = Math.max(80, Math.min(250, Math.floor((placeAbove ? above : below) - chromeHeight)));
      setPlacement(prev => (prev.above === placeAbove && prev.height === height ? prev : { above: placeAbove, height }));
    };
    const observer = new ResizeObserver(updatePlacement);
    observer.observe(anchor);
    observer.observe(panel);
    window.addEventListener('scroll', updatePlacement, true);
    window.addEventListener('resize', updatePlacement);
    updatePlacement();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', updatePlacement, true);
      window.removeEventListener('resize', updatePlacement);
    };
  }, [open, filtered.length]);

  useEffect(() => {
    const container = listRef.current;
    const option = container?.children[active] as HTMLElement | undefined;
    if (!container || !option) return;
    if (option.offsetTop < container.scrollTop) container.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = option.offsetTop + option.offsetHeight - container.clientHeight;
    }
  }, [active]);

  const choose = (skill: CatalogSkill) => {
    if (isSelected(skill.skillCode)) return;
    onPick(skill, group, taxonomyVersion);
    setQuery('');
    setOpen(false);
    setActive(-1);
    inputRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      if (!selectableIndexes.length) return;
      setActive(current => {
        const pos = selectableIndexes.indexOf(current);
        if (event.key === 'ArrowDown') {
          return pos < 0 ? selectableIndexes[0] : selectableIndexes[(pos + 1) % selectableIndexes.length];
        }
        return pos <= 0 ? selectableIndexes[selectableIndexes.length - 1] : selectableIndexes[pos - 1];
      });
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (active >= 0 && filtered[active] && !isSelected(filtered[active].skillCode)) {
        choose(filtered[active]);
      } else if (selectableIndexes.length === 1) {
        choose(filtered[selectableIndexes[0]]);
      } else {
        setOpen(false);
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActive(-1);
    } else if (event.key === 'Tab') {
      setOpen(false);
      setActive(-1);
    }
  };

  const countLabel = totalElements > 0 ? ` (${totalElements} kỹ năng)` : '';
  const optionId = (index: number) => `${id}-opt-${index}`;

  return (
    <div
      className={'demand-skill-combobox demand-group-search' + (open ? ' is-open' : '')}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setActive(-1);
        }
      }}
    >
      <label className="cooperation-sr-only" htmlFor={id}>
        Tìm và thêm {groupLabel}
      </label>
      <div className="input-control demand-group-search-control">
        <Icon name="search" size={15} />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={disabled}
          value={query}
          placeholder={`Tìm hoặc chọn ${groupLabel}${countLabel}...`}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-activedescendant={open && active >= 0 && filtered[active] ? optionId(active) : undefined}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          onChange={event => {
            setQuery(event.target.value);
            if (!open) setOpen(true);
            setActive(-1);
          }}
        />
        {query ? (
          <button
            type="button"
            tabIndex={-1}
            className="demand-skill-suggest-toggle"
            aria-label={`Xóa từ khóa tìm ${groupLabel}`}
            onMouseDown={event => event.preventDefault()}
            onClick={() => {
              setQuery('');
              setActive(-1);
              inputRef.current?.focus();
            }}
          >
            <Icon name="close" size={14} />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            className="demand-skill-suggest-toggle"
            aria-label={`Mở danh sách ${groupLabel}`}
            aria-expanded={open}
            aria-controls={open ? `${id}-list` : undefined}
            onMouseDown={event => event.preventDefault()}
            onClick={() => {
              const nextOpen = !open;
              inputRef.current?.focus();
              setOpen(nextOpen);
            }}
          >
            <Icon name="chevron-down" size={16} />
          </button>
        )}

        {open && (
          <div ref={popupRef} className={'demand-skill-suggestions' + (placement.above ? ' is-above' : '')}>
            <div className="demand-skill-suggestions-heading">
              <strong>{trimmed ? 'Kết quả tìm trong danh mục' : 'Danh mục kỹ năng hiện có'}</strong>
              <span>{filtered.length}{totalElements > filtered.length && !trimmed ? `/${totalElements}` : ''}</span>
            </div>
            <div
              ref={listRef}
              id={`${id}-list`}
              role="listbox"
              aria-label={`Danh sách ${groupLabel}`}
              className="demand-skill-options"
              style={{ maxHeight: placement.height }}
            >
              {filtered.map((skill, index) => {
                const inReq = requiredCodes.includes(skill.skillCode);
                const inPref = preferredCodes.includes(skill.skillCode);
                const picked = inReq || inPref;
                return (
                  <button
                    key={skill.skillCode}
                    id={optionId(index)}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    disabled={picked}
                    aria-selected={active === index}
                    className={
                      'demand-skill-option' +
                      (active === index ? ' is-active' : '') +
                      (picked ? ' is-picked' : '')
                    }
                    title={`${skill.name} (${skill.skillCode})`}
                    onMouseDown={event => event.preventDefault()}
                    onMouseEnter={() => { if (!picked) setActive(index); }}
                    onClick={() => choose(skill)}
                  >
                    <span className="demand-skill-option-main">
                      <span>{skill.name}</span>
                      <code>{skill.skillCode}</code>
                    </span>
                    {picked && (
                      <span className={'demand-skill-option-badge' + (inReq ? ' is-req' : ' is-pref')}>
                        {inReq ? '✓ Bắt buộc' : '✓ Ưu tiên'}
                      </span>
                    )}
                  </button>
                );
              })}

              {!filtered.length && (
                <div className="demand-skill-no-suggestions-box">
                  <p className="demand-skill-no-suggestions">
                    {trimmed
                      ? `Không tìm thấy kỹ năng khớp “${trimmed}”.`
                      : 'Danh mục kỹ năng chưa có dữ liệu.'}
                  </p>
                  {trimmed && !isSelected(trimmed) && (
                    <button
                      type="button"
                      className="secondary demand-pick-btn"
                      onMouseDown={event => event.preventDefault()}
                      onClick={() => choose({ skillCode: trimmed, name: trimmed } as CatalogSkill)}
                    >
                      + Dùng mã “{trimmed}”
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="demand-skill-suggestions-note">
              Bấm chọn hoặc dùng phím mũi tên + Enter để thêm nhanh.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function SkillCatalogPicker({
  selected,
  requiredRows,
  preferredRows,
  taxonomyVersion = '',
  onPick,
  onChangeRequired,
  onChangePreferred,
  onVersion,
  requiredError,
  preferredError,
}: {
  selected: string[];
  requiredRows: SkillRow[];
  preferredRows: SkillRow[];
  taxonomyVersion?: string;
  onPick: (skill: CatalogSkill, group: SkillPickGroup, taxonomyVersion: string) => void;
  onChangeRequired: (rows: SkillRow[]) => void;
  onChangePreferred: (rows: SkillRow[]) => void;
  onVersion: (version: string) => void;
  requiredError?: string;
  preferredError?: string;
}) {
  const [refresh, setRefresh] = useState(0);
  const [catalog, setCatalog] = useState<SkillCatalog | null>(null);
  const [knownSkills, setKnownSkills] = useState<Record<string, CatalogSkill>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void readSkillCatalog('', 0, controller.signal, 100)
      .then(result => {
        if (controller.signal.aborted) return;
        if (!result?.skills || !Array.isArray(result.skills.content)) {
          setCatalog(null);
          return;
        }
        setCatalog(result);
        setKnownSkills(previous => {
          const next = { ...previous };
          for (const skill of result.skills.content) next[skill.skillCode] = skill;
          return next;
        });
      })
      .catch(thrown => {
        if (!controller.signal.aborted) {
          setCatalog(null);
          setError(failureMessage(thrown));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refresh]);

  const missingKey = [...new Set(selected.map(code => code.trim()).filter(code => code && !knownSkills[code]))]
    .sort()
    .join(',');

  useEffect(() => {
    if (!missingKey) return;
    const codes = missingKey.split(',').filter(Boolean).slice(0, 12);
    const controller = new AbortController();
    void Promise.all(
      codes.map(async code => {
        try {
          const result = await readSkillCatalog(code, 0, controller.signal, 10);
          return result?.skills?.content?.find(skill => skill.skillCode === code);
        } catch {
          return undefined;
        }
      }),
    ).then(resolved => {
      if (controller.signal.aborted) return;
      const found = resolved.filter((skill): skill is CatalogSkill => !!skill);
      if (!found.length) return;
      setKnownSkills(previous => {
        const next = { ...previous };
        for (const skill of found) next[skill.skillCode] = skill;
        return next;
      });
    });
    return () => controller.abort();
  }, [missingKey]);

  const activeSkills = (catalog?.skills.content || []).filter(skill => !skill.status || skill.status === 'ACTIVE');
  const totalElements = catalog?.skills.totalElements ?? activeSkills.length;
  const requiredCodes = requiredRows.map(row => row.skillCode.trim()).filter(Boolean);
  const preferredCodes = preferredRows.map(row => row.skillCode.trim()).filter(Boolean);
  const effectiveVersion = catalog?.taxonomyVersion || taxonomyVersion;
  const needsVersionApply = !!catalog && taxonomyVersion !== catalog.taxonomyVersion;

  return (
    <SkillCatalogContext.Provider value={knownSkills}>
      <div className="demand-skill-picker demand-skills-type-b">
        {loading && (
          <div className="demand-skill-status-bar">
            <span className="field-hint">Đang tải danh mục kỹ năng...</span>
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
          <div className="demand-skill-version-bar">
            <span className="demand-skill-version-meta">
              <strong>Danh mục kỹ năng hiện hành</strong>
              {totalElements > 0 && <span className="demand-skill-total-chip">{totalElements} kỹ năng</span>}
              {!needsVersionApply && <span className="demand-skill-version-active">Đang áp dụng</span>}
            </span>
            {needsVersionApply && (
              <button
                type="button"
                className="secondary demand-version-apply-btn"
                onClick={() => onVersion(catalog.taxonomyVersion)}
              >
                Áp dụng danh mục kỹ năng
              </button>
            )}
          </div>
        )}

        {catalog && !loading && activeSkills.length === 0 && (
          <p className="field-hint demand-skill-empty-catalog-note">
            Danh mục kỹ năng chưa có dữ liệu. Cần bổ sung kỹ năng trước khi chọn.
          </p>
        )}

        <div className="demand-skills-two-col">
          <div className="demand-skill-col is-required">
            <div className="demand-skill-group-header">
              <div className="demand-skill-group-title">
                <span>Kỹ năng bắt buộc</span>
                <span className="demand-section-count" aria-hidden="true">{requiredRows.length}</span>
              </div>
              <span className="demand-skill-col-hint">Sinh viên cần đáp ứng</span>
            </div>
            <SkillGroupSearch
              group="required"
              skills={activeSkills}
              totalElements={totalElements}
              serverSearchEnabled={totalElements > activeSkills.length}
              requiredCodes={requiredCodes}
              preferredCodes={preferredCodes}
              taxonomyVersion={effectiveVersion}
              onPick={(skill, group, version) => {
                setKnownSkills(previous => ({ ...previous, [skill.skillCode]: skill }));
                onPick(skill, group, version);
              }}
            />
            <SkillFields error={requiredError} label="Bắt buộc" rows={requiredRows} change={onChangeRequired} />
          </div>

          <div className="demand-skill-col is-preferred">
            <div className="demand-skill-group-header">
              <div className="demand-skill-group-title">
                <span>Kỹ năng ưu tiên</span>
                <span className="demand-section-count is-preferred" aria-hidden="true">{preferredRows.length}</span>
              </div>
              <span className="demand-skill-col-hint">Điểm cộng khi xét chọn</span>
            </div>
            <SkillGroupSearch
              group="preferred"
              skills={activeSkills}
              totalElements={totalElements}
              serverSearchEnabled={totalElements > activeSkills.length}
              requiredCodes={requiredCodes}
              preferredCodes={preferredCodes}
              taxonomyVersion={effectiveVersion}
              onPick={(skill, group, version) => {
                setKnownSkills(previous => ({ ...previous, [skill.skillCode]: skill }));
                onPick(skill, group, version);
              }}
            />
            <SkillFields error={preferredError} label="Ưu tiên" rows={preferredRows} change={onChangePreferred} />
          </div>
        </div>
      </div>
    </SkillCatalogContext.Provider>
  );
}

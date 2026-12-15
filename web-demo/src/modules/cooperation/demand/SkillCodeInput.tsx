import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../../components';
import type { CatalogSkill } from './skillCatalog';

const searchText = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi');

export function SkillCodeInput({ label, value, skills, change }: {
  label: string; value: string; skills: CatalogSkill[]; change: (code: string) => void;
}) {
  const id = useId(), input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [active, setActive] = useState(-1);
  const [placement, setPlacement] = useState({ above: false, height: 220 });
  const query = searchText(value.trim());
  const suggestions = skills.filter(skill => searchText(skill.skillCode + ' ' + skill.name).includes(query));
  const optionId = (index: number) => id + '-option-' + index;

  useLayoutEffect(() => {
    const anchor = input.current?.parentElement, panel = popup.current, options = list.current;
    if (!open || !anchor || !panel || !options) return;
    const updatePlacement = () => {
      const bounds = anchor.getBoundingClientRect();
      const chromeHeight = panel.offsetHeight - options.offsetHeight;
      const below = window.innerHeight - bounds.bottom - 14, above = bounds.top - 14;
      const preferredHeight = chromeHeight + Math.min(220, options.scrollHeight);
      const placeAbove = below < preferredHeight && above > below;
      const height = Math.max(0, Math.min(220, Math.floor((placeAbove ? above : below) - chromeHeight)));
      setPlacement(previous => previous.above === placeAbove && previous.height === height ? previous : { above: placeAbove, height });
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
  }, [open, suggestions.length]);

  function show() { setActive(-1); setOpen(true); }
  function pick(skill: CatalogSkill) {
    change(skill.skillCode); input.current?.focus({ preventScroll: true }); setOpen(false); setActive(-1);
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) show();
      if (suggestions.length) setActive(index => event.key === 'ArrowDown'
        ? (index + 1) % suggestions.length : index <= 0 ? suggestions.length - 1 : index - 1);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (active >= 0 && suggestions[active]) pick(suggestions[active]);
      else setOpen(false);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); setOpen(false); setActive(-1);
    } else if (event.key === 'Tab') setOpen(false);
  }

  useEffect(() => {
    const container = list.current, option = container?.children[active] as HTMLElement | undefined;
    if (!container || !option) return;
    if (option.offsetTop < container.scrollTop) container.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = option.offsetTop + option.offsetHeight - container.clientHeight;
    }
  }, [active]);

  return <div className={'field demand-skill-combobox' + (open ? ' is-open' : '')}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); } }}>
    <label htmlFor={id}>Mã kỹ năng</label>
    <div className="input-control">
      <input ref={input} id={id} type="text" role="combobox" aria-label={label} required maxLength={64}
        autoComplete="off" autoCapitalize="none" spellCheck={false} value={value} placeholder="Nhập mã hoặc chọn gợi ý"
        aria-autocomplete="list" aria-expanded={open} aria-controls={open ? id + '-list' : undefined}
        aria-activedescendant={open && active >= 0 && suggestions[active] ? optionId(active) : undefined}
        onFocus={show} onClick={() => { if (!open) show(); }} onKeyDown={keyDown}
        onChange={event => { change(event.target.value); if (!open) show(); setActive(-1); }} />
      <button type="button" tabIndex={-1} className="demand-skill-suggest-toggle" aria-label={'Gợi ý ' + label.toLocaleLowerCase('vi')}
        aria-expanded={open} aria-controls={open ? id + '-list' : undefined}
        onMouseDown={event => event.preventDefault()} onClick={() => { input.current?.focus(); if (open) setOpen(false); else show(); }}>
        <Icon name="chevron-down" size={16} />
      </button>
    {open && <div ref={popup} className={'demand-skill-suggestions' + (placement.above ? ' is-above' : '')}>
      <div className="demand-skill-suggestions-heading"><strong>Gợi ý kỹ năng</strong><span>{suggestions.length}</span></div>
      <div ref={list} id={id + '-list'} role="listbox" aria-label={'Gợi ý cho ' + label.toLocaleLowerCase('vi')}
        className="demand-skill-options" style={{ maxHeight: placement.height }}>
        {suggestions.map((skill, index) => <button key={skill.skillCode} id={optionId(index)} type="button" role="option" tabIndex={-1}
          aria-selected={active === index} className={'demand-skill-option' + (active === index ? ' is-active' : '')}
          title={`${skill.name} (${skill.skillCode})`}
          onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => pick(skill)}>
          <span>{skill.name}</span><code title={skill.skillCode}>{skill.skillCode}</code>
        </button>)}
        {!suggestions.length && <p className="demand-skill-no-suggestions">{skills.length
          ? 'Chưa có gợi ý phù hợp. Bạn có thể nhập mã chính thức.' : 'Tra cứu kỹ năng ở trên hoặc nhập mã chính thức.'}</p>}
      </div>
      <p className="demand-skill-suggestions-note">Gợi ý từ danh mục đã tải.</p>
    </div>}
    </div>
  </div>;
}

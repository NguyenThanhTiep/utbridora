import {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import './enterprise-workspace.css';
import './lumen-seven-day.css';

export type WorkspaceView = {id: string; label: string; content: ReactNode};

/** Visited views stay mounted so local drafts and media sessions survive navigation. */
export function WorkspaceViews({items, label, initial, value, onChange, shared}: {
  items: WorkspaceView[]; label: string; initial?: string; value?: string; onChange?: (id: string) => void;
  shared?: {ids: string[]; content: ReactNode};
}) {
  const identity = useId(), navigation = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(initial || items[0]?.id);
  const [visited, setVisited] = useState<string[]>([initial || items[0]?.id]);
  const requested = value ?? selected;
  const active = items.some(item => item.id === requested) ? requested : items[0]?.id;
  useEffect(() => {
    if (!active) return;
    setVisited(previous => previous.includes(active) ? previous : [...previous, active]);
  }, [active]);
  function choose(id: string) {
    setVisited(old => old.includes(id) ? old : [...old, id]);
    setSelected(id); onChange?.(id);
  }
  return <div className="ws-views">
    <div className="ws-view-tabs" role="tablist" aria-label={label} ref={navigation} onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]:not(:disabled)')];
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      event.preventDefault(); buttons[next]?.focus(); buttons[next]?.click();
    }}>
      {items.map(item => <button key={item.id} type="button" role="tab" id={identity + '-tab-' + item.id}
        aria-selected={active === item.id} aria-controls={identity + '-panel-' + (shared?.ids.includes(item.id) ? 'shared' : item.id)}
        tabIndex={active === item.id ? 0 : -1} onClick={() => choose(item.id)}>{item.label}</button>)}
    </div>
    {items.filter(item => !shared?.ids.includes(item.id)).map(item => <div key={item.id} id={identity + '-panel-' + item.id} role="tabpanel"
      aria-labelledby={identity + '-tab-' + item.id} tabIndex={0} hidden={active !== item.id} className="ws-view-panel">
      {(active === item.id || visited.includes(item.id)) && item.content}
    </div>)}
    {shared && <div id={identity + '-panel-shared'} role="tabpanel" className="ws-view-panel"
      aria-labelledby={identity + '-tab-' + (shared.ids.includes(active) ? active : shared.ids[0])}
      tabIndex={0} hidden={!shared.ids.includes(active)}>
      {(shared.ids.includes(active) || visited.some(id => shared.ids.includes(id))) && shared.content}
    </div>}
  </div>;
}

export function WorkspaceHeader({eyebrow, title, description, children}: {
  eyebrow: string; title: string; description?: string; children?: ReactNode;
}) {
  return <header className="ws-context-header"><div><p className="ws-eyebrow">{eyebrow}</p>
    <h2>{title}</h2>{description && <p className="ws-context-description">{description}</p>}</div>
    {children && <div className="ws-context-actions">{children}</div>}</header>;
}

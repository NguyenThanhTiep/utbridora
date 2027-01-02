import { createElement, useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useScreeningDirty } from '../../src/modules/screening/useScreeningDirty';

type FormProps = { id: string; version: number; notify: (id: string, dirty: boolean) => void;
  discarded: (value: string) => void };
function Form({ id, version, notify, discarded }: FormProps) {
  const baseline = 'Initial ' + id;
  const [value, setValue] = useState(baseline);
  const { setDirty } = useScreeningDirty(id, notify, () => {
    setValue(baseline);
    discarded(id + ':' + version);
  });
  return createElement('div', null,
    createElement('button', { onClick: () => setDirty(true) }, 'Edit ' + id),
    createElement('input', { 'aria-label': 'Draft ' + id, value, onChange: event => {
      setValue(event.currentTarget.value);
      setDirty(true);
    } }));
}

function Fixture() {
  const [statuses, update] = useState<Record<string, boolean>>({});
  const [resets, record] = useState<string[]>([]);
  const [version, changeVersion] = useState(1);
  const [showA, setShowA] = useState(true);
  const notify = useCallback((id: string, dirty: boolean) => update(old => ({ ...old, [id]: dirty })), []);
  const discarded = useCallback((value: string) => record(old => [...old, value]), []);
  const children = (showA ? ['A', 'B'] : ['B']).map(id =>
    createElement(Form, { key: id, id, version, notify, discarded }));
  return createElement('main', null, ...children,
    createElement('button', { onClick: () => setShowA(false) }, 'Remove A'),
    createElement('button', { onClick: () => changeVersion(2) }, 'New version'),
    createElement('button', { onClick: () => window.dispatchEvent(new Event('screening-discard-drafts')) }, 'Discard'),
    createElement('output', { id: 'a' }, String(statuses.A)),
    createElement('output', { id: 'b' }, String(statuses.B)),
    createElement('output', { id: 'resets' }, [...resets].sort().join(',')));
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing screening fixture root');
createRoot(root).render(createElement(Fixture));

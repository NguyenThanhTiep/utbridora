import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useCooperationTitles } from '../../src/modules/cooperation/workflow/useCooperationTitles';
import type { Cooperation } from '../../src/modules/cooperation/workflow/types';

function Harness() {
  const [enabled, setEnabled] = useState(true);
  const [version, setVersion] = useState(1);
  const items = ['A', 'B'].map(id => ({
    cooperationId: id, demandId: 'demand-' + id, version,
  })) as Cooperation[];
  const { names, loading } = useCooperationTitles('school-fixture', enabled, items);
  return createElement('main', null,
    createElement('button', { onClick: () => setEnabled(value => !value) }, 'Toggle'),
    createElement('button', { onClick: () => setVersion(value => value + 1) }, 'Next version'),
    createElement('output', { id: 'status' }, loading ? 'Loading' : 'Ready'),
    createElement('output', { id: 'title-A' }, names.A ?? 'Unresolved'),
    createElement('output', { id: 'title-B' }, names.B ?? 'Unresolved'),
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing cooperation title test root');
createRoot(root).render(createElement(Harness));

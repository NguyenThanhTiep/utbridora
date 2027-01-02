import { createElement, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useEnterpriseTermNames } from '../../src/modules/cooperation/workflow/useSchoolTermNames';

function Fixture() {
  const [second, switchScope] = useState(false);
  const [reordered, reorder] = useState(false);
  const [settled, setSettled] = useState(false);
  const initialSchools = reordered ? ['school-a', '', 'school-b', 'school-b'] : ['school-b', 'school-a', 'school-a', ''];
  const names = useEnterpriseTermNames(second ? 'org-two' : 'org-one', second ? ['school-c'] : initialSchools, true);
  useEffect(() => {
    if (!reordered) return;
    let next = 0;
    const frame = requestAnimationFrame(() => { next = requestAnimationFrame(() => setSettled(true)); });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(next); };
  }, [reordered]);
  return createElement('main', null,
    createElement('button', { onClick: () => switchScope(true) }, 'Switch scope'),
    createElement('button', { onClick: () => reorder(true) }, 'Reorder same schools'),
    createElement('output', { id: 'schools-settled' }, settled ? 'reordered' : 'initial'),
    createElement('output', { id: 'terms' }, JSON.stringify(names)));
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing fixture root');
createRoot(root).render(createElement(Fixture));

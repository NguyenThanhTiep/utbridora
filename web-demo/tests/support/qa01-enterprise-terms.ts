import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useEnterpriseTermNames } from '../../src/modules/cooperation/workflow/useSchoolTermNames';

function Fixture() {
  const [second, switchScope] = useState(false);
  const names = useEnterpriseTermNames(second ? 'org-two' : 'org-one',
    second ? ['school-c'] : ['school-b', 'school-a', 'school-a', ''], true);
  return createElement('main', null,
    createElement('button', { onClick: () => switchScope(true) }, 'Switch scope'),
    createElement('output', { id: 'terms' }, JSON.stringify(names)));
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing fixture root');
createRoot(root).render(createElement(Fixture));

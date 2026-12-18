import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { OperationToasts } from './ui/OperationToasts';
import './style.css';
import './management.css';
import './ui/interactions.css';
import './ui/selects.css';
import './ui/mobile.css';
import './ui/motion.css';
import './ui/student-sidebar.css';
import './ui/portal-foundations.css';
import './ui/workspace-topbar.css';
import './modules/cooperation/portal/presentation.css';
import './ui/internship-shell.css';
import './modules/cooperation/portal/redesign-content.css';
import './modules/internship/redesign-t3-content.css';
import './ui/sidebar-motion.css';
import './account/AccountOverview.css';

try {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('utbridora:form-draft:')) sessionStorage.removeItem(key);
  }
} catch {
  // Browser storage can be unavailable.
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /><OperationToasts /></React.StrictMode>);

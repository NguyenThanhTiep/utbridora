import type { ReactNode } from 'react';
import { Icon } from '../components';
import './guide-toggle.css';

/** Summary row for a `details.guide-toggle`: icon tile, title with an optional one-line hint, and a turning chevron. */
export function GuideSummary({ icon, title, hint }: { icon: string; title: ReactNode; hint?: ReactNode }) {
  return <>
    <span className="guide-summary-icon" aria-hidden="true"><Icon name={icon} size={18} /></span>
    <span className="guide-summary-text"><strong>{title}</strong>{hint && <small>{hint}</small>}</span>
    <span className="guide-summary-chevron" aria-hidden="true"><Icon name="chevron-down" size={16} /></span>
  </>;
}

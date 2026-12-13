import { Icon } from '../../../components';

export function ContextBarToggle({ collapsed, controls, onToggle }: {
  collapsed: boolean; controls: string; onToggle: () => void;
}) {
  const label = collapsed ? 'Mở rộng thanh phạm vi' : 'Thu gọn thanh phạm vi';
  return <button type="button" className="context-collapse-orb" aria-expanded={!collapsed}
    aria-controls={controls} aria-label={label} title={label} onClick={onToggle}>
    <Icon name="chevron-down" size={17} className={collapsed ? '' : 'is-rotated'} />
  </button>;
}

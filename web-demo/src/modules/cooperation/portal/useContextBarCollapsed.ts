import { useEffect, useState } from 'react';

const COLLAPSE_AT = 96;
const EXPAND_AT = 12;
const LOCK_MS = 220;

function readScrollOffset(): number {
  const winY = typeof window !== 'undefined' ? window.scrollY || document.documentElement.scrollTop || 0 : 0;
  const main = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('.workspace-main') : null;
  const mainY = main ? main.scrollTop : 0;
  return Math.max(winY, mainY);
}

export function useContextBarCollapsed() {
  const [collapsed, setCollapsed] = useState<boolean>(() => readScrollOffset() > COLLAPSE_AT);

  useEffect(() => {
    let frame = 0;
    let lockedUntil = 0;
    const update = () => {
      frame = 0;
      const now = performance.now();
      const y = readScrollOffset();
      setCollapsed(prev => {
        if (now < lockedUntil && !(prev && y <= 2)) return prev;
        if (!prev && y > COLLAPSE_AT) {
          lockedUntil = now + LOCK_MS;
          return true;
        }
        if (prev && y <= EXPAND_AT) {
          lockedUntil = now + LOCK_MS;
          return false;
        }
        return prev;
      });
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const main = document.querySelector<HTMLElement>('.workspace-main');
    window.addEventListener('scroll', onScroll, { passive: true });
    main?.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      main?.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return [collapsed, () => setCollapsed(previous => !previous)] as const;
}

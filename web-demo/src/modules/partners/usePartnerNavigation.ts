import { useEffect, useRef, useState } from 'react';

const landingHref = '/mang-luoi-doi-tac';
const sectionHrefs = ['#tong-quan', '#loi-ich', '#quy-trinh'];
const hrefFromLocation = () => sectionHrefs.includes(window.location.hash) ? window.location.hash : landingHref;

type SelectionLock = {
  href: string;
  destination: number;
  arrivedAt: number | null;
  startedAt: number;
};

function computeDestination(href: string): number {
  if (!sectionHrefs.includes(href)) return 0;
  const target = document.getElementById(href.slice(1));
  if (!target) return window.scrollY;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  return Math.max(0, Math.min(window.scrollY + target.getBoundingClientRect().top - margin, maxScroll));
}

export function usePartnerNavigation() {
  const [activeHref, setActiveHref] = useState(hrefFromLocation);
  const lockRef = useRef<SelectionLock | null>(null);

  useEffect(() => {
    const initial = hrefFromLocation();
    if (sectionHrefs.includes(initial)) {
      const destination = computeDestination(initial);
      lockRef.current = {
        href: initial,
        destination,
        arrivedAt: Math.abs(window.scrollY - destination) < 2 ? performance.now() : null,
        startedAt: performance.now(),
      };
    }

    let frame = 0;
    const syncLocation = () => {
      const href = hrefFromLocation();
      const destination = computeDestination(href);
      lockRef.current = {
        href,
        destination,
        arrivedAt: Math.abs(window.scrollY - destination) < 2 ? performance.now() : null,
        startedAt: performance.now(),
      };
      setActiveHref(href);
    };

    const syncScroll = () => {
      frame = 0;
      const now = performance.now();
      const lock = lockRef.current;
      if (lock) {
        if (lock.arrivedAt === null) {
          if (Math.abs(window.scrollY - lock.destination) < 2 || now - lock.startedAt > 1500) {
            lock.arrivedAt = now;
            lock.destination = window.scrollY;
          }
          return;
        }
        // Keep the clicked item selected even when a short desktop viewport reaches maxScroll or top.
        if (Math.abs(window.scrollY - lock.destination) <= 16) return;
        lockRef.current = null;
      }

      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (window.scrollY <= 1) {
        setActiveHref(current => current === landingHref && !window.location.hash ? landingHref : '#tong-quan');
        return;
      }
      if (window.scrollY >= maxScroll - 2) { setActiveHref('#quy-trinh'); return; }
      const marker = Math.min(window.innerHeight * .28, 200);
      let current = '#tong-quan';
      sectionHrefs.forEach(href => {
        const section = document.getElementById(href.slice(1));
        if (section && section.getBoundingClientRect().top <= marker) current = href;
      });
      setActiveHref(current);
    };

    const scheduleScroll = () => { if (!frame) frame = requestAnimationFrame(syncScroll); };
    const releaseSelection = () => {
      const lock = lockRef.current;
      if (lock && performance.now() - lock.startedAt > 50) lockRef.current = null;
    };
    const handleWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) > 0 || Math.abs(event.deltaX) > 0) releaseSelection();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) releaseSelection();
    };
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('scroll', scheduleScroll, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('touchmove', releaseSelection, { passive: true });
    window.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('scroll', scheduleScroll);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchmove', releaseSelection);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const selectHref = (href: string) => {
    const destination = computeDestination(href);
    lockRef.current = {
      href,
      destination,
      arrivedAt: Math.abs(window.scrollY - destination) < 2 ? performance.now() : null,
      startedAt: performance.now(),
    };
    setActiveHref(href);
  };
  return { activeHref, selectHref };
}

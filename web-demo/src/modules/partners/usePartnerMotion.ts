import { useEffect, useRef } from 'react';

/** Reveal each content block once, without scroll handlers or hiding fallback content. */
export function usePartnerMotion() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window.IntersectionObserver !== 'function') return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const items = Array.from(root.querySelectorAll<HTMLElement>('.public-reveal-item'));
    let observer: IntersectionObserver | undefined;

    const update = () => {
      observer?.disconnect();
      items.forEach(item => item.classList.remove('is-revealed'));
      if (preference.matches) return;
      observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-revealed');
          observer?.unobserve(entry.target);
        });
      }, { threshold: 0.12 });
      items.forEach(item => observer!.observe(item));
    };

    update();
    preference.addEventListener('change', update);
    return () => {
      observer?.disconnect();
      preference.removeEventListener('change', update);
      items.forEach(item => item.classList.remove('is-revealed'));
    };
  }, []);

  return rootRef;
}

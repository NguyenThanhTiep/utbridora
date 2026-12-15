import { useLayoutEffect, useRef, useState } from 'react';

const COLLAPSE_AT = 96;
const EXPAND_AT = 12;

export function useContextBarCollapsed() {
  const [collapsed, setCollapsed] = useState(false);
  const scopeRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const scope = scopeRef.current;
      if (!scope) return;
      const root = document.scrollingElement ?? document.documentElement;
      const main = scope.closest('.workspace-main');
      const scroller = main && main.scrollTop > root.scrollTop ? main : root;
      const y = scroller.scrollTop;
      const style = getComputedStyle(scope);
      const scopeHeight = scope.getBoundingClientRect().height
        + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
      // On short pages, removing the scope can force the scroll position back to the expand threshold.
      const remainingScroll = scroller.scrollHeight - scroller.clientHeight - scopeHeight;
      setCollapsed(previous => previous ? y > EXPAND_AT
        : y > COLLAPSE_AT && remainingScroll > EXPAND_AT + 2);
    };
    const onScroll = (event: Event) => {
      if (event.target !== window && event.target !== document
        && !(event.target instanceof HTMLElement && event.target.classList.contains('workspace-main'))) return;
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    const onResize = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    window.addEventListener('resize', onResize);
    update();
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return { collapsed, scopeRef };
}

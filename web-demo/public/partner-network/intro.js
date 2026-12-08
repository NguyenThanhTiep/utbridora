(() => {
  const splash = document.getElementById('ut-imperial-splash');
  if (!splash) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
    splash.remove();
    return;
  }

  const root = document.documentElement;
  splash.hidden = false;
  root.classList.add('ut-intro-running');

  function finish() {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('keydown', onKey);
    splash.classList.add('ut-exit');
    setTimeout(() => {
      splash.remove();
      root.classList.remove('ut-intro-running');
      document.dispatchEvent(new Event('ut-intro-done'));
    }, 450);
  }

  function onVisibility() {
    if (document.hidden) finish();
  }

  function onKey(event) {
    if (event.key === 'Escape') finish();
  }

  const timer = setTimeout(finish, 2050);
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('keydown', onKey);
})();

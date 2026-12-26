// Read appearance before the first paint. The main application owns changes.
(() => {
  let night = false, strong = matchMedia('(prefers-contrast: more)').matches;
  try {
    const theme = localStorage.getItem('hg_theme');
    night = theme === null ? localStorage.getItem('hg.night') === 'true' : theme === 'dark';
    const saved = localStorage.getItem('hg.contrast');
    if (saved !== null) strong = saved === 'true';
  } catch {}
  const root = document.documentElement;
  root.dataset.theme = night ? 'night' : 'day';
  root.dataset.contrast = strong ? 'more' : 'standard';
  const color = document.querySelector('meta[name="theme-color"]');
  if (color) color.content = night ? '#111827' : '#ffffff';
})();

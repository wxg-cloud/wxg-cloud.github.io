(() => {
  try {
    const saved = localStorage.getItem('toolbox-theme');
    if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
  } catch { /* Storage can be unavailable in private or restricted contexts. */ }
})();

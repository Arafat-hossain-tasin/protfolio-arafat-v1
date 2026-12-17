(() => {
  const loader = document.getElementById('site-preloader');
  if (!loader) return;
  const progress = document.getElementById('preloader-progress');
  const status = document.getElementById('preloader-status');
  const ready = new Set();
  const start = performance.now();
  let finished = false;
  const milestones = ['profile', 'content', 'card', 'assets'];

  const markReady = name => {
    if (finished) return;
    ready.add(name);
    progress.style.width = `${Math.min(100, Math.round(ready.size / milestones.length * 100))}%`;
    status.textContent = ready.size === milestones.length ? 'Ready to explore' : 'Getting the portfolio ready…';
    if (ready.size === milestones.length) finish();
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    const wait = Math.max(0, 3100 - (performance.now() - start));
    window.setTimeout(() => {
      document.body.classList.remove('preloader-active');
      document.body.classList.add('home-entering');
      window.dispatchEvent(new Event('portfolio:preloader-done'));
      loader.classList.add('is-leaving');
      window.setTimeout(() => loader.remove(), 950);
      window.setTimeout(() => document.body.classList.remove('home-entering'), 1100);
    }, wait);
  };

  window.addEventListener('portfolio:profile-ready', () => markReady('profile'), { once: true });
  window.addEventListener('portfolio:content-ready', () => markReady('content'), { once: true });
  window.addEventListener('portfolio:card-ready', () => markReady('card'), { once: true });
  window.addEventListener('load', () => markReady('assets'), { once: true });
  window.setTimeout(finish, 4100);
})();

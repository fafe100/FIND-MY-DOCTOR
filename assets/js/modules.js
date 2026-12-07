// Find My Doctor · site modules (from the Version 3 redesign)
// Drives the referral-journey cards, the demo teaser's pop-up window, the Coal Harbour map and
// its Vancouver clock. Each part acts only while its class is on <html> (m-journey, m-teaser,
// m-map), which index.html sets. The hero network is in hero-net.js; styles in modules.css.
(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const on = (name) => root.classList.contains('m-' + name);

  // ── Vancouver local time, beside the map ──
  const clocks = document.querySelectorAll('[data-vf-clock]');
  let fmt = null;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Vancouver', hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short'
    });
  } catch (e) { /* older browsers keep the placeholder */ }
  const tick = () => { if (fmt) clocks.forEach((c) => { c.textContent = fmt.format(new Date()); }); };
  tick();
  setInterval(tick, 15000);

  // ── Referral journey: five flash cards, flipped together by the switch or one at a time ──
  const rj = document.getElementById('rj');
  let rjSync = () => {};
  if (rj) {
    const radios = Array.from(rj.querySelectorAll('[role="radio"]'));
    const cards = Array.from(rj.querySelectorAll('.rj-card'));
    let touched = false, timer = 0, inView = false;
    function setMode(mode, focus) {
      rj.dataset.mode = mode;
      cards.forEach((c) => c.classList.toggle('is-flipped', mode === 'fmd'));
      radios.forEach((r) => {
        const sel = r.dataset.mode === mode;
        r.setAttribute('aria-checked', sel ? 'true' : 'false');
        r.tabIndex = sel ? 0 : -1;
        if (sel && focus) r.focus();
      });
    }
    function stopAuto() { clearInterval(timer); timer = 0; }
    function startAuto() {
      // until someone uses the switch or a card, flip the set every few seconds while on screen
      if (reduce || touched || timer || !inView || !on('journey')) return;
      timer = setInterval(() => setMode(rj.dataset.mode === 'today' ? 'fmd' : 'today'), 5600);
    }
    rjSync = () => { if (on('journey')) startAuto(); else stopAuto(); };
    radios.forEach((r) => r.addEventListener('click', () => { touched = true; stopAuto(); setMode(r.dataset.mode); }));
    rj.querySelector('[role="radiogroup"]').addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault(); touched = true; stopAuto();
      setMode(rj.dataset.mode === 'today' ? 'fmd' : 'today', true);
    });
    cards.forEach((c) => c.addEventListener('click', () => {
      touched = true; stopAuto();
      // a single card flips on its own, without the wave delay
      c.style.setProperty('--i', 0);
      c.classList.toggle('is-flipped');
      setTimeout(() => c.style.removeProperty('--i'), 900);
      const all = cards.every((x) => x.classList.contains('is-flipped'));
      const none = cards.every((x) => !x.classList.contains('is-flipped'));
      if (all || none) {
        rj.dataset.mode = all ? 'fmd' : 'today';
        radios.forEach((r) => { const sel = r.dataset.mode === rj.dataset.mode; r.setAttribute('aria-checked', sel ? 'true' : 'false'); r.tabIndex = sel ? 0 : -1; });
      }
    }));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => {
        inView = es.some((e) => e.isIntersecting);
        if (inView) startAuto(); else stopAuto();
      }, { threshold: 0.35 }).observe(rj);
    }
  }

  // ── Demo teaser: the site's own OSCAR demo moves into a pop-up window, and back out ──
  const dlg = document.getElementById('demoDialog');
  const demo = document.getElementById('demo');
  const hdr = demo && demo.querySelector(':scope > .demo-hdr');
  const browser = demo && demo.querySelector(':scope > .browser-wrap');
  const body = dlg && dlg.querySelector('.dm-body');
  const anchor = document.createComment('demo goes here when the teaser is off');
  if (hdr) demo.insertBefore(anchor, hdr);

  function placeDemo() {
    if (!dlg || !hdr || !browser) return;
    if (on('teaser')) {
      if (hdr.parentNode !== body) body.append(hdr, browser);
    } else {
      if (dlg.open) dlg.close();
      if (hdr.parentNode !== demo) { anchor.after(hdr); hdr.after(browser); }
    }
  }
  function openDemo(e) {
    if (!dlg || !on('teaser') || typeof dlg.showModal !== 'function') return; // teaser off: the link just scrolls to the demo
    if (e) e.preventDefault();
    if (dlg.open) return;
    dlg.classList.add('is-opening');
    dlg.showModal();
    root.classList.add('dm-lock');
    requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.remove('is-opening')));
  }
  if (dlg) {
    document.querySelectorAll('[data-open-demo]').forEach((el) => el.addEventListener('click', openDemo));
    dlg.querySelector('[data-close-demo]').addEventListener('click', () => dlg.close());
    // a click on the dimmed backdrop lands on the dialog element itself
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => root.classList.remove('dm-lock'));
  }

  // ── Coal Harbour map: the Google embed loads only once the map is on and Contact comes near ──
  const map = document.querySelector('.vf-map-embed');
  let near = false;
  function loadMap() {
    if (map && near && on('map') && !map.getAttribute('src')) map.src = map.dataset.src;
  }
  if (map) {
    map.addEventListener('load', () => { if (map.getAttribute('src')) map.classList.add('is-loaded'); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        near = entries.some((e) => e.isIntersecting);
        loadMap();
      }, { rootMargin: '800px 0px' }).observe(map.closest('#contact') || map);
    } else {
      near = true;
    }
  }

  function sync() { rjSync(); placeDemo(); loadMap(); }
  document.addEventListener('fmd:modules', sync);
  sync();
})();

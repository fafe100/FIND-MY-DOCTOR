// Find My Doctor · site theme: staggered entrances.
// Runs after main.js and only adds presentation; it changes no content or behaviour.
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Entrances: section parts and cards rise and fade in, staggered, once.
  if (reduce || !('IntersectionObserver' in window)) return;
  const groups = [
    ['#overview', '.p1-h1, .p1-sub, .p1-ctas, .p1-stage, .stat-b'],
    ['#how-it-works', '.hiw-hero h2, .hiw-hero-lede, .hiw-image-wrap'],
    ['.hiw-pillars', '.hiw-pillar'],
    ['#demo', '.demo-hdr > *, .browser-wrap'],
    ['.outcomes-wrap', '.outcomes-wrap h3, .oc'],
    ['#faq', '.faq-title, .faq-item'],
    ['#contact', '.cf-title, .cf-lede, .cf, .cf-direct'],
  ];
  const targets = [];
  groups.forEach(([scope, sel]) => {
    const root = document.querySelector(scope);
    if (!root) return;
    root.querySelectorAll(sel).forEach((el, i) => {
      el.setAttribute('data-vf-reveal', '');
      // stagger within a group; pillars arrive one by one as each scrolls in
      el.style.setProperty('--d', el.classList.contains('hiw-pillar') ? 0 : Math.min(i, 8));
      targets.push(el);
    });
  });
  document.documentElement.classList.add('vf-js');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
  targets.forEach((el) => io.observe(el));
})();

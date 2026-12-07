// Find My Doctor · animated network hero (from the Version 3 redesign)
// Runs only while <html> has the m-net class (set in index.html; the presenter page toggles it).
// A dense field of specialists. A patient appears, nearby specialists are scanned, three are
// shortlisted and a line is drawn to the best match. Matches overlap, a new one every ~1.7 s,
// and past matches stay as faint lines so the network fills in. Purely illustrative: no real data.
// Pauses off-screen, in background tabs and on the pause button; still frame for reduced motion.
(() => {
  const canvas = document.getElementById('p1Net');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const hero = document.getElementById('overview');
  const btn = document.getElementById('p1NetToggle');
  const enabled = () => document.documentElement.classList.contains('m-net');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // colours come from the page theme (--vf-osd text, --vf-accent, --vf-black background)
  let INK = [255, 255, 255], CYAN = [0, 163, 215], BG = [0, 0, 0];
  function hexToRgb(v, fallback) {
    const m = String(v || '').trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function readColors() {
    const cs = getComputedStyle(canvas); // the hero can carry its own colours
    INK = hexToRgb(cs.getPropertyValue('--vf-osd'), INK);
    CYAN = hexToRgb(cs.getPropertyValue('--vf-accent'), CYAN);
    BG = hexToRgb(cs.getPropertyValue('--vf-black'), BG);
  }

  const SPECIALTIES = ['Dermatologist', 'Hematologist', 'Cardiologist', 'Neurologist', 'Gastroenterologist',
    'Rheumatologist', 'Endocrinologist', 'Ophthalmologist', 'Urologist', 'Respirologist', 'Nephrologist',
    'Psychiatrist', 'Allergist', 'Oncologist', 'Geriatrician', 'Pediatrician', 'Gynecologist', 'Obstetrician',
    'Orthopedic surgeon', 'Plastic surgeon', 'Neurosurgeon', 'ENT surgeon', 'General surgeon', 'Vascular surgeon',
    'Cardiac surgeon', 'Colorectal surgeon', 'Thoracic surgeon', 'Infectious disease', 'Internist', 'Immunologist',
    'Sleep medicine', 'Sports medicine', 'Pain medicine', 'Physiatrist', 'Radiologist', 'Pathologist',
    'Geneticist', 'Midwife', 'Dietitian', 'Audiologist', 'Psychologist', 'Hepatologist', 'Optometrist'];
  const LABEL_FONT = '500 11px "DM Sans", system-ui, sans-serif';
  // one match, in seconds: appear, scan, shortlist, draw, arrive, hold, fade
  const T = { scan: 0.25, list: 0.85, draw: 1.1, arrive: 1.6, label: 1.7, fade: 2.9, end: 3.3 };
  const EVERY = 1.65;   // a new match starts this often
  const TRAILS = 28;    // past matches kept on screen

  let W = 0, H = 0, wide = true;
  let nodes = [], links = [], trails = [], rounds = [], roundNo = 0, sinceLast = EVERY;
  let playing = !reduce, inView = true, raf = 0, clock = 0, lastTs = 0;

  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => 1 - Math.pow(1 - clamp01(v), 3);
  const span = (t, a, b) => clamp01((t - a) / (b - a));

  function layout() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wide = W > 760;

    seed = 11; nodes = []; links = []; trails = []; rounds = []; sinceLast = EVERY;
    const count = wide ? 200 : 100;
    const gap = wide ? 25 : 22;
    const cx = wide ? W * 0.73 : W * 0.55;
    const cy = H * (wide ? 0.48 : 0.42);
    const rx = wide ? W * 0.29 : W * 0.64;
    const ry = H * (wide ? 0.45 : 0.48);
    for (let tries = 0; nodes.length < count && tries < 12000; tries++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.pow(rnd(), 0.6);
      const x = cx + Math.cos(a) * d * rx;
      const y = cy + Math.sin(a) * d * ry;
      if (x < 8 || x > W - 8 || y < 8 || y > H - 8) continue;
      if (nodes.some((o) => (o.bx - x) ** 2 + (o.by - y) ** 2 < gap * gap)) continue;
      nodes.push({ bx: x, by: y, x, y, r: 1.1 + rnd() * 1.6, ph: rnd() * 6.283, hue: rnd() });
    }
    // every node is a specialist; a spread-out set carries a visible name (wide screens only)
    const order = SPECIALTIES.slice().sort(() => rnd() - 0.5);
    nodes.forEach((n, i) => { n.spec = order[i % order.length]; n.lab = false; });
    if (wide) {
      ctx.font = LABEL_FONT;
      const boxes = [];
      const used = new Set();
      const pool = nodes.slice().sort(() => rnd() - 0.5);
      for (const n of pool) {
        if (boxes.length >= 42) break;
        if (n.bx < W * 0.58 || n.by < H * 0.07 || n.by > H * 0.93) continue;
        if (n.by > H * 0.78 && n.bx < W * 0.8) continue; // keep clear of the three points along the bottom
        if (used.has(n.spec) && used.size < SPECIALTIES.length) continue;
        const w = ctx.measureText(n.spec).width;
        const left = n.bx + 8 + w > W - 14;
        const box = { x: left ? n.bx - 8 - w : n.bx + 8, y: n.by - 8, w, h: 16 };
        const pad = 12;
        const hit = boxes.some((b) => box.x < b.x + b.w + pad && box.x + box.w + pad > b.x && box.y < b.y + b.h + 6 && box.y + box.h + 6 > b.y);
        if (hit) continue;
        boxes.push(box); used.add(n.spec);
        n.lab = true; n.left = left; n.lw = w;
      }
    }
    // faint mesh between near neighbours
    const reach = (wide ? 58 : 50) ** 2;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].bx - nodes[j].bx, dy = nodes[i].by - nodes[j].by;
        if (dx * dx + dy * dy < reach) links.push([i, j]);
      }
    }
  }

  function newRound() {
    // on wide screens every match stays to the right of the headline,
    // and a new patient appears away from any match still in progress
    const clear = (n) => !wide || n.bx > W * 0.57;
    const busy = rounds.map((r) => r.p);
    const free = (n) => busy.every((b) => Math.hypot(b.bx - n.bx, b.by - n.by) > (wide ? 220 : 140));
    let pool = nodes.filter((n) => clear(n) && free(n) && n.by > H * 0.1 && n.by < H * 0.9);
    if (pool.length < 4) pool = nodes.filter(clear);
    const p = pool[Math.floor(rnd() * pool.length)];
    const near = nodes
      .filter((n) => n !== p && clear(n))
      .map((n) => ({ n, d: Math.hypot(n.bx - p.bx, n.by - p.by) }))
      .filter((o) => o.d > 40)
      .sort((a, b) => a.d - b.d)
      .slice(0, wide ? 12 : 8)
      .map((o) => o.n);
    const ranked = near.slice().sort(() => rnd() - 0.5);
    const named = ranked.findIndex((n) => n.lab);
    if (named > 0) ranked.unshift(ranked.splice(named, 1)[0]);
    roundNo++;
    return { t: 0, p, near, top: ranked.slice(0, 3), label: ranked[0].spec, bend: (rnd() - 0.5) * 0.9 };
  }

  function curve(a, b, bend) {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const dx = b.x - a.x, dy = b.y - a.y;
    return { cx: mx - dy * bend, cy: my + dx * bend };
  }
  function pointOn(a, b, c, t) {
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.cx + t * t * b.x, y: u * u * a.y + 2 * u * t * c.cy + t * t * b.y };
  }
  function drawCurve(a, b, c, t) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    const steps = 24;
    for (let i = 1; i <= Math.ceil(steps * t); i++) {
      const q = pointOn(a, b, c, Math.min(t, i / steps));
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  }
  function ring(x, y, r, color, w) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  }

  function drawRound(R) {
    const t = R.t, p = R.p, best = R.top[0];
    const fade = 1 - span(t, T.fade, T.end);

    // patient
    const pin = ease(span(t, 0, 0.25));
    ctx.fillStyle = rgba(INK, pin * fade);
    ctx.beginPath(); ctx.arc(p.x, p.y, 4 * pin, 0, 6.283); ctx.fill();
    const pulse = (t * 1.4) % 1;
    ring(p.x, p.y, 6 + pulse * 22, rgba(INK, 0.5 * (1 - pulse) * pin * fade), 1.1);

    // scan
    R.near.forEach((n, i) => {
      const s = span(t, T.scan + i * 0.035, T.scan + 0.2 + i * 0.035);
      const keep = R.top.includes(n) ? 1 : 1 - span(t, T.list, T.list + 0.3);
      const a = s * keep * fade;
      if (a <= 0) return;
      ctx.strokeStyle = rgba(INK, 0.2 * a); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (n.x - p.x) * s, p.y + (n.y - p.y) * s); ctx.stroke();
      ring(n.x, n.y, 4.5, rgba(CYAN, 0.5 * a), 1);
    });

    // shortlist of three
    const sl = ease(span(t, T.list, T.list + 0.25));
    if (sl > 0) {
      R.top.forEach((n, i) => {
        const a = sl * fade * (i === 0 ? 1 : 1 - 0.7 * span(t, T.arrive, T.arrive + 0.4));
        ring(n.x, n.y, 8, rgba(CYAN, 0.9 * a), 1.3);
      });
    }

    // line to the best match
    const c = curve(p, best, R.bend);
    const draw = ease(span(t, T.draw, T.arrive));
    if (draw > 0) {
      const g = ctx.createLinearGradient(p.x, p.y, best.x, best.y);
      g.addColorStop(0, rgba(INK, 0.9 * fade));
      g.addColorStop(1, rgba(CYAN, fade));
      ctx.strokeStyle = g; ctx.lineWidth = 2;
      drawCurve(p, best, c, draw);
      if (draw < 1) {
        const h = pointOn(p, best, c, draw);
        const glow = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, 14);
        glow.addColorStop(0, rgba(INK, 0.95)); glow.addColorStop(1, rgba(CYAN, 0));
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(h.x, h.y, 14, 0, 6.283); ctx.fill();
      }
    }

    // arrival: burst, and a one-word label on wide screens
    const arrive = span(t, T.arrive, T.arrive + 0.6);
    if (arrive > 0) {
      ring(best.x, best.y, 8 + ease(arrive) * 30, rgba(CYAN, (1 - arrive) * 0.9), 1.4);
      ctx.fillStyle = rgba(CYAN, fade);
      ctx.beginPath(); ctx.arc(best.x, best.y, 4.5, 0, 6.283); ctx.fill();
      const la = wide ? ease(span(t, T.label, T.label + 0.3)) * fade : 0;
      if (la > 0) {
        const title = R.label.toUpperCase();
        ctx.font = '700 10.5px "DM Sans", system-ui, sans-serif';
        const tw = ctx.measureText(title).width + 22;
        const bh = 26;
        let bx = best.x + 14, by = best.y - bh - 10;
        if (bx + tw > W - 12) bx = best.x - tw - 14;
        if (by < 12) by = best.y + 12;
        ctx.globalAlpha = la;
        ctx.fillStyle = rgba(BG, 0.88); ctx.fillRect(bx, by, tw, bh);
        ctx.fillStyle = rgba(CYAN, 1); ctx.fillRect(bx, by, 2.5, bh);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = rgba(INK, 1); ctx.fillText(title, bx + 12, by + bh / 2 + 0.5);
        ctx.globalAlpha = 1;
      }
    }
  }

  function frame(dt) {
    clock += dt;
    ctx.clearRect(0, 0, W, H);

    for (const n of nodes) {
      n.x = n.bx + Math.sin(clock * 0.32 + n.ph) * 2.8;
      n.y = n.by + Math.cos(clock * 0.27 + n.ph * 1.3) * 2.8;
    }

    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(INK, 0.065);
    ctx.beginPath();
    for (const [i, j] of links) { ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); }
    ctx.stroke();

    // past matches fade over about 30 s
    trails = trails.filter((tr) => (tr.age += dt) < 30);
    for (const tr of trails) {
      const a = 0.3 * (1 - tr.age / 30);
      ctx.strokeStyle = rgba(CYAN, a); ctx.lineWidth = 1;
      drawCurve(tr.a, tr.b, curve(tr.a, tr.b, tr.bend), 1);
      ctx.fillStyle = rgba(CYAN, Math.min(1, a * 2));
      ctx.beginPath(); ctx.arc(tr.b.x, tr.b.y, 2.4, 0, 6.283); ctx.fill();
    }

    for (const n of nodes) {
      const tw = 0.28 + 0.18 * Math.sin(clock * 1.3 + n.ph * 3);
      ctx.fillStyle = n.hue > 0.8 ? rgba(CYAN, tw + 0.25) : rgba(INK, tw);
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.283); ctx.fill();
    }

    // specialist names: faint at rest, bright while shortlisted
    if (wide) {
      const lit = new Map();
      rounds.forEach((R) => {
        const fade = 1 - span(R.t, T.fade, T.end);
        R.top.forEach((n, i) => {
          const on = ease(span(R.t, T.list, T.list + 0.25)) * fade;
          const boxed = i === 0 && R.t >= T.label; // the arrival tag shows this one
          lit.set(n, { a: on, best: i === 0, boxed });
        });
      });
      ctx.font = LABEL_FONT;
      ctx.textBaseline = 'middle';
      for (const n of nodes) {
        if (!n.lab) continue;
        const l = lit.get(n);
        if (l && l.boxed) continue;
        const on = l ? l.a : 0;
        ctx.fillStyle = on > 0 ? rgba(on > 0.5 && l.best ? CYAN : INK, 0.42 + 0.58 * on) : rgba(INK, 0.42);
        ctx.textAlign = n.left ? 'right' : 'left';
        ctx.fillText(n.spec, n.left ? n.x - 8 : n.x + 8, n.y + 0.5);
      }
    }

    // start a new match on schedule (at most three running at once)
    sinceLast += dt;
    if (sinceLast >= EVERY && rounds.length < 3) { rounds.push(newRound()); sinceLast = 0; }
    rounds.forEach((R) => { R.t += dt; drawRound(R); });
    rounds = rounds.filter((R) => {
      if (R.t < T.end) return true;
      trails.push({ a: R.p, b: R.top[0], bend: R.bend, age: 0 });
      if (trails.length > TRAILS) trails.shift();
      return false;
    });
  }

  function loop(ts) {
    raf = 0;
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    frame(dt);
    schedule();
  }
  function schedule() {
    if (enabled() && playing && inView && !document.hidden && !raf) raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; lastTs = 0;
  }

  // a finished-looking still: a web of past matches and one labelled match
  function still() {
    for (let i = 0; i < 14; i++) {
      const R = newRound();
      trails.push({ a: R.p, b: R.top[0], bend: R.bend, age: 3 + i * 1.5 });
    }
    const R = newRound(); R.t = T.label + 0.4; rounds = [R];
    sinceLast = -1e9; // no new rounds in the still
    frame(0);
  }

  // pause control (WCAG 2.2.2)
  const label = btn && btn.querySelector('span');
  const PAUSE_ICON = '<path d="M5 3.5v9M11 3.5v9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  const PLAY_ICON = '<path d="M5 3.2v9.6L12.5 8z" fill="currentColor"/>';
  function renderBtn() {
    if (!btn) return;
    label.textContent = playing ? 'Pause' : 'Play';
    btn.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
    btn.querySelector('svg').innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
  }
  if (btn) {
    btn.hidden = reduce;
    btn.addEventListener('click', () => {
      playing = !playing;
      try { localStorage.setItem('fmdHeroPaused', playing ? '0' : '1'); } catch (e) { /* storage blocked */ }
      renderBtn();
      if (playing) { sinceLast = EVERY; schedule(); } else stop();
    });
    try { if (!reduce && localStorage.getItem('fmdHeroPaused') === '1') playing = false; } catch (e) { /* storage blocked */ }
    renderBtn();
  }

  // the canvas has no size while the module is off, so lay it out each time it is switched on
  let ready = false;
  function start() {
    readColors();
    layout(); ready = true;
    if (reduce || !playing) still(); else { sinceLast = EVERY; schedule(); }
  }
  document.addEventListener('fmd:modules', () => {
    if (enabled()) start(); else { stop(); ready = false; }
  });
  if (enabled()) start();

  if ('IntersectionObserver' in window && hero) {
    new IntersectionObserver((es) => {
      inView = es.some((e) => e.isIntersecting);
      if (inView) schedule(); else stop();
    }).observe(hero);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else schedule(); });

  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (!enabled() || !ready) return;
      const r = canvas.getBoundingClientRect();
      if (Math.abs(r.width - W) < 2 && Math.abs(r.height - H) < 80) return; // ignore mobile URL-bar jitter
      stop(); layout();
      if (reduce || !playing) still(); else schedule();
    }, 150);
  });

  schedule();
})();

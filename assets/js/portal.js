// Find My Doctor · demo portal
// The demo's three Find My Doctor views (clinic admin, family doctor, specialist) and the patient's
// phone. A referral sent from the OSCAR screen (main.js fires "fmd:referral-sent") is added to one
// shared list here, and every view and the phone are drawn from that list. Nothing leaves the page.
(() => {
  const stage = document.getElementById('px');
  if (!stage) return;

  const CLINIC = 'Seawall Family Practice';
  const ADMIN = { name: 'Morgan Reid', first: 'Morgan', initials: 'MR' };
  const TZ = 'America/Vancouver';
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const BARS = {
    oscar: 'OSCAR EMR · Consultation request',
    admin: 'findmydr.ca · Clinic admin',
    doctor: 'findmydr.ca · Referrals',
    specialist: 'findmydr.ca · Specialist inbox'
  };
  const VIEWS = ['admin', 'doctor', 'specialist'];
  const START = 'Start on the OSCAR screen: click Submit Consultation Request and send the referral. ' +
    'It then appears in all three views and on the patient’s phone.';

  const $ = (sel, root) => (root || stage).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || stage).querySelectorAll(sel));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mark = $('.px-ph-av img');
  const LOGO = mark ? mark.getAttribute('src').replace('logo-mark.webp', 'logo.png') : 'assets/images/logo.png';

  // ── time ──
  const dtf = (loc, o) => { try { return new Intl.DateTimeFormat(loc, Object.assign({ timeZone: TZ }, o)); } catch (e) { return null; } };
  const F = {
    clock: dtf('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }),
    date: dtf('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    short: dtf('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
    hour: dtf('en-US', { hour: 'numeric', hour12: false }),
    ymd: dtf('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
  };
  const tf = (f, ts) => (f ? f.format(new Date(ts)) : '');
  function ago(ts) {
    const d = Date.now() - ts;
    if (d < 45000) return 'just now';
    if (d < HOUR) return Math.max(1, Math.round(d / MIN)) + ' min ago';
    if (d < DAY) { const h = Math.round(d / HOUR); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
    const n = Math.round(d / DAY);
    return n + (n === 1 ? ' day ago' : ' days ago');
  }
  const when = (ts) => '<time data-px-ago="' + ts + '">' + ago(ts) + '</time>';
  function greeting() {
    const h = (parseInt(tf(F.hour, Date.now()), 10) || 0) % 24;
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  // ── icons ──
  const svg = (d, s) => '<svg viewBox="0 0 20 20" width="' + (s || 18) + '" height="' + (s || 18) +
    '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const I = {
    doc: svg('<rect x="4.5" y="3" width="11" height="14" rx="2"/><path d="M7.5 7.5h5M7.5 10.5h5M7.5 13.5h3"/>'),
    clinic: svg('<path d="M4 17V8.5L10 4l6 4.5V17z"/><path d="M10 9.5v4M8 11.5h4"/>'),
    check: svg('<circle cx="10" cy="10" r="6.5"/><path d="M7.3 10.2l1.9 1.9 3.6-4"/>'),
    shield: svg('<path d="M10 3l5.5 2v4.6c0 3.3-2.2 5.9-5.5 7.4-3.3-1.5-5.5-4.1-5.5-7.4V5z"/><path d="M7.6 9.9l1.7 1.7 3.2-3.4"/>'),
    clock: svg('<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.3 1.6"/>', 15),
    refresh: svg('<path d="M15.5 10a5.5 5.5 0 1 1-1.7-4"/><path d="M15.6 3.6v3h-3"/>', 15),
    bulb: svg('<path d="M7.5 13.2A4.6 4.6 0 1 1 12.5 13.2V15h-5z"/><path d="M8.3 17.4h3.4"/>'),
    moon: svg('<path d="M15.8 11.9A6.3 6.3 0 0 1 8.1 4.2a6.3 6.3 0 1 0 7.7 7.7z"/>'),
    sun: svg('<circle cx="10" cy="10" r="3.4"/><path d="M10 2.6v1.8M10 15.6v1.8M2.6 10h1.8M15.6 10h1.8M4.8 4.8l1.3 1.3M13.9 13.9l1.3 1.3M4.8 15.2l1.3-1.3M13.9 6.1l1.3-1.3"/>'),
    chev: svg('<path d="M6 8l4 4 4-4"/>', 14),
    send: svg('<path d="M5.5 3h6l3 3v11h-9z"/><path d="M10 9v5M7.5 11.5h5"/>')
  };

  // ── state ──
  let state;
  let seq = 0;
  function seed() {
    const now = Date.now();
    const today = tf(F.ymd, now);
    const ref = (o) => Object.assign({
      id: 'r' + (++seq), service: '', clinical: '', alts: [], viewed: false, open: false, demo: false,
      hl: {}, sms: [], log: [], note: '', via: 'Find My Doctor'
    }, o);
    return {
      tab: 'oscar', dark: false, fetched: now, coach: START,
      gp: 'hamidi', spec: null, phone: null, dTab: 'all', sTab: 'new', sNote: '',
      unseen: { admin: false, doctor: false, specialist: false },
      doctors: [
        { id: 'hamidi', name: 'Dr. Jasleen Hamidi', first: 'Jasleen', short: 'Dr. Hamidi', email: 'j.hamidi@seawallfp.example', role: 'Physician', active: true, created: '2026-09-14', last: today, open: false },
        { id: 'roughani', name: 'Dr. Nazanin Roughani', first: 'Nazanin', short: 'Dr. Roughani', email: 'n.roughani@seawallfp.example', role: 'Physician', active: true, created: '2026-09-14', last: tf(F.ymd, now - DAY), open: false },
        { id: 'chan', name: 'Dr. Teffran Chan', first: 'Teffran', short: 'Dr. Chan', email: 't.chan@seawallfp.example', role: 'Physician', active: true, created: '2026-10-02', last: tf(F.ymd, now - 3 * DAY), open: false },
        { id: 'marchand', name: 'Dr. Elise Marchand', first: 'Elise', short: 'Dr. Marchand', email: 'e.marchand@seawallfp.example', role: 'Locum', active: false, created: '2026-11-05', last: 'Never', open: false }
      ],
      refs: [
        ref({ patient: 'Amara Okafor', age: 34, sex: 'F', priority: 'Routine', gp: 'hamidi', status: 'new', at: now - 3 * HOUR,
          spec: { key: 's-desai', name: 'Dr. R. Desai', sub: 'Cardiology' },
          reason: 'Exertional palpitations with a normal resting ECG. Holter monitoring and assessment requested.' }),
        ref({ patient: 'Marcus Lee', age: 67, sex: 'M', priority: 'Urgent', gp: 'chan', status: 'new', viewed: true, at: now - 26 * HOUR,
          spec: { key: 's-okonkwo', name: 'Dr. P. Okonkwo', sub: 'Dermatologic surgery' },
          reason: 'Recurrent basal cell carcinoma, nasal bridge. Evaluate for Mohs surgery.' }),
        ref({ patient: 'Ben Whitecloud', age: 52, sex: 'M', priority: 'Routine', gp: 'roughani', status: 'new', at: now - 2 * DAY,
          spec: { key: 's-lindqvist', name: 'Dr. A. Lindqvist', sub: 'Dermatology' },
          reason: 'Chronic plaque psoriasis, poor response to topical therapy. Assess for systemic or biologic treatment.' }),
        ref({ patient: 'Grace Tanaka', age: 58, sex: 'F', priority: 'Routine', gp: 'hamidi', status: 'accepted', viewed: true, at: now - 6 * DAY,
          spec: { key: 's-fournier', name: 'Dr. M. Fournier', sub: 'Orthopedics' },
          reason: 'Right knee osteoarthritis, conservative management has failed. Surgical opinion requested.' })
      ]
    };
  }

  const docBy = (id) => state.doctors.find((d) => d.id === id);
  const refBy = (id) => state.refs.find((r) => r.id === id);
  const gpShort = (r) => { const d = docBy(r.gp); return d ? d.short : (r.gpName || 'the clinic'); };
  const specLine = (s) => s.name + (s.sub ? ' · ' + s.sub : '');
  const inProgress = (r) => r.status === 'new' || r.status === 'info';
  const sorted = () => state.refs.slice().sort((a, b) => b.at - a.at);
  function initials(name) {
    const p = String(name).replace(/^Dr\.?\s+/i, '').split(/[\s@.]+/).filter(Boolean);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }
  function status(r) {
    if (r.status === 'accepted') return ['ok', 'Accepted'];
    if (r.status === 'declined') return ['bad', 'Declined'];
    if (r.status === 'info') return ['warn', 'Info requested'];
    return ['new', r.viewed ? 'In review' : 'New'];
  }
  const pill = (r) => { const s = status(r); return '<span class="px-pill px-pill--' + s[0] + '">' + s[1] + '</span>'; };
  const prio = (r) => (r.priority === 'Routine'
    ? '<span class="px-pill px-pill--mut">Routine</span>'
    : '<span class="px-pill px-pill--urg">' + esc(r.priority) + '</span>');
  const who = (r) => esc(r.patient) + (r.age || r.sex ? ' · ' + esc((r.age || '') + (r.sex || '')) : '');

  // ── page pieces ──
  function head(name, sub, ini) {
    return '<img class="px-logo" src="' + LOGO + '" width="246" height="178" alt="Find My Doctor">' +
      '<div class="px-hd-r">' +
        '<div class="px-user"><b>' + esc(name) + '</b><span>' + esc(sub) + '</span></div>' +
        '<span class="px-av" aria-hidden="true">' + esc(ini) + '</span>' +
        '<div class="px-clock">' + I.clock + '<span><b data-px-clock></b><small data-px-date></small></span></div>' +
        '<button type="button" class="px-moon" data-px-act="theme" data-k="theme" aria-pressed="' + state.dark + '" aria-label="Dark mode">' +
          (state.dark ? I.sun : I.moon) + '</button>' +
      '</div>';
  }

  function shell(view) {
    if (view === 'admin') {
      return '<header class="px-hd" data-slot="head"></header><div class="px-page">' +
        '<p class="px-eyebrow">Clinic overview</p><h3 class="px-h1" data-slot="hello"></h3>' +
        '<div class="px-subrow"><p class="px-lede">Here is what is happening across ' + CLINIC + ' today.</p>' +
          '<span class="px-chip">' + I.clock + '<span data-px-fetched>Last fetched just now</span></span>' +
          '<button type="button" class="px-chip px-chip--btn" data-px-act="refresh" data-k="refresh">' + I.refresh + 'Refresh</button></div>' +
        '<div class="px-stats" data-slot="stats"></div>' +
        '<div class="px-grid px-grid--a">' +
          '<section class="px-card"><h4 class="px-h2">Recent referrals</h4><p class="px-note">The latest referrals sent from your clinic.</p><ul class="px-rr" data-slot="recent"></ul></section>' +
          '<section class="px-card"><h4 class="px-h2">Clinic health</h4><p class="px-note">At-a-glance account and referral status.</p><div data-slot="health"></div></section>' +
        '</div>' +
        '<div class="px-grid px-grid--b">' +
          '<section class="px-card"><h4 class="px-h2">Add a doctor</h4><p class="px-note">We will email an invitation for the doctor to create their password.</p>' +
            '<form class="px-form" data-px-form="doctor" novalidate>' +
              '<label>Name<input name="name" type="text" placeholder="Dr. Jane Smith" autocomplete="off"></label>' +
              '<label>Role<input name="role" type="text" placeholder="Physician" autocomplete="off"></label>' +
              '<label>Email<input name="email" type="email" placeholder="doctor@clinic.ca" autocomplete="off"></label>' +
              '<p class="px-form-msg" role="status"></p>' +
              '<button type="submit" class="px-btn px-btn--pri px-btn--wide">Send invitation</button>' +
            '</form></section>' +
          '<section class="px-card"><h4 class="px-h2">Doctors</h4><ul class="px-docs" data-slot="doctors"></ul></section>' +
        '</div></div>';
    }
    if (view === 'doctor') {
      return '<header class="px-hd" data-slot="head"></header><div class="px-page">' +
        '<h3 class="px-h1" data-slot="hello"></h3><p class="px-lede">Send a new referral or track the ones in progress.</p>' +
        '<div class="px-grid px-grid--c">' +
          '<section class="px-card"><h4 class="px-h2 px-h2--ic">' + I.send + 'Send a referral</h4>' +
            '<form class="px-form" data-px-form="referral" novalidate>' +
              '<label>Patient name<input name="patient" type="text" placeholder="Full name" autocomplete="off"></label>' +
              '<label>Age<input name="age" type="text" inputmode="numeric" placeholder="—" autocomplete="off"></label>' +
              '<label>Sex<select name="sex"><option>F</option><option>M</option><option>X</option></select></label>' +
              '<label>Priority<select name="priority"><option>Routine</option><option>Urgent</option></select></label>' +
              '<label>Specialist email<input name="email" type="email" placeholder="specialist@practice.ca" autocomplete="off"></label>' +
              '<label>Reason for referral<textarea name="reason" rows="3" placeholder="Clinical question, relevant history, what you’re asking the specialist to do…"></textarea></label>' +
              '<p class="px-form-msg" role="status"></p>' +
              '<button type="submit" class="px-btn px-btn--pri px-btn--wide">Send referral</button>' +
            '</form>' +
            '<p class="px-note px-note--foot">Or send from the EMR: <button type="button" class="px-link" data-px-go="oscar">open the OSCAR screen</button>.</p>' +
          '</section>' +
          '<div data-slot="list"></div>' +
        '</div></div>';
    }
    return '<header class="px-hd" data-slot="head"></header><div class="px-page" data-slot="body"></div>';
  }

  function tabsRow(key, cur, items) {
    return '<div class="px-seg" role="group" aria-label="Filter referrals">' + items.map((t) =>
      '<button type="button" data-px-act="' + key + '" data-id="' + t[0] + '" data-k="' + key + ':' + t[0] + '" aria-pressed="' + (cur === t[0]) + '">' +
      t[1] + '<span class="px-count">' + t[2] + '</span></button>').join('') + '</div>';
  }

  function paintAdmin(p) {
    const docs = state.doctors, refs = state.refs;
    const active = docs.filter((d) => d.active).length;
    const prog = refs.filter(inProgress);
    const urgent = prog.filter((r) => r.priority !== 'Routine').length;
    const acc = refs.filter((r) => r.status === 'accepted').length;
    const dec = refs.filter((r) => r.status === 'declined').length;
    const pct = refs.length ? Math.round(acc / refs.length * 100) : 0;
    const stat = (ic, tone, l, v, s) => '<div class="px-stat"><span class="px-stat-ic px-tone--' + tone + '">' + ic + '</span>' +
      '<div><span class="px-stat-l">' + l + '</span><b class="px-stat-v">' + v + '</b><span class="px-stat-s">' + s + '</span></div></div>';
    $('[data-slot="head"]', p).innerHTML = head(ADMIN.name, CLINIC + ' · Administrator', ADMIN.initials);
    $('[data-slot="hello"]', p).textContent = greeting() + ', ' + ADMIN.first;
    $('[data-slot="stats"]', p).innerHTML =
      stat(I.clinic, 'blue', 'Doctors', docs.length, active + ' active · ' + (docs.length - active) + ' inactive') +
      stat(I.doc, 'blue', 'New referrals', prog.length, urgent + ' urgent') +
      stat(I.check, 'ok', 'Accepted', acc, pct + '% of total referrals') +
      stat(I.shield, 'ind', 'Clinic activity', refs.length, 'Total referrals');
    $('[data-slot="recent"]', p).innerHTML = sorted().slice(0, 5).map((r) =>
      '<li class="' + (r.hl.admin ? 'is-new' : '') + '"><span class="px-rr-ic">' + I.doc + '</span><div class="px-rr-b"><b>' + esc(r.patient) + '</b>' +
      '<span class="px-rr-m">' + esc(gpShort(r)) + ' to ' + esc(specLine(r.spec)) + ' · ' + when(r.at) + '</span>' +
      '<p>' + esc(r.reason) + '</p></div>' + pill(r) + '</li>').join('');
    const bar = (l, a, b, tone) => '<div class="px-bar"><span>' + l + '</span><i class="px-tone--' + tone + '"><em style="width:' + (b ? Math.round(a / b * 100) : 0) + '%"></em></i><b>' + a + '/' + b + '</b></div>';
    $('[data-slot="health"]', p).innerHTML =
      bar('Active doctors', active, docs.length, 'ok') + bar('Referrals in progress', prog.length, refs.length, 'blue') +
      (urgent ? '<div class="px-alert px-alert--warn">' + I.bulb + '<div><b>' + urgent + ' urgent referral' + (urgent === 1 ? ' needs' : 's need') + ' attention</b><span>Review urgent referrals in the list below.</span></div></div>' : '') +
      (dec ? '<div class="px-alert px-alert--bad">' + I.bulb + '<div><b>' + dec + ' referral' + (dec === 1 ? '' : 's') + ' declined</b><span>The referring doctor has been asked to pick another specialist.</span></div></div>' : '') +
      (!urgent && !dec ? '<div class="px-alert px-alert--ok">' + I.check + '<div><b>Nothing needs attention</b><span>All referrals are moving.</span></div></div>' : '');
    $('[data-slot="doctors"]', p).innerHTML = docs.map((d) => {
      const mine = sorted().filter((r) => r.gp === d.id);
      const st = d.invited ? ['new', 'Invited'] : d.active ? ['ok', 'Active'] : ['bad', 'Inactive'];
      return '<li class="px-doc"><div class="px-doc-top"><div class="px-doc-b">' +
        '<div class="px-doc-n"><b>' + esc(d.name) + '</b><span class="px-pill px-pill--' + st[0] + '">' + st[1] + '</span></div>' +
        '<div class="px-doc-e">' + esc(d.email) + '</div>' +
        '<div class="px-doc-m"><span class="px-role">' + esc(d.role) + '</span><span class="px-kv"><small>Created</small>' + esc(d.created) + '</span><span class="px-kv"><small>Last login</small>' + esc(d.last) + '</span></div>' +
        '</div><div class="px-doc-a">' +
        '<button type="button" class="px-btn ' + (d.active ? 'px-btn--bad' : 'px-btn--line') + '" data-px-act="doc-toggle" data-id="' + d.id + '" data-k="doc-toggle:' + d.id + '">' + (d.active ? 'Deactivate' : 'Activate') + '</button>' +
        '<button type="button" class="px-btn px-btn--bad" data-px-act="doc-remove" data-id="' + d.id + '" data-k="doc-remove:' + d.id + '">Remove</button></div></div>' +
        '<button type="button" class="px-doc-more" data-px-act="doc-refs" data-id="' + d.id + '" data-k="doc-refs:' + d.id + '" aria-expanded="' + !!(d.open && mine.length) + '"' + (mine.length ? '' : ' disabled') + '>' +
          'Referrals<span class="px-count">' + mine.length + '</span>' + I.chev + '</button>' +
        (d.open && mine.length ? '<ul class="px-doc-refs">' + mine.map((r) =>
          '<li class="' + (r.hl.admin ? 'is-new' : '') + '"><span>Referral sent for <b>' + esc(r.patient) + '</b> to <b>' + esc(r.spec.name) + '</b>' + (r.spec.sub ? ' · ' + esc(r.spec.sub) : '') + '</span>' +
          '<span class="px-doc-rm">' + when(r.at) + pill(r) + '</span></li>').join('') + '</ul>' : '') +
        '</li>';
    }).join('') || '<li class="px-empty">No doctors yet. Invite one with the form.</li>';
  }

  function track(r) {
    const end = r.status === 'accepted' ? ['is-ok', 'Accepted'] : r.status === 'declined' ? ['is-bad', 'Declined']
      : r.status === 'info' ? ['is-warn', 'Info requested'] : ['is-wait', 'Awaiting decision'];
    return '<div class="px-track"><span class="px-track-k">Referral status</span><ol>' +
      '<li class="is-ok">Referral sent</li><li class="is-ok">Patient notified</li>' +
      '<li class="' + (r.viewed ? 'is-ok' : 'is-wait') + '">Viewed by specialist</li>' +
      '<li class="' + end[0] + '">' + end[1] + '</li></ol></div>';
  }
  const lastLog = (r) => (r.log.length ? r.log[r.log.length - 1] : { text: 'Referral sent by ' + gpShort(r), at: r.at });
  const foot = (r) => { const l = lastLog(r); return '<p class="px-ref-foot">' + I.clock + '<span>' + esc(l.text) + ' · ' + when(l.at) + '</span></p>'; };

  function paintDoctor(p) {
    const d = docBy(state.gp) || state.doctors[0] || { id: '', name: 'Doctor', first: 'Doctor', short: 'Doctor' };
    const mine = sorted().filter((r) => r.gp === d.id);
    const sets = { all: mine, awaiting: mine.filter(inProgress), accepted: mine.filter((r) => r.status === 'accepted') };
    const list = sets[state.dTab] || mine;
    $('[data-slot="head"]', p).innerHTML = head(d.short, CLINIC, initials(d.name));
    $('[data-slot="hello"]', p).textContent = 'Welcome, ' + d.first;
    $('[data-slot="list"]', p).innerHTML =
      tabsRow('d-tab', state.dTab, [['all', 'All', sets.all.length], ['awaiting', 'Awaiting', sets.awaiting.length], ['accepted', 'Accepted', sets.accepted.length]]) +
      (list.map((r) => {
        let call = '';
        if (r.status === 'info') {
          call = '<div class="px-alert px-alert--warn">' + I.bulb + '<div><b>' + esc(r.spec.name) + ' asked for more information</b>' +
            '<span>Requested: recent relevant results and a current medication list.</span>' +
            '<button type="button" class="px-btn px-btn--pri" data-px-act="gp-info" data-id="' + r.id + '" data-k="gp-info:' + r.id + '">Attach and send</button></div></div>';
        } else if (r.status === 'declined') {
          const n = r.alts[0];
          call = '<div class="px-alert px-alert--bad">' + I.bulb + '<div><b>' + esc(r.spec.name) + ' declined this referral</b>' +
            (n ? '<span>Next match: ' + esc(specLine(n)) + (n.wait ? ' · wait ' + esc(n.wait) : '') + '</span>' +
              '<button type="button" class="px-btn px-btn--pri" data-px-act="gp-resend" data-id="' + r.id + '" data-k="gp-resend:' + r.id + '">Send to ' + esc(n.name) + '</button>'
              : '<span>Choose another specialist from the OSCAR screen.</span>') + '</div></div>';
        }
        return '<article class="px-ref' + (r.hl.doctor ? ' is-new' : '') + '" data-ref="' + r.id + '" tabindex="-1">' +
          '<div class="px-ref-top"><h4>' + who(r) + '</h4><span class="px-ref-pills">' + prio(r) + pill(r) + '</span></div>' +
          '<p class="px-ref-meta">To ' + esc(specLine(r.spec)) + ' · ' + when(r.at) + '</p>' +
          '<p class="px-ref-reason">' + esc(r.reason) + '</p>' + track(r) + call + foot(r) + '</article>';
      }).join('') || '<p class="px-empty">No referrals here yet.</p>');
  }

  function paintSpecialist(p) {
    const s = state.spec;
    $('[data-slot="head"]', p).innerHTML = head(s ? s.name : 'Specialist', 'Specialist', s ? initials(s.name) : 'SP');
    const top = '<h3 class="px-h1">Your referrals</h3><p class="px-lede">Accept, request more information, redirect or decline. The clinic and patient are notified instantly.</p>';
    if (!s) {
      $('[data-slot="body"]', p).innerHTML = top + '<div class="px-card px-blank"><span class="px-stat-ic px-tone--blue">' + I.doc + '</span>' +
        '<b>No incoming referrals yet</b><p>Send a referral from the OSCAR screen and it lands in this specialist’s inbox.</p>' +
        '<button type="button" class="px-btn px-btn--pri" data-px-go="oscar">Open the OSCAR screen</button></div>';
      return;
    }
    const mine = sorted().filter((r) => r.spec.key === s.key);
    const sets = { new: mine.filter((r) => r.status === 'new'), accepted: mine.filter((r) => r.status === 'accepted'), all: mine };
    const list = sets[state.sTab] || mine;
    $('[data-slot="body"]', p).innerHTML = top +
      (state.sNote ? '<div class="px-alert px-alert--info">' + I.bulb + '<div><b>' + esc(state.sNote) + '</b></div></div>' : '') +
      tabsRow('s-tab', state.sTab, [['new', 'New', sets.new.length], ['accepted', 'Accepted', sets.accepted.length], ['all', 'All', sets.all.length]]) +
      (list.map((r) => {
        const live = r.status === 'new';
        const done = { accepted: 'Accepted. The clinic and the patient have been notified.',
          info: 'More information requested. Waiting on ' + gpShort(r) + '.',
          declined: 'Declined. ' + gpShort(r) + ' and the patient have been notified.' }[r.status];
        const btn = (act, label, cls) => '<button type="button" class="px-btn ' + cls + '" data-px-act="' + act + '" data-id="' + r.id + '" data-k="' + act + ':' + r.id + '">' + label + '</button>';
        return '<article class="px-ref' + (r.hl.specialist ? ' is-new' : '') + '" data-ref="' + r.id + '" tabindex="-1">' +
          (live ? '<p class="px-ref-k">Incoming referral' + (r.note ? ' · ' + esc(r.note) : '') + '</p>' : '') +
          '<div class="px-ref-top"><h4>' + who(r) + '</h4><span class="px-ref-pills">' + prio(r) + pill(r) + '</span></div>' +
          '<p class="px-ref-meta">From ' + CLINIC + ' · ' + esc(gpShort(r)) + ' · ' + when(r.at) + '</p>' +
          '<p class="px-ref-reason">' + esc(r.reason) + '</p>' + foot(r) +
          (r.open ? '<dl class="px-dl">' +
            '<div><dt>Patient</dt><dd>' + who(r) + (r.phone ? '<br>' + esc(r.phone) : '') + '</dd></div>' +
            '<div><dt>Priority</dt><dd>' + esc(r.priority) + '</dd></div>' +
            (r.service ? '<div><dt>Service</dt><dd>' + esc(r.service) + '</dd></div>' : '') +
            '<div><dt>Referred by</dt><dd>' + esc(gpShort(r)) + '<br>' + CLINIC + '</dd></div>' +
            '<div class="px-dl-w"><dt>Reason for consultation</dt><dd>' + esc(r.reason) + '</dd></div>' +
            (r.clinical ? '<div class="px-dl-w"><dt>Pertinent clinical information</dt><dd>' + esc(r.clinical) + '</dd></div>' : '') +
            '<div class="px-dl-w"><dt>Received</dt><dd>' + esc(r.via) + ' · checked before sending</dd></div></dl>' : '') +
          '<div class="px-acts">' +
            '<button type="button" class="px-btn px-btn--line" data-px-act="s-open" data-id="' + r.id + '" data-k="s-open:' + r.id + '" aria-expanded="' + r.open + '">' + (r.open ? 'Close referral' : 'Open referral') + '</button>' +
            (live ? btn('s-accept', 'Accept', 'px-btn--pri') + btn('s-info', 'Request info', 'px-btn--line') +
              (r.alts.length ? btn('s-redirect', 'Redirect', 'px-btn--line') : '') + btn('s-decline', 'Decline', 'px-btn--bad')
              : '<span class="px-done">' + esc(done) + '</span>') +
          '</div></article>';
      }).join('') || '<p class="px-empty">Nothing in this list.</p>');
  }

  const PAINT = { admin: paintAdmin, doctor: paintDoctor, specialist: paintSpecialist };

  // ── patient's phone ──
  function paintPhone() {
    const r = state.phone && refBy(state.phone);
    const thread = $('#pxThread');
    const mini = $('#pxMini');
    $('#pxWho').textContent = r ? r.patient : 'Tyler Michaels';
    if (!r || !r.sms.length) {
      thread.innerHTML = '<p class="px-ph-empty">No messages yet. Texts to the patient appear here as the referral moves.</p>';
      mini.hidden = true;
      return;
    }
    thread.innerHTML = '<p class="px-ph-day">Today</p>' + r.sms.map((m) =>
      '<div class="px-ph-msg' + (m.fresh ? ' is-new' : '') + '"><p>' + esc(m.text) + '</p><time>' + tf(F.short, m.at) + '</time></div>').join('');
    r.sms.forEach((m) => { m.fresh = false; });
    thread.scrollTop = thread.scrollHeight;
    mini.hidden = false;
    $('#pxMiniTxt').textContent = r.sms[r.sms.length - 1].text;
  }

  // ── drawing ──
  function paint() {
    const act = document.activeElement;
    const key = act && stage.contains(act) && act.dataset ? act.dataset.k : '';
    const card = act && act.closest ? act.closest('[data-ref]') : null;
    const cardId = card && card.dataset.ref;
    VIEWS.forEach((v) => {
      const p = $('#pxPanel-' + v);
      if (!p.firstChild) p.innerHTML = shell(v);
      PAINT[v](p);
    });
    if (VIEWS.includes(state.tab)) state.refs.forEach((r) => { r.hl[state.tab] = false; });
    paintPhone();
    stage.classList.toggle('px-dark', state.dark);
    $('#pxCoach').textContent = state.coach;
    VIEWS.forEach((v) => { $('#pxTab-' + v + ' .px-tab-dot').hidden = !state.unseen[v]; });
    tick();
    if (key) {
      const again = $('[data-k="' + key + '"]') || (cardId && $('#pxPanel-' + state.tab + ' [data-ref="' + cardId + '"]'));
      if (again && again !== document.activeElement) again.focus({ preventScroll: true });
    }
  }

  function go(tab, focus) {
    state.tab = tab;
    $$('[data-px-tab]').forEach((b) => {
      const on = b.dataset.pxTab === tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus({ preventScroll: true });
      if (on) { const row = b.parentNode; row.scrollLeft = Math.max(0, b.offsetLeft - row.offsetLeft - 24); }
    });
    ['oscar'].concat(VIEWS).forEach((v) => { $('#pxPanel-' + v).hidden = v !== tab; });
    stage.dataset.tab = tab;
    $('#pxUrl').textContent = BARS[tab];
    if (state.unseen[tab]) state.unseen[tab] = false;
    paint();
    // bring the top of the new view up if the tabs have scrolled out of sight or are stuck over it
    const tabs = $('.px-tabs'), frame = $('.browser-wrap');
    const box = stage.closest('.dm-body');
    const edge = box ? box.getBoundingClientRect().top : 0;
    if (frame.getBoundingClientRect().top < edge + tabs.offsetHeight - 2) {
      if (box) box.scrollTop += frame.getBoundingClientRect().top - edge - tabs.offsetHeight + 1;
      else tabs.scrollIntoView({ block: 'start' });
    }
  }

  function tick() {
    const now = Date.now();
    const c = tf(F.clock, now), d = tf(F.date, now);
    $$('[data-px-clock]').forEach((el) => { el.textContent = c; });
    $$('[data-px-date]').forEach((el) => { el.textContent = d; });
    $$('[data-px-phtime]').forEach((el) => { el.textContent = tf(F.short, now).replace(/\s?[AP]M$/, ''); });
    const s = Math.round((now - state.fetched) / 1000);
    $$('[data-px-fetched]').forEach((el) => {
      el.textContent = 'Last fetched ' + (s < 5 ? 'just now' : s < 60 ? s + 's ago' : Math.round(s / 60) + ' min ago');
    });
  }
  setInterval(() => { if (stage.offsetParent !== null) tick(); }, 1000);
  setInterval(() => {
    if (stage.offsetParent === null) return;
    $$('time[data-px-ago]').forEach((el) => { el.textContent = ago(+el.dataset.pxAgo); });
  }, 20000);

  // ── what happens to a referral ──
  function touch(r, logText, smsText, coach) {
    const now = Date.now();
    if (logText) r.log.push({ at: now, text: logText });
    if (smsText) r.sms.push({ at: now, text: smsText, fresh: true });
    r.hl = { admin: true, doctor: true, specialist: true };
    state.phone = r.id;
    state.fetched = now;
    VIEWS.forEach((v) => { if (v !== state.tab) state.unseen[v] = true; });
    if (coach) state.coach = coach;
  }
  const place = (s) => (s.addr ? ' ' + s.addr + '.' : '');
  const office = (s) => (/@/.test(s.name) ? 'the specialist' : s.name);

  function addRef(o) {
    const now = Date.now();
    const r = Object.assign({ id: 'r' + (++seq), status: 'new', viewed: false, open: false, demo: true, at: now,
      hl: {}, sms: [], log: [], alts: [], note: '', clinical: '', service: '', via: 'Find My Doctor' }, o);
    state.refs.push(r);
    state.gp = r.gp;
    state.spec = r.spec;
    state.dTab = 'all';
    state.sTab = 'new';
    state.sNote = '';
    const d = docBy(r.gp);
    if (d) { state.doctors.forEach((x) => { x.open = false; }); d.open = true; }
    r.log.push({ at: now, text: 'Referral sent by ' + gpShort(r) });
    touch(r, 'Patient notified by text',
      'A referral was sent for you to ' + specLine(r.spec).replace(' · ', ' (') + (r.spec.sub ? ')' : '') + '.' + place(r.spec) +
      (r.spec.wait ? ' Estimated wait: ' + r.spec.wait + '.' : '') + ' We’ll text you when they respond.',
      'Referral sent. Open the Specialist view to respond to it. The Admin view, the Doctor view and the patient’s phone have already updated.');
    return r;
  }

  function reassign(r, by) {
    const to = r.alts.shift();
    if (!to) return;
    const prev = r.spec;
    r.spec = to;
    r.status = 'new';
    r.viewed = false;
    r.open = false;
    r.note = by === 'spec' ? 'Redirected by ' + prev.name : 'Re-sent after ' + prev.name + ' declined';
    state.spec = to;
    state.sTab = 'new';
    state.sNote = (by === 'spec' ? prev.name + ' redirected the referral. ' : '') + 'This is now ' + to.name + '’s inbox.';
    touch(r, (by === 'spec' ? 'Redirected by ' + prev.name + ' to ' : 'Re-sent by ' + gpShort(r) + ' to ') + to.name,
      'Your referral has been ' + (by === 'spec' ? 'redirected' : 're-sent') + ' to ' + specLine(to).replace(' · ', ' (') + (to.sub ? ')' : '') + '.' + place(to) +
      (to.wait ? ' Estimated wait: ' + to.wait + '.' : '') + ' We’ll text you when they respond.',
      'The referral is now with ' + to.name + '. The Specialist view shows their inbox.');
  }

  const ACTS = {
    theme() { state.dark = !state.dark; },
    refresh() { state.fetched = Date.now(); },
    reset() {
      oscarStart.forEach((o) => { if ('checked' in o) o.el.checked = o.checked; else o.el.value = o.value; });
      state = seed();
      VIEWS.forEach((v) => { $('#pxPanel-' + v).innerHTML = ''; });
      if (typeof resetExt === 'function') resetExt();
      if (typeof closeExt === 'function') closeExt();
      go('oscar');
      return false;
    },
    'd-tab'(id) { state.dTab = id; },
    's-tab'(id) { state.sTab = id; },
    'doc-refs'(id) { const d = docBy(id); if (d) d.open = !d.open; },
    'doc-toggle'(id) { const d = docBy(id); if (d) { d.active = !d.active; d.invited = false; } },
    'doc-remove'(id) { state.doctors = state.doctors.filter((d) => d.id !== id); },
    's-open'(id) {
      const r = refBy(id);
      r.open = !r.open;
      if (r.open && !r.viewed && r.status === 'new') {
        r.viewed = true;
        touch(r, 'Opened by ' + office(r.spec), 'Your referral is being reviewed by ' + office(r.spec) + '’s office.',
          'The specialist has opened the referral. Now accept it, request information, redirect it or decline it.');
      }
    },
    's-accept'(id) {
      const r = refBy(id);
      r.status = 'accepted'; r.viewed = true; state.sNote = ''; state.sTab = 'accepted';
      touch(r, 'Accepted by ' + office(r.spec),
        'Good news: ' + office(r.spec) + ' has accepted your referral. Their office will contact you to book your appointment.' +
        (r.spec.phone ? ' Questions: ' + r.spec.phone + '.' : ''),
        'Accepted. The Doctor and Admin views show it, and the patient has been told. Use Reset demo to run it again.');
    },
    's-info'(id) {
      const r = refBy(id);
      r.status = 'info'; r.viewed = true; state.sNote = ''; state.sTab = 'all';
      touch(r, office(r.spec) + ' requested more information',
        office(r.spec) + '’s office has asked your family doctor for a little more information. You don’t need to do anything.',
        'Information requested. Open the Doctor view to attach it and send it back.');
    },
    's-decline'(id) {
      const r = refBy(id);
      r.status = 'declined'; r.viewed = true; state.sNote = ''; state.sTab = 'all';
      touch(r, 'Declined by ' + office(r.spec),
        office(r.spec) + ' isn’t able to take your referral. Your family doctor’s office has been told and will send it to another specialist. You don’t need to do anything.',
        'Declined. Open the Doctor view: the next-ranked specialist is ready to send to.');
    },
    's-redirect'(id) { reassign(refBy(id), 'spec'); },
    'gp-info'(id) {
      const r = refBy(id);
      r.status = 'new'; r.note = 'Information received'; state.sTab = 'new';
      touch(r, 'Information sent by ' + gpShort(r),
        'Your family doctor has sent the extra information. Your referral is back with ' + office(r.spec) + '’s office.',
        'Information sent. The referral is back in the Specialist view for a decision.');
    },
    'gp-resend'(id) { reassign(refBy(id), 'gp'); }
  };

  // ── events ──
  stage.addEventListener('click', (e) => {
    const t = e.target.closest('[data-px-tab], [data-px-go], [data-px-act]');
    if (!t || !stage.contains(t) || t.disabled) return;
    if (t.dataset.pxTab) return go(t.dataset.pxTab);
    if (t.dataset.pxGo) return go(t.dataset.pxGo, true);
    const fn = ACTS[t.dataset.pxAct];
    if (fn && fn(t.dataset.id) !== false) paint();
  });
  $('.px-tabs').addEventListener('keydown', (e) => {
    const order = ['oscar'].concat(VIEWS);
    const i = order.indexOf(state.tab);
    const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? order.length - 1 : -1;
    if (n < 0 && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    go(order[(n + order.length) % order.length], true);
  });
  $('#pxMini').addEventListener('click', () => {
    $('#pxSide').scrollIntoView({ block: 'center', behavior: 'smooth' });
  });

  stage.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-px-form]');
    if (!f) return;
    e.preventDefault();
    const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
    const msg = $('.px-form-msg', f);
    const fail = (text, field) => { msg.textContent = text; msg.className = 'px-form-msg is-bad'; f.elements[field].focus(); };
    const okMail = (m) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m);
    if (f.dataset.pxForm === 'doctor') {
      if (!v('name')) return fail('Enter the doctor’s name.', 'name');
      if (!okMail(v('email'))) return fail('Enter a valid email address.', 'email');
      const name = /^dr\.?\s/i.test(v('name')) ? v('name') : 'Dr. ' + v('name');
      const parts = name.replace(/^Dr\.?\s+/i, '').split(/\s+/);
      state.doctors.push({ id: 'd' + (++seq), name, first: parts[0], short: 'Dr. ' + parts[parts.length - 1], email: v('email'),
        role: v('role') || 'Physician', active: false, invited: true, created: tf(F.ymd, Date.now()), last: 'Never', open: false });
      f.reset();
      msg.textContent = 'Invitation sent to ' + name + '.';
      msg.className = 'px-form-msg is-ok';
      state.fetched = Date.now();
      return paint();
    }
    if (!v('patient')) return fail('Enter the patient’s name.', 'patient');
    if (!okMail(v('email'))) return fail('Enter the specialist’s email address.', 'email');
    if (!v('reason')) return fail('Add the reason for referral.', 'reason');
    const email = v('email').toLowerCase();
    addRef({ patient: v('patient'), age: v('age').replace(/\D/g, '').slice(0, 3), sex: v('sex'), priority: v('priority'),
      reason: v('reason'), gp: state.gp, spec: { key: 'e-' + email, name: email, sub: '' } });
    state.coach = 'Referral sent from the Doctor view. Open the Specialist view to respond to it.';
    f.reset();
    msg.textContent = 'Referral sent. The patient has been notified.';
    msg.className = 'px-form-msg is-ok';
    paint();
  });

  // A referral sent from the OSCAR screen's Find My Doctor panel.
  const toSpec = (s) => ({
    key: 'bc-' + s.id, name: s.name || 'Specialist',
    sub: ((s.specialty ? s.specialty.split(':')[0] : s.category) || s.category || '').trim(),
    addr: s.address || '', phone: s.phone || '', fax: s.fax || '', wait: s.wait || ''
  });
  document.addEventListener('fmd:referral-sent', (e) => {
    const d = e.detail || {};
    const s = d.specialist;
    if (!s) return;
    const val = (id) => (document.getElementById(id) || {}).value || '';
    const last = val('emrReferrer').split(',')[0].trim().toLowerCase() || 'hamidi';
    let gp = state.doctors.find((x) => x.id === last);
    if (!gp) {
      const first = (val('emrReferrer').split(',')[1] || '').trim();
      const cap = last.charAt(0).toUpperCase() + last.slice(1);
      gp = { id: last, name: 'Dr. ' + first + ' ' + cap, first: first || cap, short: 'Dr. ' + cap, email: last + '@seawallfp.example',
        role: 'Physician', active: true, created: tf(F.ymd, Date.now()), last: tf(F.ymd, Date.now()), open: false };
      state.doctors.unshift(gp);
    }
    addRef({
      patient: 'Tyler Michaels', age: 46, sex: 'M', phone: '604-555-0198',
      priority: { Urgent: 'Urgent', Emergent: 'Emergent' }[val('emrUrgency')] || 'Routine',
      service: val('emrSpec'), reason: val('emrReason').trim() || 'Not entered', clinical: val('emrClinical').trim(),
      gp: gp.id, spec: toSpec(s), via: s.fax ? 'By fax to ' + s.fax : 'Through Find My Doctor',
      alts: (d.alternates || []).filter((m) => m && m.id !== s.id).slice(0, 4).map(toSpec)
    });
    paint();
  });

  // the OSCAR form as it first loads, so Reset demo can put it back
  const oscarStart = $$('#pxPanel-oscar .oscar-consult-wrap :is(input, select, textarea)').map((el) =>
    (el.type === 'radio' || el.type === 'checkbox' ? { el, checked: el.checked } : { el, value: el.value }));

  state = seed();
  go('oscar');
})();

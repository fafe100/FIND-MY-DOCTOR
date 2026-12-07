// ── Contact form ──
// Set FORM_ENDPOINT to a Formspree URL (https://formspree.io/f/xxxxxxx) to submit
// in-page. While it is empty, the form opens a pre-filled email instead.
const FORM_ENDPOINT = '';
const CONTACT_EMAIL = 'info@findmydr.ca';
const SUBMIT_TIMEOUT_MS = 15000;

const AUDIENCES = {
    investor: {subject: 'Investor inquiry', org: 'Firm or fund', orgRequired: false, msg: 'What would you like to discuss?'},
    partner: {subject: 'Partnership inquiry', org: 'Organization', orgRequired: true, msg: 'What kind of partnership do you have in mind?'},
    clinic: {subject: 'Clinic early access', org: 'Clinic name', orgRequired: true, msg: 'Anything we should know about your referral workflow?'}
};

const FIELD_ERRORS = {
    audience: 'Choose who you’re reaching out as.',
    name: 'Enter your name.',
    email: 'Enter an email address, like name@example.com.',
    organization: 'Enter the name of your organization.',
    clinic_location: 'Enter the city your clinic is in.',
    num_physicians: 'Enter a whole number from 1 to 999.',
    emr_system: 'Choose your EMR, or pick Other.'
};

function cfAudience(form) {
    const checked = form.querySelector('input[name="audience"]:checked');
    return checked ? checked.value : null;
}

function cfSetError(form, name, message) {
    const field = name === 'audience' ? form.querySelector('.cf-aud') : form.elements[name];
    const errId = name === 'audience' ? 'cf-audience-err' : field.getAttribute('aria-describedby');
    const err = document.getElementById(errId);
    if (message) {
        err.textContent = message;
        err.hidden = false;
        if (name === 'audience') field.classList.add('is-invalid');
        else field.setAttribute('aria-invalid', 'true');
    } else {
        err.textContent = '';
        err.hidden = true;
        if (name === 'audience') field.classList.remove('is-invalid');
        else field.removeAttribute('aria-invalid');
    }
}

function cfApplyAudience(form) {
    const aud = AUDIENCES[cfAudience(form)];
    const clinic = document.getElementById('cf-clinic');
    const isClinic = cfAudience(form) === 'clinic';
    clinic.hidden = !isClinic;
    // Disabled fields are skipped by validation and left out of the submission.
    clinic.querySelectorAll('input, select').forEach(el => {
        el.disabled = !isClinic;
        if (!isClinic) cfSetError(form, el.name, '');
    });
    if (!aud) return;
    const org = form.elements.organization;
    document.getElementById('cf-org-label').textContent = aud.org;
    document.getElementById('cf-org-opt').hidden = aud.orgRequired;
    org.required = aud.orgRequired;
    if (!aud.orgRequired) cfSetError(form, 'organization', '');
    document.getElementById('cf-msg-label').textContent = aud.msg;
}

function cfValidate(form) {
    const invalid = [];
    if (!cfAudience(form)) invalid.push('audience');
    ['name', 'email', 'organization', 'clinic_location', 'num_physicians', 'emr_system'].forEach(name => {
        const el = form.elements[name];
        if (el.disabled) return;
        if (el.value.trim() === '' && el.required) el.value = '';
        if (!el.checkValidity()) invalid.push(name);
    });
    ['audience', 'name', 'email', 'organization', 'clinic_location', 'num_physicians', 'emr_system']
        .forEach(name => cfSetError(form, name, invalid.includes(name) ? FIELD_ERRORS[name] : ''));
    return invalid;
}

function cfComposeEmail(form) {
    const aud = AUDIENCES[cfAudience(form)];
    const v = name => (form.elements[name] && !form.elements[name].disabled ? form.elements[name].value.trim() : '');
    const lines = [
        'Name: ' + v('name'),
        'Email: ' + v('email'),
        v('organization') ? aud.org + ': ' + v('organization') : '',
        v('clinic_location') ? 'City: ' + v('clinic_location') : '',
        v('num_physicians') ? 'Physicians: ' + v('num_physicians') : '',
        v('emr_system') ? 'EMR: ' + v('emr_system') : '',
        v('message') ? '\n' + v('message') : ''
    ].filter(Boolean);
    return {
        subject: 'Find My Doctor: ' + aud.subject + ' from ' + v('name'),
        body: lines.join('\n')
    };
}

function cfShowStatus(form, kind, html) {
    const status = document.getElementById('cf-status');
    status.className = 'cf-status is-' + kind;
    status.innerHTML = html;
    status.hidden = false;
    status.focus({preventScroll: true});
    status.scrollIntoView({block: 'nearest', behavior: 'smooth'});
}

function cfOpenEmail(form) {
    const mail = cfComposeEmail(form);
    window.location.href = 'mailto:' + CONTACT_EMAIL +
        '?subject=' + encodeURIComponent(mail.subject) +
        '&body=' + encodeURIComponent(mail.body);
    cfShowStatus(form, 'info',
        '<p><strong>Your email app should now be open with this message filled in.</strong> Press Send there to reach us.</p>' +
        '<p>Nothing opened? Copy the message and send it to <a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>.</p>' +
        '<button type="button" class="cf-link-btn" data-cf-copy>Copy message</button>');
}

async function cfCopy(form, btn) {
    const mail = cfComposeEmail(form);
    const text = 'To: ' + CONTACT_EMAIL + '\nSubject: ' + mail.subject + '\n\n' + mail.body;
    try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Copied';
    } catch {
        // Clipboard blocked: fall back to a selectable copy of the text.
        const pre = document.createElement('textarea');
        pre.className = 'cf-input cf-textarea cf-copy-box';
        pre.readOnly = true;
        pre.value = text;
        pre.setAttribute('aria-label', 'Your message, ready to copy');
        btn.replaceWith(pre);
        pre.focus();
        pre.select();
    }
}

async function cfPost(form, btn) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);
    const data = new FormData(form);
    data.append('_subject', cfComposeEmail(form).subject);
    data.append('_replyto', form.elements.email.value.trim());

    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'Sending…';
    try {
        const res = await fetch(FORM_ENDPOINT, {
            method: 'POST',
            body: data,
            headers: {'Accept': 'application/json'},
            signal: controller.signal
        });
        if (res.ok) {
            form.querySelectorAll('.cf-aud, .cf-row, .cf-field, .cf-clinic, .cf-actions').forEach(el => el.hidden = true);
            cfShowStatus(form, 'success',
                '<p><strong>Thanks, your message is on its way.</strong> We’ll reply to ' +
                escapeHtml(form.elements.email.value.trim()) + '.</p>');
            return;
        }
        const reason = res.status === 429
            ? 'We’re receiving a lot of messages right now. Please wait a minute and try again.'
            : res.status >= 400 && res.status < 500
                ? 'The message couldn’t be accepted. Check your details and try again.'
                : 'Our form service isn’t responding.';
        cfShowError(form, reason);
    } catch (err) {
        cfShowError(form, err.name === 'AbortError'
            ? 'Sending took too long, so we stopped. Your connection may be slow.'
            : 'We couldn’t reach our form service. Check your connection.');
    } finally {
        clearTimeout(timer);
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.textContent = 'Send message';
    }
}

function cfShowError(form, reason) {
    cfShowStatus(form, 'error',
        '<p><strong>Your message wasn’t sent.</strong> ' + reason + ' Everything you typed is still here.</p>' +
        '<p><button type="button" class="cf-link-btn" data-cf-retry>Try again</button> or ' +
        '<button type="button" class="cf-link-btn" data-cf-email>send it by email instead</button>.</p>');
}

function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

function handleContactSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = document.getElementById('cf-submit');
    if (btn.disabled) return;
    const invalid = cfValidate(form);
    if (invalid.length) {
        const first = invalid[0] === 'audience'
            ? form.querySelector('input[name="audience"]')
            : form.elements[invalid[0]];
        first.focus();
        return;
    }
    if (FORM_ENDPOINT) cfPost(form, btn);
    else cfOpenEmail(form);
}

document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('contactForm');
    if (!form) return;
    const msg = form.elements.message;
    const count = document.getElementById('cf-msg-count');
    const fmt = new Intl.NumberFormat();

    form.addEventListener('submit', handleContactSubmit);
    form.addEventListener('change', e => {
        if (e.target.name === 'audience') {
            cfSetError(form, 'audience', '');
            cfApplyAudience(form);
        }
    });
    // Clear a field's error as soon as it becomes valid again.
    form.addEventListener('input', e => {
        const el = e.target;
        if (el.getAttribute('aria-invalid') === 'true' && el.checkValidity()) cfSetError(form, el.name, '');
        if (el === msg) {
            const left = msg.maxLength - msg.value.length;
            count.textContent = left <= 200
                ? fmt.format(left) + ' characters left'
                : 'Up to ' + fmt.format(msg.maxLength) + ' characters';
        }
    });
    form.addEventListener('click', e => {
        if (e.target.matches('[data-cf-copy]')) cfCopy(form, e.target);
        if (e.target.matches('[data-cf-retry]')) form.requestSubmit();
        if (e.target.matches('[data-cf-email]')) cfOpenEmail(form);
    });
    cfApplyAudience(form);
});


function setDrawer(open) {
    document.getElementById('mobileDrawer').classList.toggle('open', open);
    var btn = document.getElementById('hamburgerBtn');
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function toggleDrawer() {
    setDrawer(!document.getElementById('mobileDrawer').classList.contains('open'));
}

// Attach hamburger events after DOM ready
document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('hamburgerBtn');
    if (btn) {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            toggleDrawer();
        });
        btn.addEventListener('touchend', function (e) {
            e.preventDefault();
            e.stopPropagation();
            toggleDrawer();
        });
    }
    // Drawer links are plain anchors; just close the drawer as they navigate.
    document.querySelectorAll('#mobileDrawer a').forEach(function (a) {
        a.addEventListener('click', function () {
            setDrawer(false);
        });
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') setDrawer(false);
    });
    trackSections();
});

function syncHamburger() {
    if (window.innerWidth > 900) setDrawer(false);
    syncNavHeight();
}

// Anchored sections and the hero size themselves against the sticky nav.
function syncNavHeight() {
    var nav = document.querySelector('.nav');
    if (nav) document.documentElement.style.setProperty('--nav-h', nav.offsetHeight + 'px');
}

syncNavHeight();

// Going back to the bare URL has no anchor to jump to, so return to the top.
window.addEventListener('hashchange', function () {
    if (!location.hash) window.scrollTo({top: 0, behavior: 'smooth'});
});

// Highlight the nav link for the section currently in view.
function trackSections() {
    var links = document.querySelectorAll('.nav-links a[href^="#"], #mobileDrawer a[href^="#"]');
    var sections = Array.prototype.map.call(document.querySelectorAll('.nav-links a[href^="#"]'), function (a) {
        return document.getElementById(a.getAttribute('href').slice(1));
    }).filter(Boolean);
    if (!sections.length || !('IntersectionObserver' in window)) return;

    var visible = new Map();
    var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
            visible.set(en.target.id, en.isIntersecting ? en.intersectionRatio : 0);
        });
        // The topmost section that is meaningfully on screen wins.
        var current = sections.find(function (s) {
            return (visible.get(s.id) || 0) > 0;
        });
        if (!current) return;
        links.forEach(function (a) {
            var on = a.getAttribute('href') === '#' + current.id;
            a.classList.toggle('active', on);
            if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
    }, {rootMargin: '-45% 0px -50% 0px', threshold: [0, 0.01]});
    sections.forEach(function (s) {
        observer.observe(s);
    });
}

window.addEventListener('resize', syncHamburger);

function setSteps(a) {
    ["s1", "s2", "s3", "s4"].forEach((s, i) => {
        const el = document.getElementById(s);
        el.className = "ep-s";
        if (i < a - 1) el.classList.add("done"); else if (i === a - 1) el.classList.add("active");
    });
}

// Scroll to a section by its old page name (kept for any inline callers).
function showPage(pageName) {
    const section = document.querySelector('section[data-page="' + pageName + '"]');
    if (section) section.scrollIntoView({behavior: 'smooth', block: 'start'});
}

// Pillar click — toggle active state on click, only one active at a time
document.addEventListener('click', function (e) {
    var pillar = e.target.closest('.hiw-pillar');
    if (!pillar) return;
    var wasActive = pillar.classList.contains('active');
    // Clear all
    document.querySelectorAll('.hiw-pillar').forEach(p => p.classList.remove('active'));
    // Toggle: if it was already active, leave all cleared; otherwise activate this one
    if (!wasActive) pillar.classList.add('active');
});
setSteps(1);

// Background video: only on wider screens, never when the visitor prefers reduced
// motion or is saving data, and always with a pause control (WCAG 2.2.2).
(function () {
    var v = document.getElementById("p1BgVideo");
    var btn = document.getElementById("p1VideoToggle");
    if (!v || !btn) return;
    var wide = window.matchMedia("(min-width: 761px)");
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    var saveData = navigator.connection && navigator.connection.saveData;
    var label = btn.querySelector("span");
    var PAUSE_ICON = '<path d="M5 3.5v9M11 3.5v9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
    var PLAY_ICON = '<path d="M5 3.2v9.6L12.5 8z" fill="currentColor"/>';

    function userPaused() {
        try { return localStorage.getItem("fmdVideoPaused") === "1"; } catch (e) { return false; }
    }

    function remember(paused) {
        try { localStorage.setItem("fmdVideoPaused", paused ? "1" : "0"); } catch (e) { /* storage blocked */ }
    }

    function render() {
        var playing = !v.paused;
        label.textContent = playing ? "Pause video" : "Play video";
        btn.querySelector("svg").innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
    }

    function allowed() {
        return wide.matches && !calm.matches && !saveData;
    }

    function sync() {
        btn.hidden = !allowed();
        if (allowed() && !userPaused()) {
            v.preload = "auto";
            var p = v.play();
            if (p && p.catch) p.catch(function () { render(); });
        } else {
            v.pause();
        }
        render();
    }

    btn.addEventListener("click", function () {
        if (v.paused) {
            remember(false);
            v.preload = "auto";
            v.play().catch(function () {});
        } else {
            remember(true);
            v.pause();
        }
    });
    v.addEventListener("play", render);
    v.addEventListener("pause", render);
    [wide, calm].forEach(function (mq) {
        if (mq.addEventListener) mq.addEventListener("change", sync); else mq.addListener(sync);
    });
    sync();
})();

let extOpen = false;

function toggleExt() {
    extOpen = !extOpen;
    const p = document.getElementById("extPanel"), f = document.getElementById("extFab");
    f.setAttribute("aria-expanded", extOpen ? "true" : "false");
    if (extOpen) {
        p.classList.add("visible");
        f.classList.add("open");
        document.getElementById("fabBadge").style.display = "none";
        // The panel docks at the bottom of the mock; bring it on screen if it opened out of view.
        if (!window.matchMedia('(max-width: 760px)').matches) {
            const r = p.getBoundingClientRect();
            if (r.bottom > window.innerHeight || r.top < 0) {
                p.scrollIntoView({block: 'end', behavior: 'smooth'});
            }
        }
    } else {
        p.classList.remove("visible");
        f.classList.remove("open");
    }
}

function closeExt() {
    extOpen = false;
    document.getElementById("extPanel").classList.remove("visible");
    document.getElementById("extFab").classList.remove("open");
    document.getElementById("extFab").setAttribute("aria-expanded", "false");
}

function showView(id) {
    document.querySelectorAll(".ep-view").forEach(v => v.classList.remove("active"));
    document.getElementById(id).classList.add("active");
    // On phones the panel sits below the form; bring each new step into view.
    if (window.matchMedia('(max-width: 760px)').matches) {
        const panel = document.getElementById('extPanel');
        const top = panel.getBoundingClientRect().top;
        const navH = document.querySelector('.nav').offsetHeight;
        if (Math.abs(top - (navH + 12)) > 24) {
            window.scrollTo({top: window.scrollY + top - navH - 12, behavior: 'smooth'});
        }
    }
}

function openAndMatch() {
    if (!extOpen) toggleExt();
    setTimeout(runCheck, 400);
}

// ── PRE-SEND CHECK ──────────────────────────────────────────────
const SAMPLE_HISTORY = 'Fitzpatrick type II. Mole first noticed ~8 months ago, enlarging over 3 months. ' +
    'Family history: father had melanoma at 62. No immunosuppression. Photo attached in eChart.';

function referralChecks() {
    const val = id => (document.getElementById(id) || {}).value || '';
    const service = val('emrSpec');
    const reason = val('emrReason').trim();
    const clinical = val('emrClinical').trim();
    const phone = demoPatientPhone();
    return [
        {
            ok: !!service,
            pass: 'Service selected: ' + service,
            fail: 'No Service selected.',
            field: 'emrSpec'
        },
        {
            ok: reason.length >= 30,
            pass: 'Reason for Consultation describes the problem',
            fail: 'Reason for Consultation is too short for the specialist to triage.',
            field: 'emrReason'
        },
        {
            ok: clinical.length > 0,
            pass: 'Pertinent clinical information included',
            fail: 'Pertinent clinical information is empty. ' + (service || 'Specialist') +
                ' offices usually ask for relevant history before accepting a referral.',
            field: 'emrClinical',
            sample: SAMPLE_HISTORY
        },
        {
            ok: !!phone,
            pass: 'Patient phone on file for the SMS update',
            fail: 'No patient phone number, so the patient can’t be texted.',
            field: null
        }
    ];
}

const CHK_ICON_OK = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHK_ICON_FAIL = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 3.5v5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="12" r="1.1" fill="currentColor"/></svg>';

function demoPatientPhone() {
    const row = [...document.querySelectorAll('.pt-field')]
        .find(r => /Tel\.No\./.test(r.textContent));
    const v = row && row.querySelector('.pfv');
    return v ? v.textContent.trim() : '';
}

function renderChecks() {
    const checks = referralChecks();
    const failed = checks.filter(c => !c.ok);
    const ttl = document.getElementById('chkTtl');
    ttl.textContent = failed.length === 0
        ? 'Referral is ready to match'
        : failed.length === 1 ? '1 thing to fix before sending' : failed.length + ' things to fix before sending';

    document.getElementById('chkList').innerHTML = checks.map((c, i) => `
        <li class="chk-item ${c.ok ? 'is-ok' : 'is-fail'}">
          <span class="chk-mark" aria-hidden="true">${c.ok ? CHK_ICON_OK : CHK_ICON_FAIL}</span>
          <div class="chk-body">
            <span class="sr-only">${c.ok ? 'Passed: ' : 'Needs attention: '}</span>${c.ok ? c.pass : c.fail}
            ${!c.ok && (c.field || c.sample) ? `<div class="chk-fixes">
              ${c.field ? `<button type="button" class="chk-link" onclick="goToField('${c.field}')">Go to field</button>` : ''}
              ${c.sample ? `<button type="button" class="chk-link" onclick="fillSample(${i})">Add sample history</button>` : ''}
            </div>` : ''}
          </div>
        </li>`).join('');

    document.getElementById('chkActions').innerHTML = failed.length === 0
        ? '<button class="search-now-btn" onclick="runMatch()">Find specialists</button>'
        : '<button class="search-now-btn" onclick="renderChecks()">Check again</button>' +
          '<button type="button" class="chk-skip" onclick="runMatch()">Continue anyway</button>';
    return failed.length;
}

function runCheck() {
    setSteps(1);
    showView('vCheck');
    const ttl = document.getElementById('chkTtl');
    ttl.textContent = 'Checking referral…';
    document.getElementById('chkList').innerHTML = '';
    document.getElementById('chkActions').innerHTML = '';
    setTimeout(() => {
        renderChecks();
        ttl.focus({preventScroll: true});
    }, 700);
}

function goToField(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({block: 'center', behavior: 'smooth'});
    el.classList.remove('chk-flash');
    void el.offsetWidth; // restart the highlight animation
    el.classList.add('chk-flash');
    el.focus({preventScroll: true});
}

function fillSample(i) {
    const c = referralChecks()[i];
    const el = document.getElementById(c.field);
    if (!el) return;
    el.value = c.sample;
    el.classList.remove('chk-flash');
    void el.offsetWidth;
    el.classList.add('chk-flash');
    renderChecks();
}

// Re-run the check live while the clinician fixes fields.
document.addEventListener('input', e => {
    if (!['emrReason', 'emrClinical'].includes(e.target.id)) return;
    if (document.getElementById('vCheck').classList.contains('active')) renderChecks();
});
document.addEventListener('change', e => {
    if (e.target.id !== 'emrSpec') return;
    if (document.getElementById('vCheck').classList.contains('active')) renderChecks();
});

// ── CONFIRM BEFORE SENDING ──────────────────────────────────────
let _confirmSpecialist = null;
let _confirmFrom = 'vResults';

function showConfirm(s, from) {
    _confirmSpecialist = s;
    _confirmFrom = from || 'vResults';
    const sub = (s.specialty ? s.specialty.split(':')[0] : s.category) || s.category || '';
    const urgency = (document.getElementById('emrUrgency') || {}).value || 'Non-Urgent';
    const reason = ((document.getElementById('emrReason') || {}).value || '').trim();
    const phone = demoPatientPhone();
    const rows = [
        ['To', s.name + '<br><span class="cfm-muted">' + sub + '</span>'],
        ['Sent by', s.fax ? 'Fax to ' + s.fax : (s.phone ? 'Phone ' + s.phone : 'See directory')],
        ['Patient', 'Tyler Michaels, M 46'],
        ['Urgency', urgency],
        ['Reason', reason.length > 90 ? reason.slice(0, 90).trim() + '…' : reason || 'Not entered'],
        ['Patient update', phone ? 'Text to ' + phone + ' once sent' : 'No phone on file']
    ];
    document.getElementById('cfmList').innerHTML = rows
        .map(([k, v]) => '<div class="cfm-row"><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('');
    const btn = document.getElementById('cfmSend');
    btn.disabled = false;
    btn.textContent = 'Send referral';
    setSteps(3);
    showView('vConfirm');
    document.getElementById('cfmTtl').focus({preventScroll: true});
}

function sendConfirmed() {
    const btn = document.getElementById('cfmSend');
    if (btn.disabled || !_confirmSpecialist) return;
    btn.disabled = true;
    btn.textContent = 'Sending…';
    selectDocFromDir(_confirmSpecialist);
}

function backToMatches() {
    setSteps(2);
    showView(_confirmFrom);
}

function selectDoc(evt, name, sub, wait, dist, fax) {
    if (evt && evt.stopPropagation) evt.stopPropagation();
    setSteps(4);
    document.getElementById("sentSub").innerHTML = "Referral submitted to <strong>" + name + "</strong><br>EMR updated · Patient notification sent";
    document.getElementById("smsTxt").innerHTML = "<strong>Find My Doctor</strong><br>A referral has been submitted on your behalf to:<br><strong>" + name + " — " + sub + "</strong><br>Vancouver, BC<br>Estimated wait: " + wait + "<br>Enquiries: " + fax;
    showView("vSent");
}

function doManual() {
    const c = document.getElementById("afCard");
    c.style.display = "none";
    setTimeout(() => {
        const input = document.getElementById('mInp');

        const container = document.getElementById('vManual');
        if (!container) return;

        const cardsDiv = container.querySelector('.af-card');
        if (!cardsDiv) return;

        const searchedName = input ? input.value.trim() : '';
        const matches = findMatchesByName(searchedName);
        _lastManualMatches = matches; // Store matches for potential later use (e.g., selection)

        if (matches && matches.length > 0) {
            cardsDiv.innerHTML = matches.map((s, i) => {
                const isBest = i === 0;
                const subSpec = (s.specialty ? s.specialty.split(':')[0] : s.category) || s.category;

                return `<div class="spec-card${isBest ? ' best' : ''}">
            ${isBest ? '<div class="best-badge spec-rec">Recommended</div>' : ''}
            <div class="scard-name spec-name">${s.name}</div>
            <div class="scard-sub spec-sub">${subSpec}</div>
            ${reasonsHtml(s, false, (document.getElementById('emrReason') || {}).value)}
            <button style="margin-bottom: 1rem" class="sel-btn ${isBest ? 'sel-best' : 'sel-std'}" onclick="selectDocFromManual(${i})">Review referral</button>
          </div>`;
            }).join('');

        } else {
            // Show no match message
            cardsDiv.innerHTML = '<div style="padding:1rem;text-align:center;font-size:0.8rem;color:var(--muted);">No specialists found in the BC directory for this specialty. See AI search below ...</div>' +
                `<div class="spec-card best">
            <div class="best-badge spec-rec">From directory search</div>
            <div class="scard-name spec-name">Dr. Sarah Kim</div>
            <div class="scard-sub spec-sub">dermatology</div>
            <div class="scard-meta spec-meta">
              <span class="cg">⏱ Wait time not listed</span>
              <span class="'cg'">📍Vancouver</span>
              <span class="cm">📞 778-883-2696</span>
            </div>
            <div style="font-size:0.62rem;color:var(--muted);margin-top:0.25rem;">🕐 Mon-Fri 8:00 AM-5:00 PM</div>
          </div>`;
        }

        c.style.display = "block";

    }, 900);
}

function resetExt() {
    setSteps(1);
    showView("vIdle");
    document.getElementById("fabBadge").style.display = "flex";
}

setSteps(1);


// ═══════════════════════════════════════════════════════════════
//  FIND MY DOCTOR — BC Specialist Directory + Matching Engine
// ═══════════════════════════════════════════════════════════════

const BC_SPECIALISTS = [
    {
        id: 0,
        name: "Dr. Helen Heydari",
        specialty: "Family Physician",
        category: "Acupuncture",
        msp: "59568",
        address: "1722 Davie Street, Vancouver, BC, V6G 1W2",
        city: "Vancouver",
        phone: "604-428-7611",
        fax: "604-428-7612",
        hours: "Mon-Fri 8:30 AM-4:00 PM",
        wait: "",
        accepts: "Pain management (acupuncture, botulinum toxin for chronic migraine, trigger point injections); Skin conditions (cosmetic botulinum toxin)",
        interested: "Trigger point injections for non-opioid control of chronic pain",
        does_not: "Primary care maternity, mental health",
        virtual: true
    },
    {
        id: 1,
        name: "Dr. Toyin Adeyemo",
        specialty: "Psychiatry: Adult & Geriatric",
        category: "ADHD Psychiatry",
        msp: "66478",
        address: "235 Lansdowne Street, Kamloops, BC, V2C 1X8",
        city: "Kamloops",
        phone: "778-618-2091",
        fax: "778-309-6391",
        hours: "Thursday 9:00 AM-6:00 PM (lunch 12-1)",
        wait: "",
        accepts: "Psychiatry (Adult) - anxiety, bipolar, depression, early psychosis, eating disorders, OCD, panic, personality disorder, phobia, PTSD, reproductive psychiatry, sleep disorders, somatic symptom disorder; Geriatric psychiatry",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 2,
        name: "Dr. Fidel Vila-Rodriguez",
        specialty: "Psychiatry: Adult",
        category: "ADHD Psychiatry",
        msp: "64980",
        address: "#228, 2155 Allison Road, Vancouver, BC, V6T 1T5",
        city: "Vancouver",
        phone: "604-222-2273",
        fax: "604-827-0530",
        hours: "Mon-Fri 8:00 AM-5:00 PM",
        wait: "",
        accepts: "Bipolar, Depression-adult, Early psychosis, Psychosis, TMS",
        interested: "Depression, bipolar disorder, psychosis",
        does_not: "",
        virtual: true
    },
    {
        id: 3,
        name: "Dr. Negar Bayat",
        specialty: "Psychiatry: Adult",
        category: "ADHD Psychiatry",
        msp: "59239",
        address: "100 - 3rd Street E, North Vancouver, BC, V7M 3N1",
        city: "North Vancouver",
        phone: "778-234-0541",
        fax: "778-234-0542",
        hours: "Mon-Tue 9:00 AM-4:00 PM (lunch 12-1)",
        wait: "",
        accepts: "Adult ADHD assessment, concurrent disorders, WorkSafeBC consultation in psychiatry",
        interested: "",
        does_not: "Bipolar/psychotic disorders, acute suicidal patients *Also cross-listed here: Dr. \"Venu Reddy\" Venugopal Karapareddy (see Addiction Medicine for full ",
        virtual: true
    },
    {
        id: 4,
        name: "Dr. George Luciuk",
        specialty: "Allergy & Immunology",
        category: "Allergist",
        msp: "06646",
        address: "#850, 6091 Gilbert Road, Richmond, BC, V7C 5L9",
        city: "Richmond",
        phone: "604-270-7801",
        fax: "604-270-3283",
        hours: "Mon-Wed 8:00 AM-3:00 PM; Thu 7:00 AM-2:00 PM; Fri 6:30",
        wait: "2-4 months (non-urgent)",
        accepts: "Pediatric allergy (testing, in-office), Allergy testing, Asthma, Consultations in-office, Desensitization (sub-q/sublingual immunotherapy adult), Immunology adult/pediatric",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 5,
        name: "Dr. Seung Kim",
        specialty: "Allergy & Immunology",
        category: "Allergist",
        msp: "26435",
        address: "#600, 4980 Kingsway, Burnaby, BC, V5H 4K7",
        city: "Burnaby",
        phone: "604-433-0545",
        fax: "604-435-5550",
        hours: "Mon-Fri 9:00 AM-4:00 PM (lunch 12-1)",
        wait: "4-6 months (non-urgent)",
        accepts: "Pediatric allergy (no penicillin testing), Allergy testing, Asthma, Consultations, Desensitization, Immunology-adult",
        interested: "Immunotherapy, atopic dermatitis, asthma, clinical immunology",
        does_not: "Penicillin allergy testing",
        virtual: true
    },
    {
        id: 6,
        name: "Dr. Michael Pezim (Pezim Clinic)",
        specialty: "General Surgery",
        category: "Anal Dysplasia",
        msp: "05856",
        address: "#909, 750 W Broadway, Vancouver, BC, V5Z 1H8",
        city: "Vancouver",
        phone: "604-730-5810",
        fax: "604-730-5820",
        hours: "Mon-Wed 7:30 AM-4:30 PM",
        wait: "",
        accepts: "Anal diseases (fissures, neoplasms, hemorrhoid surgery), GI cancer (anal/rectal/colon), Sigmoidoscopy (rigid)",
        interested: "Expedited lower GI & anorectal disorders/cancers, hemorrhoids/fissures/fistulas, cosmetic anal surgery/tag removal, botulinum for anal fissure",
        does_not: "Anal warts (refer to STI Clinic), fecal incontinence, pilonidal sinus",
        virtual: true
    },
    {
        id: 7,
        name: "Dr. Gregory Polyakov",
        specialty: "General Surgery",
        category: "Anal Dysplasia",
        msp: "25467",
        address: "#503, 1750 E 10th Avenue, Vancouver, BC, V5N 5K4",
        city: "Vancouver",
        phone: "604-707-9171",
        fax: "604-707-9181",
        hours: "Mon-Fri 7:00 AM-7:00 PM; Sat 8:00 AM-2:30 PM",
        wait: "2-4 months (non-urgent)",
        accepts: "Abdominal, Anal, Breast (cancer/lump), Colonoscopy, General surgery, Ganglionectomy, Gastroscopy, Gynecomastia, Hepatobiliary, Laparoscopic surgery, Hernia repair, Pilonidal sinus, Sigmoidoscopy, Skin excisions/biopsy, Temporal artery biopsy, Thyroid surgery, Varicose vein surgery",
        interested: "Complex cases, hernias, hepatobiliary, endoscopies, lymph node biopsies",
        does_not: "Anal warts, patients under 17 **6. Anatomical Pathology** **Dr. Alvin Ip** *- Pain Medicine, PM&R, Sports Medicine, WorkSafeBC, MSP #36925* Accepting ",
        virtual: true
    },
    {
        id: 8,
        name: "Dr. Eitan Prisman",
        specialty: "ENT / Otolaryngology",
        category: "Audiology",
        msp: "68345",
        address: "2775 Laurel Street, Vancouver, BC, V5Z 1M9",
        city: "Vancouver",
        phone: "604-875-4126",
        fax: "604-875-4221",
        hours: "Mon-Fri 8:00 AM-3:00 PM (lunch 12-1); Closed",
        wait: "",
        accepts: "",
        interested: "Thyroid/parathyroid disease, cutaneous cancer, H&N cancer, laryngeal/tongue/thyroid cancer, facial nerve paralysis",
        does_not: "Eagle syndrome, sinus/nasal, epistaxis, deviated septum/sleep apnea, ears/tinnitus, hearing loss, vertigo, headaches",
        virtual: true
    },
    {
        id: 9,
        name: "Dr. Hardeep Mahal",
        specialty: "Cardiology",
        category: "Cardiology",
        msp: "60557",
        address: "#400, 1133 Lonsdale Avenue, North Vancouver, BC, V7M 2H4",
        city: "North Vancouver",
        phone: "604-980-1031",
        fax: "604-980-1032",
        hours: "Mon-Fri 8:30 AM-4:00 PM (lunch 12-1:30)",
        wait: "",
        accepts: "Ambulatory BP monitoring, Angina, Arrhythmia (AFib, hereditary), Cardiac event monitor, Cardiac stress test, Cardiomyopathy, Consultations (hospital/office), CAD, Dyslipidemia, ECG, Heart failure, Holter monitor, Hypertension, MI, Nutrition counselling, Obstetrical cardiology, Pacemaker device check",
        interested: "Ethnic heart disease, heart failure, sports cardiology, high risk occupational screening",
        does_not: "",
        virtual: true
    },
    {
        id: 10,
        name: "Dr. Eli Rosenberg",
        specialty: "Cardiology",
        category: "Cardiology",
        msp: "66533",
        address: "#1108, 777 W Broadway, Vancouver, BC, V5Z 4J7",
        city: "Vancouver",
        phone: "604-736-6441",
        fax: "604-736-6442",
        hours: "Mon-Fri 7:30 AM-3:30 PM (lunch 11-12)",
        wait: "",
        accepts: "Angina, Anticoagulation/thromboembolic (adult), Arrhythmia (AFib, EP, hereditary), Cancer cardio-oncology, Cardiac amyloidosis, Cardiomyopathy, Chest pain, CAD, Dyslipidemia, ECG, Heart failure, Hypertension, MI, Obstetrical cardiology, Sarcoidosis, Syncope, Valvular heart disease",
        interested: "Arrhythmia **9. Cardiovascular Surgery**",
        does_not: "New consultations outside of cardiac rehabilitation **Dr. Hamid Reza Bonakdar** *- Cardiology, MSP #J5949* Accepting consultative referrals; offers vi",
        virtual: true
    },
    {
        id: 11,
        name: "Dr. \"Jim\" James Abel",
        specialty: "Cardiac Surgery",
        category: "Cardiovascular Surgery",
        msp: "23252",
        address: "#4th Floor, 1081 Burrard Street, Vancouver, BC, V6Z 1Y6",
        city: "Vancouver",
        phone: "604-806-8503",
        fax: "604-806-9453",
        hours: "Mon-Fri 9:00 AM-5:00 PM",
        wait: "",
        accepts: "CABG, Cardiac surgery consultations (hospital/office), Pacemaker implant, Valvular heart disease (open heart valve surgery)",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 12,
        name: "Dr. Anson Cheung",
        specialty: "Cardiac Surgery",
        category: "Cardiovascular Surgery",
        msp: "26262",
        address: "#4th Floor, 1081 Burrard Street, Vancouver, BC, V6Z 1Y6",
        city: "Vancouver",
        phone: "604-806-8282",
        fax: "604-806-9453",
        hours: "Mon-Fri 9:00 AM-5:00 PM",
        wait: "",
        accepts: "CABG (off pump), Cardiac surgery consultations (heart transplantation, ventricular assist device, ECMO, TMVI), Transcatheter aortic valve implantation (TAVI), Valvular heart disease (open/percutaneous)",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 13,
        name: "Dr. Ross Chang",
        specialty: "Allergy & Immunology",
        category: "Clinical Immunology and Allergy",
        msp: "01424",
        address: "#600, 4980 Kingsway, Burnaby, BC, V5H 4K7",
        city: "Burnaby",
        phone: "604-433-0545",
        fax: "604-433-2846",
        hours: "Mon-Fri 9:15 AM-4:00 PM (lunch 12-1); also Saturday",
        wait: "4-6 months (non-urgent)",
        accepts: "Adverse drug reaction, Allergic conjunctivitis, Allergic rhinitis, Pediatric allergy (testing, in-office), Allergy testing (insect venom, penicillin, skin prick), Anaphylaxis, Angioedema, Asthma, Atopic dermatitis, Consultations, Desensitization (sub-q/sublingual adult), Food allergy desensitization",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 14,
        name: "Dr. Jean-Noel Mahy",
        specialty: "General Surgery",
        category: "Colorectal Surgery",
        msp: "28522",
        address: "#525, 4789 Kingsway, Burnaby, BC, V5H 0A9",
        city: "Burnaby",
        phone: "604-438-3361",
        fax: "604-438-3362",
        hours: "Mon-Fri 9:00 AM-5:00 PM (lunch 12-1)",
        wait: "",
        accepts: "Abdominal surgery, Colonoscopy (any prior colonoscopy/pathology), Colorectal (bowel/colon cancer), General surgery consultations, GI cancer, Gastroscopy (progressive dysphagia, anemia, epigastric pain, gastric intestinal metaplasia), Hepatobiliary (distal pancreatic/liver lesions not HCC/cholangio),",
        interested: "General abdominal surgery, advanced laparoscopy, liver/pancreas, GI cancer, endoscopy",
        does_not: "Thyroid, breast, lesions of neck/arm/limb, anal condyloma, prolapse/incontinence, pilonidal, constipation/IBS/dyspepsia, hidradenitis suppurativa, gas",
        virtual: true
    },
    {
        id: 15,
        name: "Dr. Bahar Bahrani",
        specialty: "Dermatology",
        category: "Dermatology",
        msp: "36952",
        address: "505 Smithe Street, Vancouver, BC, V6B 6H1",
        city: "Vancouver",
        phone: "604-336-7462",
        fax: "604-336-7463",
        hours: "Mon-Fri 8:30 AM-6:00 PM; Sat 10:00 AM-5:00 PM",
        wait: "",
        accepts: "Acne, Adult dermatology, Anal dermatology (neoplasms), Atopic dermatitis, Congenital nevi, Consultations, Contact dermatitis, Cosmetic botulinum/dermatology, Cryotherapy, Drug eruption/rash, Erythema multiforme, Genital dermatoses (vulvar lichen sclerosis), Hyperhidrosis botulinum toxin, Nail disord",
        interested: "",
        does_not: "Hair loss",
        virtual: true
    },
    {
        id: 16,
        name: "Dr. Douglas Wu",
        specialty: "Dermatology",
        category: "Dermatology",
        msp: "44689",
        address: "#40, 3195 Granville Street, Vancouver, BC, V6H 3K2",
        city: "Vancouver",
        phone: "604-632-3290",
        fax: "833-664-4711",
        hours: "Mon-Fri 8:00 AM-5:00 PM",
        wait: "",
        accepts: "Acne, Congenital nevi, Cosmetic botulinum injections, Cosmetic dermatology, Hemangiomas, Hyperhidrosis botulinum, Laser skin treatment (melasma, vascular/pigmentary birthmarks, scar revision), Pediatric dermatology (cosmetic, laser), Rosacea, Vein sclerotherapy",
        interested: "",
        does_not: "General medical dermatology, generalized rashes (eczema/psoriasis), plastic surgical (face lift, breast aug, abdominoplasty), Mohs surgery **Red Flags",
        virtual: true
    },
    {
        id: 17,
        name: "Dr. Ran Ke",
        specialty: "Family Physician",
        category: "Dietician",
        msp: "68383",
        address: "4392 Beresford Street, Burnaby, BC, V5H 2Y4",
        city: "Burnaby",
        phone: "778-379-4392",
        fax: "778-379-4391",
        hours: "Mon-Fri 9:00 AM-4:00 PM",
        wait: "",
        accepts: "Bariatric medicine/obesity (medical weight loss, nutrition counselling), Enhanced Surgical Skill (FP-ESS) lipoma, Skin conditions (acne, skin cancer), Surgical procedures minor (I&D, ingrown toenail, wedge excision, skin excisions/biopsy), Women's health family medicine (birth control, contraceptive",
        interested: "Women's health, skin conditions, minor office procedures, nutrition/lifestyle counselling, reversing chronic diseases",
        does_not: "HRT, wrist injections **Urgent:** Fax or text 778-800-5540 **22. Endocrinology & Metabolism (incl. Endocrinology)**",
        virtual: true
    },
    {
        id: 18,
        name: "Dr. Ritu Kumar",
        specialty: "Endocrinology and Internal Medicine",
        category: "Endocrinology & Metabolism (incl. Endocrinology)",
        msp: "68416",
        address: "5037 Imperial Street, Burnaby, BC, V5J 0J3",
        city: "Burnaby",
        phone: "604-421-6880",
        fax: "604-421-8997",
        hours: "Mon-Fri 9:30 AM-5:30 PM (lunch 1:00-1:30)",
        wait: "",
        accepts: "Endocrinology (bariatric/obesity, diabetes, osteoporosis, thyroid disease); Internal Medicine (anticoagulation, bariatric, cardiology, consultations, endocrinology, GI, liver, nephrology, respirology, rheumatology)",
        interested: "Global management of diabetes, hypertension, dyslipidemia, osteoporosis, CV prevention, CAD, heart failure, arrhythmia",
        does_not: "Pediatric medicine (under 18) **Dr. Jusung Hwang** *- Endocrinology and Internal Medicine, MSP #58111* Accepting consultative referrals; offers virtua",
        virtual: true
    },
    {
        id: 19,
        name: "Dr. Eugene Lee",
        specialty: "Gastroenterology",
        category: "Gastroenterology",
        msp: "33518",
        address: "#250, 6091 Gilbert Road, Richmond, BC, V7C 5L9",
        city: "Richmond",
        phone: "604-273-4447",
        fax: "604-273-4254",
        hours: "Mon-Thu 9:00 AM-4:00 PM; Fri 9:00 AM-2:00 PM",
        wait: "",
        accepts: "Abdominal pain, Anal diseases (fissures, fecal incontinence), Celiac disease, Colitis, Colonoscopy, Constipation, Consultations (hospital/office), Diarrhea (VCH), Dyspepsia, Dysphagia, Eosinophilic esophagitis, Esophageal manometry, Esophagitis, GERD (VCH), GI bleed, Gastroscopy, Hepatitis (viral he",
        interested: "Any GI issues, liver disease (outside VCH accepted), hepatitis-B",
        does_not: "Referrals from naturopath investigations",
        virtual: true
    },
    {
        id: 20,
        name: "Dr. Victor Wong",
        specialty: "Gastroenterology",
        category: "Gastroenterology",
        msp: "29308",
        address: "#250, 6091 Gilbert Road, Richmond, BC, V7C 5L9",
        city: "Richmond",
        phone: "604-273-4447",
        fax: "604-273-4254",
        hours: "Mon-Thu 9:00 AM-4:00 PM; Fri 9:00 AM-2:00 PM",
        wait: "",
        accepts: "Colonoscopy, Consultations, Gastroscopy, IBD, Liver medicine, Sigmoidoscopy (flexible)",
        interested: "",
        does_not: "Hepatitis C or ERCP, patients under 18 **Red Flags:** Bloody diarrhea/rule out UC, severe weight loss, severe/sudden anemia **25. General Surgery**",
        virtual: true
    },
    {
        id: 21,
        name: "Dr. Kathy Lee",
        specialty: "General Surgery",
        category: "General Surgery",
        msp: "65681",
        address: "4651 No. 3 Road, Richmond, BC, V6X 2C4",
        city: "Richmond",
        phone: "604-303-7633",
        fax: "604-303-7611",
        hours: "Mon & Wed 9:00 AM-5:00 PM; Tue/Thu/Fri 9:00 AM-5:00 PM",
        wait: "",
        accepts: "Consultations in-office for general surgery (keloids, cysts, small lipomas, nevi, ingrown toenail surgical care, punch biopsies, ganglion cysts, lumps and bumps), Ganglionectomy, Pilonidal sinus surgery, Surgical skin excisions/biopsy (lipoma)",
        interested: "Keloid surgical care",
        does_not: "Hemorrhoid/perianal lesions (refer proctologist), core biopsies (refer hospital radiology), other general surgery (hernias, endoscopies) **Red Flags:*",
        virtual: true
    },
    {
        id: 22,
        name: "Dr. Rushad Udwadia",
        specialty: "General Surgery",
        category: "General Surgery",
        msp: "29137",
        address: "#100, 120 W 16th Street, North Vancouver, BC, V7M 3N6",
        city: "North Vancouver",
        phone: "604-985-3330",
        fax: "604-985-3316",
        hours: "Mon-Fri 9:00 AM-5:00 PM; Sat 9:00 AM-1:30 PM",
        wait: "",
        accepts: "Vein sclerotherapy (phlebectomy, ultrasound sclerotherapy)",
        interested: "Venous diseases, leg swelling/pain/cramps, restless legs, varicose/spider veins, functional and cosmetic disorders",
        does_not: "General surgery consultations **26. Genetics** **Early Pregnancy Assessment Clinic (EPAC)** *- BC Women's Hospital and Health Centre* Genetics, OB/GYN",
        virtual: true
    },
    {
        id: 23,
        name: "Dr. Keeva Lupton",
        specialty: "Geriatric Medicine",
        category: "Geriatric Medicine (incl. Geriatrics)",
        msp: "30881",
        address: "#9B, 1081 Burrard Street, Vancouver, BC, V6Z 1Y6",
        city: "Vancouver",
        phone: "604-806-8029",
        fax: "604-806-8390",
        hours: "Mon-Fri 9:00 AM-4:00 PM (lunch 12-1)",
        wait: "",
        accepts: "Anxiety-geriatric, Caregiver stress, Consultations (hospital/office), Delirium, Dementia/Alzheimers, Depression-geriatric, Failure to thrive-geriatric, Falls, Frailty, Geriatric assessments, Osteoarthritis, Osteoporosis, Polypharmacy",
        interested: "",
        does_not: "Capacity assessments, MAiD assessments **28. Gynecology**",
        virtual: true
    },
    {
        id: 24,
        name: "Dr. Cornel Smith",
        specialty: "Obstetrics / Gynecology",
        category: "Gynecology",
        msp: "68790",
        address: "#201, 3815 Sunset Street, Burnaby, BC, V5G 1T4",
        city: "Burnaby",
        phone: "236-521-7252",
        fax: "236-521-7253",
        hours: "Tue & Fri 9:30 AM-12:00 PM; Wed & Thu 9:30 AM-3:30 PM",
        wait: "",
        accepts: "Abnormal uterine bleeding, Cervix (cervical polyp), Non-surgical gynecology, Contraceptive implant, Endometrial sample, Endometriosis, IUD insertion, Infertility, Menopause (HRT/counselling), Osteoporosis, Ovary, PCOS, Urinary incontinence-female, Vagina (mass/lesion, vaginismus, vaginitis), Vulva (",
        interested: "",
        does_not: "Prenatal care, surgical consults, prolapse/incontinence, patients under 18 **Red Flags:** PMB, severe bleeding/pain, suspected cancer",
        virtual: true
    },
    {
        id: 25,
        name: "Dr. Maryse Larouche",
        specialty: "Obstetrics / Gynecology",
        category: "Gynecology",
        msp: "66857",
        address: "#3rd Floor, 1081 Burrard Street, Vancouver, BC, V6Z 1Y6",
        city: "Vancouver",
        phone: "604-800-4224",
        fax: "604-398-8408",
        hours: "Mon-Thu 9:00 AM-12:00 PM",
        wait: "",
        accepts: "Surgical gynecology consultation, Fecal incontinence, Pelvic organ prolapse (incl. surgery), Urinary incontinence-female, Urogynecology (fellowship accreditation)",
        interested: "",
        does_not: "General gynecology, IUD insertions/removals, dysmenorrhea **Hospital Privileges:** BC Women's, St. Paul's **Dr. Olga Moukhortova-Darnall** *- Obstetri",
        virtual: true
    },
    {
        id: 26,
        name: "Dr. Tym Frank",
        specialty: "Orthopedics and WorkSafeBC",
        category: "Hand Physiotherapy",
        msp: "62866",
        address: "#202, 3825 Sunset Street, Burnaby, BC, V5G 1T4",
        city: "Burnaby",
        phone: "604-294-8209",
        fax: "604-294-8614",
        hours: "Mon-Fri 9:00 AM-3:30 PM (lunch 12-1)",
        wait: "",
        accepts: "Orthopedics (casts, consultations hospital/office, elbow - arthroplasty/arthroscopy/fractures, ganglionectomy, hand - arthroplasty/Dupuytren's/fractures/trigger finger, joint injection elbow/hand/shoulder, shoulder - AC separation/arthroplasty/arthroscopy/biceps tendon/dislocation/fractures/rotator ",
        interested: "Shoulder, elbow, wrist, hand",
        does_not: "Lower limb reconstruction **Red Flags:** Any concerning upper limb pathology **30. Hematology**",
        virtual: true
    },
    {
        id: 27,
        name: "Dr. Erica Peterson",
        specialty: "Hematology",
        category: "Hematology",
        msp: "66678",
        address: "#10th floor, 2775 Laurel Street, Vancouver, BC, V5Z 1M9",
        city: "Vancouver",
        phone: "604-875-5270",
        fax: "604-675-3883",
        hours: "Mon-Fri 8:00 AM-3:30 PM",
        wait: "",
        accepts: "Anemias and red blood cell disorders-adult (hemolytic), Anticoagulation/thromboembolic disease-adult (anticoagulant options, anticoagulation management, DVT, peri-op management, PE), Bleeding disorders/coagulopathy-adult (hemophilia-adult), Bone marrow/stem cell transplantation-adult, Consultations ",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 28,
        name: "Dr. Chantal Leger",
        specialty: "Hematology",
        category: "Hematology",
        msp: "27027",
        address: "#411, 1200 Burrard Street, Vancouver, BC, V6Z 2C7",
        city: "Vancouver",
        phone: "236-479-0498",
        fax: "236-443-2911",
        hours: "Mon-Fri 8:00 AM-5:00 PM",
        wait: "4-6 months (non-urgent)",
        accepts: "Consultations in-hospital/office for hematology, Hematological cancer",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 29,
        name: "Dr. Brian Conway",
        specialty: "Infectious Disease",
        category: "Infectious Diseases",
        msp: "24011",
        address: "#Main Floor, 1177 Hornby Street, Vancouver, BC, V6Z 2E9",
        city: "Vancouver",
        phone: "604-642-6429",
        fax: "604-642-6419",
        hours: "Mon-Fri 9:00 AM-5:00 PM",
        wait: "",
        accepts: "Consultations (infectious disease, internal medicine), HIV, Hepatitis (viral, Hep-C)",
        interested: "HIV, hepatitis, infectious diseases **Red Flags:** HIV and HCV",
        does_not: "",
        virtual: true
    },
    {
        id: 30,
        name: "Dr. John Farley",
        specialty: "Infectious Disease",
        category: "Infectious Diseases",
        msp: "06941",
        address: "1199 Main Street, Vancouver, BC, V6A 4B6",
        city: "Vancouver",
        phone: "604-687-1147",
        fax: "1-844-270-0942",
        hours: "Mon-Thu 10:00 AM-4:00 PM (lunch 12-1)",
        wait: "",
        accepts: "HIV, HIV pre-exposure prophylaxis (PrEP), Hepatitis (HBV/HCV/HIV, Hep-C), Liver fibrosis scan (Fibroscan) on-site",
        interested: "Hepatitis B, hepatitis C **Red Flags:** Any type of hepatitis **32. Internal Medicine** *Dr. Jaikaran Singh (cross-listed - see section 21 Dietician for full details)*",
        does_not: "",
        virtual: true
    },
    {
        id: 31,
        name: "Dr. Chaoran Zhang",
        specialty: "Internal Medicine",
        category: "Internal Medicine",
        msp: "30898",
        address: "#910, 943 W Broadway, Vancouver, BC, V5Z 4E1",
        city: "Vancouver",
        phone: "604-731-1123",
        fax: "604-282-6320",
        hours: "Mon-Fri 10:00 AM-4:00 PM (lunch 12-1); Open Saturday",
        wait: "",
        accepts: "Anticoagulation/thromboembolic (DVT/PE, peri-op, pulmonary embolism), Bariatric medicine/obesity (weight loss mgmt, nutrition counselling), Cardiology (arrhythmia AFib, CAD, dyslipidemia, hypertension, MI, syncope), Consultations (hospital/office), Endocrinology (diabetes, hypercalcemia, hyperparath",
        interested: "Obesity, hypertension, diabetes mellitus, dyslipidemia, peri-op medicine, weight loss NYD, cough **Urgent:** Email **33. Iron Infusion** **Rapid Access Pain Clinic - Dr Yu** *- Anesthesiology and Pain",
        does_not: "Pharmacotherapy or prescription writing **34. Massage Therapy** **Dr. Smeeta Desai-Ranchod** *- Family Physician - Pain Medicine, MSP #23413* Acceptin",
        virtual: true
    },
    {
        id: 32,
        name: "Dr. Brenda Tan",
        specialty: "Family Physician",
        category: "Midwifery",
        msp: "26217",
        address: "#2186, 3779 Sexsmith Road, Richmond, BC, V6X 3Z9",
        city: "Richmond",
        phone: "778-297-7992",
        fax: "778-297-7995",
        hours: "Mon-Fri 8:30 AM-5:00 PM (lunch 1-2); Sat 8:30 AM-1:00",
        wait: "",
        accepts: "Women's health family medicine (primary care maternity)",
        interested: "Primary care maternity - antepartum, intrapartum, postpartum",
        does_not: "",
        virtual: true
    },
    {
        id: 33,
        name: "Dr. \"Marianne\" Minju Park",
        specialty: "Nephrology",
        category: "Nephrology",
        msp: "33660",
        address: "#201, 3040 Tutt Street, Kelowna, BC, V1Y 2H5",
        city: "Kelowna",
        phone: "778-484-5111",
        fax: "250-980-3227",
        hours: "Mon-Thu 9:00 AM-4:00 PM; Closed most Fri, all",
        wait: "4-6 months (non-urgent)",
        accepts: "Consultations in-hospital/office for nephrology, Dialysis, Glomerulonephritis, Hematuria, Kidney transplant, Proteinuria (Forward Care Medical - Vancouver), Renal cystic disease, Renal failure (Forward Care Medical - Vancouver)",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 34,
        name: "Dr. Mostafa Fatehi Hassanabad",
        specialty: "Neurosurgery",
        category: "Neurosurgery",
        msp: "59030",
        address: "#8th floor, 2775 Laurel Street, Vancouver, BC, V5Z 1M9",
        city: "Vancouver",
        phone: "604-875-5540",
        fax: "604-630-7086",
        hours: "Mon-Fri 8:00 AM-4:00 PM",
        wait: "",
        accepts: "Brain cancer, Brain hemorrhage (intracerebral), Brain trauma, Consultations (hospital/office), ICBC cases, Increased intracranial pressure, Intracranial mass, WorkSafeBC consultation in neurosurgery (expedited)",
        interested: "Brain tumors, epilepsy surgery",
        does_not: "Spine surgery, peripheral nerve surgery, Chiari malformations",
        virtual: true
    },
    {
        id: 35,
        name: "Dr. Gary Redekop",
        specialty: "Neurosurgery",
        category: "Neurosurgery",
        msp: "23817",
        address: "#8115, 2775 Laurel Street, Vancouver, BC, V5Z 1M9",
        city: "Vancouver",
        phone: "604-875-5235",
        fax: "604-875-5280",
        hours: "Mon-Fri 8:00 AM-5:00 PM",
        wait: "",
        accepts: "Brain aneurysms, Brain cancer, Brain hemorrhage (intracerebral, subarachnoid), Brain trauma, Carotid surgery, Consultations (hospital/office), Hydrocephalus, Increased intracranial pressure, Intracranial mass, Trigeminal neuralgia, VP shunt",
        interested: "",
        does_not: "Spine surgery **41. Nuclear Medicine** **Medical Imaging - Burnaby Hospital (FHA)** Accepting consultative referrals Weight limits: CT 500 lbs, Fluoro",
        virtual: true
    },
    {
        id: 36,
        name: "Dr. John Tierney",
        specialty: "Obstetrics / Gynecology",
        category: "Obstetrics and Gynecology",
        msp: "67083",
        address: "#100, 145 W 15th Street, North Vancouver, BC, V7M 1R5",
        city: "North Vancouver",
        phone: "877-858-7573",
        fax: "604-998-7573",
        hours: "Mon-Fri 8:00 AM-4:00 PM",
        wait: "",
        accepts: "Abnormal uterine bleeding, Bartholin's cyst, Cervix (cervical polyp), Non-surgical gynecology, Endometrial sample, IUD insertion, Infertility, Menopause (HRT/counselling), Osteoporosis, Ovary, Pelvic organ prolapse (non-surgical, pessaries), Sexual wellness, Urinary incontinence-female, Vagina (mass",
        interested: "Abnormal uterine bleeding, menopause, contraception, non-surgical prolapse management, vulval skin conditions",
        does_not: "Termination of pregnancy, prenatal patients *Also cross-listed here: Dr. Maryse Larouche, Dr. Olga Moukhortova-Darnall (see Gynecology section 28 for ",
        virtual: true
    },
    {
        id: 37,
        name: "Dr. Heather O'Donnell",
        specialty: "Ophthalmology",
        category: "Ophthalmology (incl. Optometry)",
        msp: "68293",
        address: "#510, 1200 Burrard Street, Vancouver, BC, V6Z 2C7",
        city: "Vancouver",
        phone: "604-564-0254",
        fax: "604-428-0255",
        hours: "Mon-Fri 7:30 AM-4:00 PM (lunch 12-1)",
        wait: "",
        accepts: "Cataract surgery, Consultations (hospital/office), Cornea (corneal abrasion, corneal ulcers), Eyelid (blepharoplasty, eyelid ptosis), Glaucoma, Inflammatory eye conditions (iritis/uveitis, scleritis), Pediatric ophthalmology (must be over 8 years old), Pediatric ophthalmology procedures (must be ove",
        interested: "Comprehensive ophthalmic consultations",
        does_not: "Children under 8 years, glasses prescriptions **Red Flags:** Conditions that may compromise vision",
        virtual: true
    },
    {
        id: 38,
        name: "Dr. Suruchi Bhui",
        specialty: "Ophthalmology",
        category: "Ophthalmology (incl. Optometry)",
        msp: "59630",
        address: "#251, 8138 - 128th Street, Surrey, BC, V3W 1R1",
        city: "Surrey",
        phone: "236-598-8343",
        fax: "778-372-4272",
        hours: "Mon-Fri 7:00 AM-5:00 PM",
        wait: "",
        accepts: "General ophthalmology, Consultations in-office for ophthalmology, Retinal disease (macular degeneration, retinal surgery)",
        interested: "Diabetic eye screening, any retinal disease",
        does_not: "",
        virtual: true
    },
    {
        id: 39,
        name: "Dr. Kenneth Hughes",
        specialty: "Orthopedics",
        category: "Orthopedic Surgery (incl. Orthopedics)",
        msp: "00247",
        address: "#310, 6091 Gilbert Road, Richmond, BC, V7C 5L9",
        city: "Richmond",
        phone: "604-273-6148",
        fax: "604-284-5161",
        hours: "Mon-Fri 9:15 AM-3:45 PM (lunch 11:45 AM-1:15 PM)",
        wait: "",
        accepts: "Consultations in-office for orthopedics, Foot (bunion surgery - standing AP + lateral/oblique), Hip (arthroplasty - X-ray AP + lateral, arthroscopy), Joint aspiration, Joint injection (knee), Joint viscosupplementation-private pay, Knee (arthroplasty - X-ray standing AP + lateral skyline patella, ar",
        interested: "Hip and knee arthroplasty/osteoarthritis",
        does_not: "Backs, surgical services **Red Flags:** Urgent orthopedic question **Hospital Privileges:** Richmond Hospital, UBC Health Sciences Centre **Dr. Jillia",
        virtual: true
    },
    {
        id: 40,
        name: "Dr. Adrian Indar",
        specialty: "General Surgery",
        category: "Otolaryngology - Head and Neck Surgery",
        msp: "37539",
        address: "#2, 1877 Marine Drive, North Vancouver, BC, V7P 1V5",
        city: "North Vancouver",
        phone: "236-521-9406",
        fax: "236-521-9416",
        hours: "Mon-Fri 9:00 AM-5:00 PM",
        wait: "",
        accepts: "Surgical skin excisions or biopsy (lipoma)",
        interested: "Benign naevi, seborrhoeic keratosis, common warts (verrucae), lipomata, uncomplicated benign dermal, epidermal cysts, telangiectasias, angiomata of the skin, skin tags, fibroepithelial polyps, papillo",
        does_not: "",
        virtual: true
    },
    {
        id: 41,
        name: "Dr. Nazmudin Bhanji",
        specialty: "Pediatrics",
        category: "Paediatrics",
        msp: "00611",
        address: "7263 Fraser Street, Vancouver, BC, V5X 3V8",
        city: "Vancouver",
        phone: "604-322-1440",
        fax: "604-398-4213",
        hours: "Mon-Fri 10:00 AM-5:00 PM (lunch 1-2)",
        wait: "",
        accepts: "General pediatrics, ADHD/Attention deficit assessment-pediatric, Pediatric allergy (consultations, desensitization sub-q/sublingual immunotherapy, food allergy desensitization), Asthma-pediatric, Autism, Behaviour problems, Celiac disease-pediatric, Cerebral palsy, Congenital disease, Congenital hea",
        interested: "All pediatric issues **Dr. Wyncel Chan** *- Pediatrics, MSP #Q2090* Accepting consultative referrals; offers virtual care by video English and Tagalog spoken **VyCare Medical Clinic** **Address:** #21",
        does_not: "Concussion, disordered eating, hallucinations **Red Flags:** Newborn failure to thrive, worsening headaches with loss of balance/blurry vision/vomitin",
        virtual: true
    },
    {
        id: 42,
        name: "Dr. Hannah Piper",
        specialty: "General Surgery",
        category: "Pediatric General Surgery",
        msp: "62696",
        address: "#K0-134, 4480 Oak Street, Vancouver, BC, V6H 3N1",
        city: "Vancouver",
        phone: "604-875-2667",
        fax: "604-642-8890",
        hours: "Mon-Fri 7:30 AM-3:30 PM (lunch 12-1)",
        wait: "",
        accepts: "Pediatric general surgery (consultations hospital/office, pediatric abdominal surgery, pediatric laparoscopic hernia, pediatric liver surgery), Pilonidal sinus surgery, Splenic surgery, Stoma assessment, Venous access - port/implantable venous access device (IVAD)",
        interested: "",
        does_not: "Patients over 17 years of age **Hospital Privileges:** BC Children's Hospital **53. Pediatrics** *Dr. Nazmudin Bhanji (cross-listed from Paediatrics -",
        virtual: true
    },
    {
        id: 43,
        name: "Dr. Malcolm Kim Sing",
        specialty: "Pediatrics",
        category: "Pediatrics",
        msp: "03646",
        address: "#108, 3825 Sunset Street, Burnaby, BC, V5G 1T4",
        city: "Burnaby",
        phone: "604-433-5750",
        fax: "604-431-6228",
        hours: "Mon-Fri 9:00 AM-4:00 PM",
        wait: "",
        accepts: "ADHD assessment-pediatric, Adolescent medicine, Pediatric allergy, Behaviour problems, Child abuse/maltreatment, Congenital disease, Consultations (hospital/office), Developmental delay (language delay), Eating disorders (child/youth), Failure to thrive-pediatric, Sexual abuse **Hospital Privileges:",
        interested: "",
        does_not: "",
        virtual: true
    },
    {
        id: 44,
        name: "Dr. Joy Wee",
        specialty: "Physical Medicine & Rehabilitation",
        category: "Physical Medicine and Rehabilitation (incl. Physiotherapy)",
        msp: "25264",
        address: "#301, 1770 W 7th Avenue, Vancouver, BC, V6J 4Y6",
        city: "Vancouver",
        phone: "604-359-5494",
        fax: "604-738-1587",
        hours: "Mon-Fri 9:00 AM-5:00 PM",
        wait: "",
        accepts: "Acquired brain injury, Ankle, Aphasia, Back, Cerebral palsy, Concussion, Consultations in-office for physical medicine and rehabilitation, Elbow (epicondylitis), Foot, Hand, Hip, Interventional pain procedures (trigger point injections), Joint injection (knee, shoulder), Knee, MS, Neck, Parkinson's ",
        interested: "",
        does_not: "Prolotherapy, private-pay consults **55. Plastic Surgery**",
        virtual: true
    },
    {
        id: 45,
        name: "Dr. Daniel McKee",
        specialty: "Plastic Surgery",
        category: "Plastic Surgery",
        msp: "62281",
        address: "#104, 3965 Kingsway, Burnaby, BC, V5H 1Y8",
        city: "Burnaby",
        phone: "604-259-7660",
        fax: "800-886-3077",
        hours: "Mon-Fri 8:00 AM-4:00 PM",
        wait: "",
        accepts: "Consultations in-office for plastic surgery, Cosmetic plastic surgery (abdominoplasty, cosmetic blepharoplasty, facial, gynecologic cosmetic surgery, liposuction), Eyelid, Gender-affirming surgery (top surgery - mastectomy female-to-male), Gynecomastia (private-pay only, not covered by MSP), Skin ca",
        interested: "Cosmetic procedures - gynecomastia, breast lift, eyelid blepharoplasty, neck lift",
        does_not: "Breast cancer reconstruction, foot lesions/masses, panniculectomy, wrist pathology (SLAC, carpal bone trauma, chronic wrist), nail pathology **Hospita",
        virtual: true
    },
    {
        id: 46,
        name: "Dr. Ross Horton",
        specialty: "Plastic Surgery",
        category: "Plastic Surgery",
        msp: "07311",
        address: "#505, 4885 Kingsway, Burnaby, BC, V5H 4T2",
        city: "Burnaby",
        phone: "604-435-8483",
        fax: "604-435-8409",
        hours: "Mon-Fri 9:30 AM-4:30 PM (lunch 12-1)",
        wait: "",
        accepts: "Consultations in-office for plastic surgery, Cosmetic botulinum toxin injections, Cosmetic plastic surgery (cosmetic blepharoplasty, cosmetic laser), Eyelid (blepharoplasty, eyelid ptosis - upper eyelid blepharoplasty MSP or private pay), Gynecomastia, Hand (carpal tunnel surgery, Dupuytren's, trigg",
        interested: "Skin cancers, trigger fingers",
        does_not: "Wrist disorders, wrist ganglions, wrist pain, below the knee non-cancerous issues",
        virtual: true
    },
];

// Category → array of OSCAR specialty strings it maps to
const CATEGORY_MAP = {
    "Acupuncture": ["Acupuncture"],
    "Addiction Medicine": ["Addictions Medicine"],
    "ADHD Psychiatry": ["ADHD Psychiatry", "Psychiatry", "Neuropsychiatry"],
    "Allergist": ["Allergist", "Clinical Immunology and Allergy"],
    "Anal Dysplasia": ["Anal Dysplasia", "High Resolution Anoscopy", "Colorectal Surgery"],
    "Audiology": ["Audiology"],
    "Cardiology": ["Cardiology"],
    "Cardiovascular Surgery": ["CardioVascular Surgery"],
    "Clinical Immunology and Allergy": ["Clinical Immunology and Allergy", "Allergist"],
    "Colorectal Surgery": ["Colorectal Surgery", "Anal Dysplasia"],
    "Dermatology": ["Dermatology"],
    "Dietician": ["Dietician", "Diabetes Education"],
    "Endocrinology & Metabolism (incl. Endocrinology)": ["Endocrinology & Metabolism", "Endocrinology and Metabolism", "Diabetes Education"],
    "Gastroenterology": ["Gastroenterology"],
    "General Surgery": ["General Surgery", "Pediatric General Surgery"],
    "Geriatric Medicine (incl. Geriatrics)": ["Geriatric Medicine", "Geriatrics"],
    "Gynecology": ["Gynecology", "Obstetrics and Gynecology"],
    "Hand Physiotherapy": ["Hand Physiotherapy", "Physiotherapy", "Physical Medicine and Rehabilitation"],
    "Hematology": ["Hematology"],
    "Infectious Diseases": ["Infectious Diseases"],
    "Internal Medicine": ["Internal Medicine"],
    "Midwifery": ["Midwifery"],
    "Nephrology": ["Nephrology"],
    "Neurosurgery": ["Neurosurgery", "Neurology"],
    "Obstetrics and Gynecology": ["Obstetrics and Gynecology", "Gynecology"],
    "Ophthalmology (incl. Optometry)": ["Ophthalmology", "Optometry"],
    "Orthopedic Surgery (incl. Orthopedics)": ["Orthopedic Surgery", "Orthopedics"],
    "Otolaryngology - Head and Neck Surgery": ["Otolaryngology - Head and Neck Surgery", "Otolaryngology"],
    "Paediatrics": ["Paediatrics", "Pediatrics"],
    "Pediatric General Surgery": ["Pediatric General Surgery", "General Surgery"],
    "Pediatrics": ["Pediatrics", "Paediatrics"],
    "Physical Medicine and Rehabilitation (incl. Physiotherapy)": ["Physical Medicine and Rehabilitation", "Physiotherapy", "Rehabilitation"],
    "Plastic Surgery": ["Plastic Surgery"],
};

// Wait-time string → number of days (estimate)
function waitDays(s) {
    if (!s) return 30;
    const m = s.match(/(\d+)\s*[-–]\s*(\d+)\s*(month|week|day)/i);
    if (!m) return 30;
    const lo = parseInt(m[1]), hi = parseInt(m[2]);
    const mid = (lo + hi) / 2;
    if (/month/i.test(m[3])) return mid * 30;
    if (/week/i.test(m[3])) return mid * 7;
    return mid;
}

// City → rough distance bucket from Vancouver (lower = closer)
function cityDistanceBucket(city) {
    const c = (city || "").toLowerCase();
    if (c.includes("vancouver") && !c.includes("north") && !c.includes("west")) return 1;
    if (c.includes("burnaby") || c.includes("new westminster")) return 2;
    if (c.includes("richmond") || c.includes("north van") || c.includes("west van")) return 2;
    if (c.includes("coquitlam") || c.includes("surrey") || c.includes("delta")) return 3;
    if (c.includes("langley") || c.includes("abbotsford") || c.includes("chilliwack")) return 4;
    if (c.includes("victoria") || c.includes("nanaimo")) return 5;
    if (c.includes("kelowna") || c.includes("kamloops") || c.includes("prince")) return 6;
    return 3; // default: lower mainland
}

// ── MAIN MATCHING FUNCTION ──────────────────────────────────────
function findMatches(oscarSpecialty, reasonText) {
    const spec = (oscarSpecialty || "").toLowerCase().trim();
    const reason = (reasonText || "").toLowerCase();

    // 1. Find all specialists whose category maps to the selected OSCAR specialty
    let candidates = BC_SPECIALISTS.filter(s => {
        const cats = CATEGORY_MAP[s.category] || [s.category];
        return cats.some(c => c.toLowerCase() === spec) ||
            s.category.toLowerCase() === spec ||
            s.specialty.toLowerCase().includes(spec.split(" ")[0]) ||
            s.category.toLowerCase().includes(spec.split(" ")[0]);
    });

    // 2. If no direct match, do fuzzy: any specialist whose accepts/interested
    //    field contains any word from the specialty
    if (candidates.length === 0) {
        const words = spec.split(/\s+/).filter(w => w.length > 3);
        candidates = BC_SPECIALISTS.filter(s =>
            words.some(w =>
                s.accepts.toLowerCase().includes(w) ||
                s.interested.toLowerCase().includes(w) ||
                s.category.toLowerCase().includes(w)
            )
        );
    }

    // 3. Score each candidate
    candidates = candidates.map(s => {
        let score = 100; // base

        // Sub-specialty relevance: check if reason text matches their interests
        if (reason && s.interested) {
            const interestWords = s.interested.toLowerCase().split(/[\s,;]+/);
            const reasonWords = reason.split(/\s+/);
            const matches = reasonWords.filter(w => w.length > 3 && interestWords.some(iw => iw.includes(w) || w.includes(iw)));
            score += matches.length * 15; // big boost for sub-specialty match
        }

        // Wait time: shorter = better
        const days = waitDays(s.wait);
        score -= days * 0.5; // mild penalty for longer waits

        // Proximity: closer = better
        const dist = cityDistanceBucket(s.city);
        score -= dist * 8;

        // Virtual care bonus (accessible)
        if (s.virtual) score += 5;

        // Does not see: check if reason triggers exclusion
        if (s.does_not && reason) {
            const exclusions = s.does_not.toLowerCase();
            const reasonWords = reason.split(/\s+/);
            if (reasonWords.some(w => w.length > 3 && exclusions.includes(w))) {
                score -= 100; // likely wrong match
            }
        }

        return {...s, score: Math.round(score)};
    });

    // 4. Sort by score descending, return top 3
    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, 3);
}


// Store last matches globally for index-based selection
let _lastMatches = [];
let _lastManualMatches = [];

// Plain-language reasons for a match, built only from that specialist's record.
function matchReasons(s, reasonText) {
    const out = [];
    const generic = ['skin', 'left', 'right', 'prior', 'history', 'pending', 'specialist', 'assessment', 'criteria', 'positive', 'deferred'];
    const reasonWords = (reasonText || '').toLowerCase().split(/[^a-z]+/)
        .filter(w => w.length > 3 && !generic.includes(w));
    // Split lists on commas/semicolons, but not inside parentheses.
    const segments = str => (str || '').split(/[,;](?![^(]*\))/)
        .map(x => x.replace(/\*\*.*$/, '').trim()).filter(Boolean);
    const focus = segments(s.interested + ', ' + s.accepts)
        .filter(seg => reasonWords.some(w => seg.toLowerCase().includes(w)));
    if (focus.length) out.push({text: 'Sees: ' + focus.slice(0, 2).join(', ').toLowerCase()});
    out.push({text: s.wait ? 'Wait: ' + s.wait : 'Wait time not listed'});
    const d = cityDistanceBucket(s.city);
    out.push({text: (s.city || 'BC') + (d <= 1 ? ', same city as the clinic' : d <= 2 ? ', next to Vancouver' : '')});
    if (s.virtual) out.push({text: 'Offers virtual visits'});
    const excluded = segments(s.does_not);
    if (excluded.length) out.push({text: 'Doesn’t see: ' + excluded.slice(0, 2).join(', ').toLowerCase(), warn: true});
    return out;
}

function reasonsHtml(s, isBest, reasonText) {
    return '<div class="why"><div class="why-ttl">' + (isBest ? 'Why it’s recommended' : 'Match details') + '</div><ul>' +
        matchReasons(s, reasonText).map(r => '<li' + (r.warn ? ' class="why-warn"' : '') + '>' + r.text + '</li>').join('') +
        '</ul></div>';
}

function renderMatchCards(matches, specialty) {
    _lastMatches = matches;
    const container = document.getElementById('vResults');
    if (!container) return;

    const lbl = document.getElementById('resLbl');
    if (lbl) lbl.textContent = 'Best matches — ' + specialty + ' · BC';

    const cardsDiv = container.querySelector('.scards');
    if (!cardsDiv) return;

    if (!matches || matches.length === 0) {
        cardsDiv.innerHTML = '<div style="padding:1rem;text-align:center;font-size:0.8rem;color:var(--muted);">No specialists found in the BC directory for this specialty.<br>Try manual search below.</div>';
        return;
    }

    cardsDiv.innerHTML = matches.map((s, i) => {
        const isBest = i === 0;
        const subSpec = (s.specialty ? s.specialty.split(':')[0] : s.category) || s.category;

        return `<div class="spec-card${isBest ? ' best' : ''}">
            ${isBest ? '<div class="best-badge spec-rec">Recommended</div>' : ''}
            <div class="scard-name spec-name">${s.name}</div>
            <div class="scard-sub spec-sub">${subSpec}</div>
            ${reasonsHtml(s, isBest, (document.getElementById('emrReason') || {}).value)}
            <button class="sel-btn ${isBest ? 'sel-best' : 'sel-std'}" onclick="selectDocByIndex(${i})">Review referral</button>
          </div>`;
    }).join('');
}

function selectDocByIndex(i) {
    const s = _lastMatches[i];
    if (!s) return;
    showConfirm(s, 'vResults');
}

function selectDocFromManual(i) {
    const s = _lastManualMatches[i];
    if (!s) return;
    showConfirm(s, 'vManual');
}


// ── POPULATE OSCAR FORM FIELDS WHEN SPECIALIST SELECTED ─────────
function selectDocFromDir(s) {
    // Fill OSCAR Consultation Request form fields
    const fConsultant = document.getElementById('consultantName');
    if (fConsultant) fConsultant.value = s.name || '';
    const fPhone = document.getElementById('consultPhone');
    if (fPhone) fPhone.value = s.phone || '';
    const fFax = document.getElementById('consultFax');
    if (fFax) fFax.value = s.fax || '';
    const fAddr = document.getElementById('consultAddr');
    if (fAddr) fAddr.value = s.address || '';

    const name = s.name || 'Specialist';
    const sub = (s.specialty ? s.specialty.split(':')[0] : s.category) || s.category || '';
    const wait = s.wait || 'Wait time not listed';
    const fax = s.fax || s.phone || 'See referral';

    // Stay on step 3 while "sending"
    setSteps(3);
    // Animate ss1/ss2 if they exist
    ['ss1', 'ss2'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.className = 'ep-s';
            el.classList.add('active');
        }
    });

    setTimeout(() => {
        ['ss1', 'ss2'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.className = 'ep-s done';
        });

        const sentSub = document.getElementById('sentSub');
        if (sentSub) sentSub.innerHTML = 'Referral submitted to <strong>' + name + '</strong><br>EMR updated · Patient notification sent';

        const smsTxt = document.getElementById('smsTxt');
        if (smsTxt) smsTxt.innerHTML = '<strong>Find My Doctor</strong><br>A referral has been submitted on your behalf to:<br><strong>' + name + ' — ' + sub + '</strong><br>' + (s.address || 'Vancouver, BC') + '<br>Estimated wait: ' + wait + '<br>Enquiries: ' + fax;

        setSteps(4);
        showView('vSent');
        // The admin, doctor and specialist views and the patient's phone (portal.js) pick the referral up here.
        document.dispatchEvent(new CustomEvent('fmd:referral-sent', {
            detail: {specialist: s, alternates: (_confirmFrom === 'vManual' ? _lastManualMatches : _lastMatches) || []}
        }));
    }, 1400);
}

// ── OVERRIDE runMatch TO USE REAL DATA ──────────────────────────
function runMatch() {
    const specEl = document.getElementById('emrSpec');
    const reasonEl = document.getElementById('emrReason');
    const sp = specEl ? specEl.value : 'Dermatology';
    const reason = reasonEl ? reasonEl.value : '';

    const subLbl = document.getElementById('matchSub');
    if (subLbl) subLbl.textContent = 'Searching BC directory for: ' + sp + '…';

    setSteps(2);
    showView('vMatch');

    setTimeout(() => {
        const matches = findMatches(sp, reason);
        showView('vResults');
        renderMatchCards(matches, sp);
    }, 2200);
}

// ── FIND MATCHES BY NAME FUNCTION ──────────────────────────────────────
function findMatchesByName(searchedName) {
    const name = (searchedName || "").toLowerCase().trim();
    const candidates = BC_SPECIALISTS.filter(s => s.name.toLowerCase().includes(name));
    return candidates.length > 0 ? candidates : false;
}

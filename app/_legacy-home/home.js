(() => {
  const CLINIC_WA = '910000000000';
  const VIDEO_URL = '/assets/hero-scrub.mp4';
  const VIDEO_BYTES = 5114868;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (p, e0, e1) => { const t = clamp((p - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const rng = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
  $('#yr').textContent = new Date().getFullYear();

  const env = $('#env'); const r0 = rng(7);
  for (let i = 0; i < 14; i++) {
    const b = document.createElement('i'); b.className = 'bub';
    const s = 3 + r0() * 7;
    b.style.cssText = `left:${r0()*100}%;width:${s}px;height:${s}px;animation-duration:${38 + r0()*40}s;animation-delay:${-r0()*70}s`;
    env.appendChild(b);
  }

  $$('.split').forEach(el => {
    const text = el.textContent.trim(); const r = rng(+el.dataset.seed || 1);
    const em = el.dataset.em; const words = text.split(' ');
    el.textContent = '';
    const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = text; el.appendChild(sr);
    const vis = document.createElement('span'); vis.setAttribute('aria-hidden', 'true');
    words.forEach((w, i) => {
      const ws = document.createElement('span'); ws.className = 'w' + (em && w.startsWith(em) ? ' em' : '');
      ws.style.setProperty('--th', (i / words.length * .5 + r() * .06).toFixed(3));
      ws.style.setProperty('--jx', (i < words.length / 2 ? 46 : -46) + 'px');
      ws.textContent = w; vis.appendChild(ws);
      if (i < words.length - 1) vis.appendChild(document.createTextNode(' '));
    });
    el.appendChild(vis);
  });

  const nav = $('#nav');
  const navIO = new IntersectionObserver(([e]) => nav.classList.toggle('solid', !e.isIntersecting), { rootMargin: '-80px 0px 0px 0px' });
  navIO.observe($('#top'));

  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); io.unobserve(e.target);
    setTimeout(() => e.target.classList.add('done'), 1600);
  }), { threshold: .18 });
  $$('.rv, .ripple').forEach(el => io.observe(el));

  const idleIO = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('idle', !e.isIntersecting)));
  $$('.kids, .cue, #env').forEach(el => idleIO.observe(el));
  document.addEventListener('visibilitychange', () => document.body.classList.toggle('paused', document.hidden));

  const hero = $('#hero'), stage = $('#stage'), video = $('#vid'), ring = $('#ring'), poster = $('#poster'), cue = $('#cue');
  const bands = $$('.band').map((el, i, all) => {
    const [a, b] = el.dataset.range.split(',').map(Number);
    return { el, a, b, first: i === 0, last: i === all.length - 1, ramp: +el.dataset.ramp || 0, op: -1, k: -1, live: null };
  });
  let target = 0, shown = 0, rafId = null, lastTick = 0, heroOnScreen = true, scrubOn = false, inited = false;
  let loadK = 0, loadStart = 0, cueGone = false;

  const heroProgress = () => {
    const range = hero.offsetHeight - innerHeight;
    return range > 0 ? clamp(-hero.getBoundingClientRect().top / range, 0, 1) : 0;
  };

  let seekBusy = false, pendingTime = null;
  function requestSeek(t) {
    if (!video.duration) return;
    if (seekBusy) { pendingTime = t; return; }
    if (Math.abs(video.currentTime - t) < 0.001) return;
    seekBusy = true; video.currentTime = t;
  }
  video.addEventListener('seeked', () => {
    seekBusy = false;
    if (pendingTime !== null) { const t = pendingTime; pendingTime = null; requestSeek(t); }
  });
  video.addEventListener('error', () => { seekBusy = false; pendingTime = null; failVideo(); });

  function updateCaptions(p) {
    for (const B of bands) {
      const f = Math.min(0.02, (B.b - B.a) / 3);
      let op = (B.first ? 1 : smooth(p, B.a - f, B.a + f)) * (B.last ? 1 : 1 - smooth(p, B.b - f, B.b + f));
      if (B.first && p > B.b + f) op = 0;
      if (B.last && p < B.a - f) op = 0;
      let k = clamp((p - B.a) / (B.ramp || Math.min(0.025, (B.b - B.a) * 0.35)), 0, 1);
      if (B.first) k = Math.max(k > 0 ? 1 : 0, loadK);
      op = Math.round(op * 1000) / 1000;
      if (Math.abs(op - B.op) > 0.002) { B.op = op; B.el.style.opacity = op; }
      if (Math.abs(k - B.k) > 0.008 || (k === 1 && B.k !== 1) || (k === 0 && B.k !== 0)) { B.k = k; B.el.style.setProperty('--k', k.toFixed(3)); }
      const live = op > 0.5;
      if (live !== B.live) { B.live = live; B.el.classList.toggle('live', live); }
    }
  }

  function tick(now) {
    const dt = Math.min(100, now - (lastTick || now)); lastTick = now;
    if (loadK < 1) { if (!loadStart) loadStart = now; const t = clamp((now - loadStart) / 1300, 0, 1); loadK = 1 - Math.pow(1 - t, 3); }
    shown += (target - shown) * (1 - Math.pow(1 - 0.16, dt / 16.667));
    const settled = Math.abs(target - shown) < 0.0005;
    if (settled) shown = target;
    requestSeek(shown * (video.duration || 0));
    updateCaptions(shown);
    if (settled && loadK >= 1) { rafId = null; lastTick = 0; }
    else rafId = requestAnimationFrame(tick);
  }
  function kick() { if (rafId === null && heroOnScreen && scrubOn) rafId = requestAnimationFrame(tick); }
  function onScroll() {
    target = heroProgress();
    if (!cueGone && target > 0.03) { cueGone = true; cue.classList.add('gone'); }
    kick();
  }
  new IntersectionObserver(([e]) => { heroOnScreen = e.isIntersecting; if (heroOnScreen) kick(); }).observe(hero);

  function failVideo() { stage.classList.add('video-failed'); ring.style.display = 'none'; }

  async function loadHeroBlob() {
    const ctrl = new AbortController();
    let watchdog = setTimeout(() => ctrl.abort(), 20000);
    const res = await fetch(VIDEO_URL, { priority: 'low', signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error('video ' + res.status);
    const total = Number(res.headers.get('Content-Length')) || VIDEO_BYTES;
    const reader = res.body.getReader(); const chunks = []; let got = 0, lastRing = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(watchdog); watchdog = setTimeout(() => ctrl.abort(), 20000);
      chunks.push(value); got += value.length;
      const frac = Math.min(1, got / total), now = performance.now();
      if (now - lastRing > 100 || frac === 1) { lastRing = now; ring.style.setProperty('--ld', Math.round(126 * (1 - frac))); }
    }
    clearTimeout(watchdog);
    ring.style.setProperty('--ld', 0);
    video.src = URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' }));
    video.load();
    video.addEventListener('canplay', () => {
      requestSeek(heroProgress() * video.duration);
      stage.classList.add('video-ready');
    }, { once: true });
  }

  function initHeroOnce() {
    if (inited) return; inited = true;
    poster.style.backgroundImage = "url('/assets/hero-poster.jpg')";
    let started = false;
    const start = () => { if (started) return; started = true; loadHeroBlob().catch(failVideo); };
    const img = new Image(); img.onload = start; img.onerror = start; img.src = '/assets/hero-poster.jpg';
    setTimeout(start, 4000);
  }

  const GATES = [
    '(max-width: 720px)',
    '(orientation: portrait) and (max-width: 1024px)',
    '(orientation: portrait) and (pointer: coarse)',
    '(orientation: landscape) and (pointer: coarse) and (max-height: 560px)',
    '(prefers-reduced-motion: reduce)'
  ];
  function enableScrub() {
    if (scrubOn) return; scrubOn = true;
    initHeroOnce();
    addEventListener('scroll', onScroll, { passive: true });
    bands.forEach(b => { b.op = -1; b.k = -1; b.live = null; });
    unpinFinalStates();
    target = shown = heroProgress();
    updateCaptions(shown);
    onScroll(); kick();
  }
  function disableScrub() {
    if (!scrubOn) return; scrubOn = false;
    removeEventListener('scroll', onScroll);
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  }
  function applyHeroMode() { if (GATES.some(q => matchMedia(q).matches)) disableScrub(); else enableScrub(); }
  const MQLS = GATES.map(q => matchMedia(q));
  MQLS.forEach(m => m.addEventListener('change', applyHeroMode));

  const sec = $('#breathe'), hold = $('#hold'), hint = $('#hold-hint');
  let hp = 0, holding = false, hRaf = null, hLast = 0, lastHp = -1, done = false;
  const HOLD_MS = 2600;
  function hTick(now) {
    const dt = Math.min(64, now - (hLast || now)); hLast = now;
    if (holding && !done) hp = Math.min(1, hp + dt / HOLD_MS);
    else if (!done) hp = Math.max(0, hp - dt / 900 * Math.max(.25, hp));
    if (Math.abs(hp - lastHp) > 0.004) { lastHp = hp; sec.style.setProperty('--hp', hp.toFixed(3)); }
    if (hp >= 1 && !done) finishBreath();
    if ((holding && !done) || (!done && hp > 0)) hRaf = requestAnimationFrame(hTick);
    else { hRaf = null; hLast = 0; }
  }
  function finishBreath() { done = true; hp = 1; sec.style.setProperty('--hp', 1); sec.classList.add('done'); hint.textContent = 'Well done'; holding = false; }
  function startHold(e) {
    if (e) e.preventDefault();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finishBreath(); return; }
    holding = true; if (!hRaf) hRaf = requestAnimationFrame(hTick);
  }
  function endHold() { holding = false; if (!hRaf && hp > 0 && !done) hRaf = requestAnimationFrame(hTick); }
  hold.addEventListener('pointerdown', e => { try { hold.setPointerCapture(e.pointerId); } catch (_) {} startHold(e); });
  hold.addEventListener('pointerup', endHold);
  hold.addEventListener('pointercancel', endHold);
  hold.addEventListener('lostpointercapture', endHold);
  hold.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(e); });
  hold.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') endHold(); });
  hold.addEventListener('contextmenu', e => e.preventDefault());

  const pinned = [];
  function pinToFinalStates() {
    $$('.rv, .ripple').forEach(el => { if (!el.classList.contains('in')) { el.classList.add('in', 'done'); pinned.push(el); } });
    if (!done) { finishBreath(); pinned.push(sec); }
  }
  function unpinFinalStates() {
    while (pinned.length) {
      const el = pinned.pop();
      if (el === sec) { done = false; hp = 0; sec.classList.remove('done'); sec.style.setProperty('--hp', 0); hint.textContent = 'Press and hold'; }
      else { el.classList.remove('in', 'done'); io.observe(el); }
    }
  }
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  RM.addEventListener('change', e => { if (e.matches) pinToFinalStates(); });
  if (RM.matches) pinToFinalStates();
  applyHeroMode();

  const form = $('#form');
  const min = new Date(); form.day.min = min.toISOString().slice(0, 10);
  // Online booking is not live: save the request as a lead, toast "coming soon", keep WhatsApp as the fallback.
  const SOON_BOOKING = 'Online booking is coming soon. For now, call or WhatsApp us and we will fix a time.'; // lib/coming-soon.ts SOON.booking
  const okEl = $('#ok');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const bad = [...form.querySelectorAll('[required]')].find(i => !i.value.trim());
    if (bad) { bad.focus(); bad.reportValidity?.(); return; }
    const d = Object.fromEntries(new FormData(form));
    const msg = `Hello Siri Dental, I'd like to book a visit.\nName: ${d.name}\nPhone: ${d.phone}\nPreferred day: ${d.day}\nAbout: ${d.topic}` + (d.note ? `\nNote: ${d.note}` : '');
    let utm = {};
    try { utm = JSON.parse(sessionStorage.getItem('sd-utm') || '{}'); } catch (_) {}
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    let saved = false;
    try {
      const res = await fetch('/api/leads', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: d.name, phone: d.phone, source: 'booking_widget', service: d.topic, message: `Preferred day: ${d.day}` + (d.note ? `\n${d.note}` : ''), utm, intent: 'booking', company: d.company || '' })
      });
      saved = res.ok;
    } catch (_) {}
    btn.disabled = false;
    window.dispatchEvent(new CustomEvent('sd-toast', { detail: SOON_BOOKING }));
    const wa = document.createElement('a');
    wa.href = `https://wa.me/${CLINIC_WA}?text=${encodeURIComponent(msg)}`;
    wa.target = '_blank'; wa.rel = 'noopener'; wa.textContent = 'Message us on WhatsApp';
    okEl.textContent = saved
      ? 'Thank you, we have your request. Online booking is coming soon, so we will call you back to fix a time. In a hurry? '
      : 'We could not send your request just now. Please ';
    okEl.append(wa, '.');
    form.classList.add('sent');
    okEl.focus?.();
  });
})();
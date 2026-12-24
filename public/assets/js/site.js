// Herenkapsalon Diva — общий скрипт: шапка «Affiche» (статус по Europe/Amsterdam, AKTE-прогресс), меню, курсор «Peertje»,
// шторка страниц «Lampenrek», фирменный эффект «Aan de lampen», 8 разных переходов между секциями главной, табло green room,
// гаснущий вордмарк в футере, конфигуратор «Jouw entree», ?demo=1 (автопрогон для записи), загрузка film.js / spiegel.js.
import { MK } from '/assets/vendor/motion-kit.js';
const D = window.__D || {}, g = window.gsap, ST = window.ScrollTrigger;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, MOB = matchMedia('(max-width: 760px)').matches, FINE = matchMedia('(pointer: fine)').matches;
const Q = new URLSearchParams(location.search), DEMO = Q.has('demo');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
if (window.ScrambleTextPlugin) g.registerPlugin(window.ScrambleTextPlugin);

/* ---------- статус по времени Амстердама ---------- */
function amsNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), m: (+p.hour % 24) * 60 + +p.minute };
}
function status() {
  const { wd, m } = amsNow(), S = D.st || {};
  let txt = S.status_closed, open = false;
  if (wd < 6 && m >= 540 && m < 1080) { txt = S.status_open; open = true; }
  else if (wd < 6 && m < 540) txt = S.status_morning;
  else if (wd === 6) txt = S.status_sun;
  else if (wd === 5) txt = S.status_sat;
  $$('[data-status]').forEach(el => { el.classList.toggle('is-open', open); const s = el.querySelector('span'); if (s) s.textContent = txt; });
  $$('[data-day]').forEach(li => li.classList.toggle('today', +li.dataset.day === wd));
}
status(); setInterval(status, 60000);

/* ---------- меню ---------- */
const mbtn = $('.aff-menu'), menu = $('#menu');
function setMenu(o) { mbtn.setAttribute('aria-expanded', o); menu.hidden = !o; document.documentElement.style.overflow = o ? 'hidden' : ''; if (o) { const a = menu.querySelector('a'); a && a.focus(); } }
mbtn && mbtn.addEventListener('click', () => setMenu(mbtn.getAttribute('aria-expanded') !== 'true'));
addEventListener('keydown', e => { if (e.key === 'Escape' && mbtn && mbtn.getAttribute('aria-expanded') === 'true') { setMenu(false); mbtn.focus(); } });

/* ---------- лампочки по контуру ---------- */
function perimeter(el, step, out = 8) {
  const w = el.offsetWidth, h = el.offsetHeight, pts = [];
  const W = w + out * 2, H = h + out * 2, nx = Math.max(2, Math.round(W / step)), ny = Math.max(2, Math.round(H / step));
  for (let i = 0; i < nx; i++) pts.push([-out + W * i / nx, -out]);
  for (let i = 0; i < ny; i++) pts.push([w + out, -out + H * i / ny]);
  for (let i = 0; i < nx; i++) pts.push([w + out - W * i / nx, h + out]);
  for (let i = 0; i < ny; i++) pts.push([-out, h + out - H * i / ny]);
  return pts;
}
function bulbsAround(el, step, out) {
  let layer = el.querySelector(':scope > .bulbs-layer');
  if (!layer) { layer = document.createElement('div'); layer.className = 'bulbs-layer'; layer.setAttribute('aria-hidden', 'true'); el.appendChild(layer); }
  const lit = layer.querySelectorAll('.bulb.on').length, old = layer.children.length;
  layer.innerHTML = '';
  const bs = perimeter(el, step, out).map(([x, y]) => { const b = document.createElement('i'); b.className = 'bulb'; b.style.left = x + 'px'; b.style.top = y + 'px'; layer.appendChild(b); return b; });
  if (old && lit) { const n = Math.round(bs.length * lit / old); bs.slice(0, n).forEach(b => b.classList.add('on')); }
  return bs;
}

/* ---------- фирменный эффект «Aan de lampen» ---------- */
const style = document.createElement('style');
style.textContent = `[data-lampen].lp-pre{color:transparent!important;-webkit-text-stroke:1px rgba(184,138,62,.85)}[data-lampen].lp-pre em,[data-lampen].lp-pre .l2{opacity:0}
[data-lampen]{transition:color .6s cubic-bezier(.2,.7,.2,1),text-shadow .8s,-webkit-text-stroke-color .6s}[data-lampen] em,[data-lampen] .l2{transition:opacity .6s .25s}
[data-lampen].lp-on{text-shadow:0 0 26px rgba(255,200,97,.28)}`;
document.head.appendChild(style);
const LAMPEN = [];
function lampen(el) {
  const st = { el, bulbs: [], tl: null, on: false };
  const build = () => { st.bulbs = bulbsAround(el, MOB ? 17 : 21, MOB ? 6 : 9); };
  build(); LAMPEN.push(st);
  if (RM) { st.bulbs.forEach(b => b.classList.add('on')); return; }
  el.classList.add('lp-pre');
  st.play = () => {
    if (st.on) return; st.on = true; st.tl && st.tl.kill();
    const bs = st.bulbs, each = Math.min(.02, 1.0 / bs.length), tl = st.tl = g.timeline();
    bs.forEach((b, i) => { const t = i * each; tl.call(() => b.classList.add('on'), null, t); if (i % 5 === 0) { tl.call(() => b.classList.remove('on'), null, t + .05); tl.call(() => b.classList.add('on'), null, t + .09); } });
    tl.call(() => { el.classList.remove('lp-pre'); el.classList.add('lp-on'); }, null, Math.min(.5, bs.length * each * .45));
  };
  st.reverse = () => {
    if (!st.on) return; st.on = false; st.tl && st.tl.kill();
    const bs = st.bulbs.slice().reverse(), each = Math.min(.012, .6 / bs.length), tl = st.tl = g.timeline();
    bs.forEach((b, i) => tl.call(() => b.classList.remove('on'), null, i * each));
    tl.call(() => { el.classList.add('lp-pre'); el.classList.remove('lp-on'); }, null, .2);
  };
  if (el.hasAttribute('data-lampen-load')) addEventListener('diva:revealed', () => g.delayedCall(.25, st.play), { once: true });
  else ST.create({ trigger: el, start: 'top 82%', onEnter: st.play, onLeaveBack: st.reverse });
}

/* ---------- курсор «Peertje» ---------- */
function cursor() {
  const c = $('.peertje'); if (!c || !FINE) return;
  const x = g.quickTo(c, 'x', { duration: .25, ease: 'power3' }), y = g.quickTo(c, 'y', { duration: .25, ease: 'power3' });
  addEventListener('pointermove', e => { c.classList.add('on'); x(e.clientX); y(e.clientY); }, { passive: true });
  document.addEventListener('pointerover', e => {
    const t = e.target; c.classList.toggle('lit', !!t.closest('a,button,[data-tilt],.chip'));
    c.classList.toggle('warm', !t.closest('a,button') && !!t.closest('.pic,.film-stick,.hero-bg'));
  });
  document.addEventListener('pointerleave', () => c.classList.remove('on'));
}

/* ---------- шторка «Lampenrek» ---------- */
const LR = $('.lampenrek'), LRG = LR && $('.lr-grid', LR), LRB = LR && $('.lr-board span', LR);
const COLS = 12, ROWS = 7, cells = [];
if (LRG) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const d = document.createElement('div'); d.className = 'lr-cell'; d.appendChild(document.createElement('b')); d.dataset.c = c; d.dataset.r = r; LRG.appendChild(d); cells.push(d); }
function wave(x0, y0) { const cx = x0 / innerWidth * COLS, cy = y0 / innerHeight * ROWS; const ds = cells.map(d => Math.hypot(+d.dataset.c + .5 - cx, (+d.dataset.r + .5 - cy) * 1.2)); const mx = Math.max(...ds); return ds.map(d => d / mx); }
function lrCover(x0, y0, label, done) {
  if (!LR) return done();
  LR.classList.add('go'); LRB.textContent = label || '';
  if (RM) { LR.classList.add('fade'); g.fromTo(LR, { opacity: 0 }, { opacity: 1, duration: .2, onComplete: done }); return; }
  const w = wave(x0, y0), tl = g.timeline({ onComplete: done });
  cells.forEach((d, i) => { const t = w[i] * .38; tl.to(d, { opacity: 1, duration: .1 }, t); tl.call(() => d.classList.add('on'), null, t + .04); });
  tl.to(LRB, { opacity: 1, duration: .12 }, .3).to({}, { duration: .14 });
}
function lrReveal() {
  const ev = () => dispatchEvent(new Event('diva:revealed'));
  let st = null; try { st = JSON.parse(sessionStorage.getItem('diva-lr') || 'null'); sessionStorage.removeItem('diva-lr'); } catch (e) {}
  if (!LR || !st || DEMO) { ev(); return; }
  LR.classList.add('go'); LRB.textContent = st.l || '';
  if (RM) { LR.classList.add('fade'); g.fromTo(LR, { opacity: 1 }, { opacity: 0, duration: .2, onComplete: () => { LR.classList.remove('go', 'fade'); g.set(LR, { clearProps: 'opacity' }); ev(); } }); return; }
  cells.forEach(d => { d.style.opacity = 1; d.classList.add('on'); }); LRB.style.opacity = 1;
  const w = wave(innerWidth - st.x, innerHeight - st.y), tl = g.timeline({ delay: .22, onComplete: () => { LR.classList.remove('go'); ev(); } });
  tl.to(LRB, { opacity: 0, duration: .15 }, 0);
  cells.forEach((d, i) => { const t = .05 + w[i] * .36; tl.call(() => d.classList.remove('on'), null, t); tl.to(d, { opacity: 0, duration: .14 }, t + .04); });
}
function links() {
  $$('a[href]').forEach(a => {
    const h = a.getAttribute('href');
    if (!h || h[0] === '#' || /^(https?:|tel:|mailto:)/.test(h) || a.target) return;
    a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const u = new URL(h, location.href);
      if (u.pathname === location.pathname) { if (u.hash) return; e.preventDefault(); scrollTo(0, 0); return; }
      e.preventDefault(); setMenu && menu && !menu.hidden && setMenu(false);
      const label = a.dataset.act || '';
      try { sessionStorage.setItem('diva-lr', JSON.stringify({ x: e.clientX || innerWidth / 2, y: e.clientY || innerHeight / 2, l: label })); } catch (er) {}
      footOff();
      lrCover(e.clientX || innerWidth / 2, e.clientY || innerHeight / 2, label, () => { location.href = h; });
    });
  });
  addEventListener('pageshow', e => { if (e.persisted && LR) { LR.classList.remove('go', 'fade'); cells.forEach(d => { d.style.opacity = 0; d.classList.remove('on'); }); LRB.style.opacity = 0; } });
}

/* ---------- футер: вордмарк DIVA в лампах ---------- */
let footBulbs = [], footOff = () => {};
function finale() {
  const fw = $('.f-word'); if (!fw) return;
  const build = () => { footBulbs = bulbsAround(fw, MOB ? 16 : 24, 0); };
  build(); addEventListener('resize', () => { clearTimeout(fw._t); fw._t = setTimeout(build, 200); });
  if (RM) { footBulbs.forEach(b => b.classList.add('on')); fw.classList.add('lit'); return; }
  ST.create({ trigger: '.finale', start: 'top 85%', end: 'top 25%', scrub: true, onUpdate: s => {
    const n = Math.round(footBulbs.length * s.progress); footBulbs.forEach((b, i) => b.classList.toggle('on', i < n)); fw.classList.toggle('lit', s.progress > .6);
  } });
  footOff = () => { const r = fw.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; footBulbs.slice().reverse().forEach((b, i) => setTimeout(() => b.classList.remove('on'), i * 6)); fw.classList.remove('lit'); };
}
function frames() {
  $$('[data-frame-bulbs]').forEach(el => {
    if (el.classList.contains('f-word')) return;
    const bs = bulbsAround(el, 22, 0);
    if (el.hasAttribute('data-broken')) { bs.forEach((b, i) => b.classList.toggle('on', i % 9 !== 4)); const k = Math.floor(bs.length * .3); bs[k].classList.add('broken'); bs[k].classList.remove('on'); }
    el.__bulbs = bs;
  });
}

/* ---------- цифры, разгорающиеся Handjet wght 100→800 ---------- */
function glow() {
  $$('[data-glow]').forEach(el => {
    if (RM) { el.style.fontVariationSettings = "'wght' 700"; return; }
    const o = { w: 100 }; el.style.fontVariationSettings = "'wght' 100";
    g.to(o, { w: 760, duration: 1.6, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 88%' }, onUpdate: () => { el.style.fontVariationSettings = `'wght' ${o.w.toFixed(0)}`; el.style.textShadow = `0 0 ${(o.w / 30).toFixed(0)}px rgba(255,200,97,${(o.w / 2000).toFixed(2)})`; } });
  });
}

/* ---------- 8 переходов (r2): оверлеи на приходящей секции — без пустых экранов, под ними уже виден контент ---------- */
function ovIn(el, fn) { const sec = el.parentElement; ST.create({ trigger: sec, start: 'top bottom', end: 'top top', scrub: true, onUpdate: s => fn(s.progress), onRefresh: s => fn(s.progress) }); }
function transitions() {
  if (RM) return;
  const burst = $('.ov-burst');
  if (burst) { // 1. bulb-burst: ряд ламп бежит, вспыхивает — и открывает фильм
    const row = $('.burst-row', burst), N = MOB ? 8 : 14, bs = [];
    for (let i = 0; i < N; i++) { const b = document.createElement('i'); b.className = 'bulb'; b.style.left = (100 * (i + .5) / N) + '%'; b.style.top = '50%'; row.appendChild(b); bs.push(b); }
    const fl = $('.burst-flash', burst);
    ovIn(burst, p => { const n = Math.floor(clamp((p - .02) / .22) * N); bs.forEach((b, i) => { b.classList.toggle('on', i < n); b.style.transform = `translate(-50%,-50%) scale(${1 + clamp((p - .22) / .12) * 2})`; });
      fl.style.opacity = p < .26 ? 0 : p < .32 ? (p - .26) / .06 : 1 - clamp((p - .32) / .12); burst.style.opacity = 1 - clamp((p - .34) / .14); });
  }
  const cur = $('.ov-curtain');
  if (cur) { const v = $('.velvet', cur); // 2. curtain-drop: бархатный занавес поднимается над манифестом
    ovIn(cur, p => { v.style.transform = `translateY(${(-101 * ss3(clamp((p - .08) / .42))).toFixed(2)}%)`; }); }
  const tiles = $('.ov-tiles .tiles');
  if (tiles) { // 3. tile-flip: плитки пудры переворачиваются и открывают green room
    const C = MOB ? 5 : 10, R = MOB ? 8 : 5; tiles.style.gridTemplateColumns = `repeat(${C},1fr)`; tiles.style.gridTemplateRows = `repeat(${R},1fr)`;
    const ts = []; for (let i = 0; i < C * R; i++) { const t = document.createElement('div'); t.className = 'tile'; t.innerHTML = '<b></b><s></s>'; tiles.appendChild(t); ts.push(t); }
    ovIn(tiles.parentElement, p => ts.forEach((t, i) => { const c = i % C, r = Math.floor(i / C), d = (c / C + r / R) / 2; t.style.transform = `rotateX(${(180 * ss3(clamp((p - .05 - d * .25) / .2))).toFixed(1)}deg)`; }));
  }
  const mq = $('.ov-marquee');
  if (mq) { const pn = $('.mq-panel', mq); // 4. marquee-wipe: панель с бегущей строкой ламп уезжает вправо, открывая программу
    ovIn(mq, p => { pn.style.clipPath = `inset(0 0 0 ${(100 * clamp((p - .1) / .4)).toFixed(2)}%)`; }); }
  const iris = $('.ov-iris');
  if (iris) { const star = $('.spot span', iris); // 5. spotlight-iris: круг прожектора раскрывается в рецензии
    ovIn(iris, p => { iris.style.setProperty('--r', `${(ss3(clamp((p - .05) / .45)) * 95).toFixed(2)}vmax`); star.style.opacity = 1 - clamp((p - .1) / .2); star.style.transform = `scale(${.6 + p})`; }); }
  const tear = $('.ov-tear');
  if (tear) { const sb = $('.stub', tear); // 6. ticket-tear: корешок контрамарки отрывается и падает
    ovIn(tear, p => { const k = clamp((p - .08) / .42); sb.style.transform = `translateY(${(k * k * 120).toFixed(1)}vh) rotate(${(k * 24).toFixed(2)}deg)`; }); }
  const flip = $('.ov-flip');
  if (flip) { const fc = $('.flip-card', flip); // 7. mirror-flip: тёмная панель разворачивается ореховой стороной и тает
    ovIn(flip, p => { const k = clamp((p - .01) / .17); fc.style.transform = `rotateY(${(k * 180).toFixed(1)}deg)`; fc.style.opacity = 1 - clamp((p - .13) / .09); flip.style.visibility = p > .22 ? 'hidden' : ''; }); }   // r6: заканчивается до текста
  const dim = $('.ov-dimmer');
  if (dim) { // 8. dimmer: конец секции гаснет до Coulisse под поворот ручки — и переходит в футер
    ST.create({ trigger: dim.parentElement, start: 'bottom bottom', end: 'bottom 40%', scrub: true, onUpdate: s => { dim.style.setProperty('--rot', `${(-130 + s.progress * 260).toFixed(1)}deg`); dim.style.setProperty('--dim', clamp(s.progress * 1.2).toFixed(3)); } }); }
}
const ss3 = x => x * x * (3 - 2 * x);

/* ---------- манифест: слова загораются по одному ---------- */
function manifest() {
  const ws = $$('.man-h .w'); if (!ws.length) return;
  if (RM) { ws.forEach(w => w.classList.add('on')); return; }
  ST.create({ trigger: '.man-h', start: 'top 78%', end: 'bottom 45%', scrub: true, onUpdate: s => { const n = Math.round(s.progress * ws.length); ws.forEach((w, i) => w.classList.toggle('on', i < n)); } });
}
/* ---------- табло green room ---------- */
function board() {
  const bs = $$('.board b[data-scr]'); if (!bs.length || RM || !window.ScrambleTextPlugin) return;
  const run = () => bs.forEach((b, i) => g.to(b, { duration: .55, delay: i * .15, scrambleText: { text: b.dataset.scr, chars: 'ABCDEFGHIJKLMNOPRSTUVZ', speed: 1 } }));
  ST.create({ trigger: '.board', start: 'top 80%', once: true, onEnter: run });
}
/* ---------- шапка: прогресс ---------- */
function headerProg() {
  const hd = $('.affiche');
  const upd = () => { const h = document.documentElement.scrollHeight - innerHeight; hd.style.setProperty('--hp', h > 0 ? clamp(scrollY / h).toFixed(4) : 0); };
  addEventListener('scroll', upd, { passive: true }); upd();
  $$('[data-sec-name]').forEach(sec => ST.create({ trigger: sec, start: 'top 50%', end: 'bottom 50%', onToggle: s => { if (s.isActive && !sec.classList.contains('film')) { const nm = $('[data-hname]'); if (nm) nm.textContent = sec.dataset.secName; } } }));
  const fm = $('.film'); if (fm) { const nm = $('[data-hname]'), n0 = nm && nm.textContent; ST.create({ trigger: fm, start: 'top 60%', end: 'bottom 40%', onToggle: s => { hd.classList.toggle('no-akte', !s.isActive); } }); hd.classList.add('no-akte'); }
  addEventListener('diva:act', e => { const { i, name } = e.detail; const b = $('[data-hact]'), n = $('[data-hname]'); if (b) b.textContent = String(i + 1).padStart(2, '0'); if (n && name) n.textContent = name; });
}

/* ---------- конфигуратор «Jouw entree» ---------- */
function entree() {
  const root = $('[data-entree]'); if (!root) return;
  const tabs = $$('.en-tabs li', root), ps = $$('.en-p', root), next = $('[data-next]', root), back = $('[data-back]', root), tk = $('.en-ticket', root);
  const S = ['', '', '', ''], out = $$('[data-o]', root), inp = $('input', root);
  let step = 0;
  const now = amsNow();
  const daysBox = $('[data-days]', root), today = new Date(), opts = [];
  for (let k = 0; opts.filter(o => !o.hol).length < 6 && k < 21; k++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + k), wd = (d.getDay() + 6) % 7;
    if (wd === 6) continue; if (k === 0 && now.m >= 17 * 60 + 30) continue;
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, hol = (D.holidays || []).includes(iso);
    opts.push({ k, wd, hol, label: `${D.days_s[wd]} ${d.getDate()}/${d.getMonth() + 1}`, full: `${D.days[wd]} ${d.getDate()}-${d.getMonth() + 1}` + (k === 0 ? ` (${D.today})` : '') });
  }
  daysBox.innerHTML = opts.map(o => `<button type="button" class="chip" data-v="${o.full}" data-k="${o.k}"${o.hol ? ' disabled' : ''}>${o.label}${o.hol ? `<small class="hol">${D.hol}</small>` : ''}</button>`).join('');
  const sync = () => {
    tabs.forEach((t, i) => { t.classList.toggle('on', i === step); t.classList.toggle('done', !!S[i] && i !== step); });
    ps.forEach((p, i) => { p.hidden = i !== step; });
    out.forEach((o, i) => { o.textContent = S[i] || '—'; });
    back.style.visibility = step ? 'visible' : 'hidden';
    next.disabled = !S[step]; next.style.display = step === 3 ? 'none' : '';
    tk.classList.toggle('ready', S.every(Boolean));
    if (step === 2) { const dk = (daysBox.querySelector('[aria-pressed=true]') || {}).dataset; $$('.chips-t .chip', root).forEach(c => { const [h, m] = c.dataset.v.split(':').map(Number); c.disabled = !!(dk && dk.k === '0' && h * 60 + m <= now.m + 15); }); }
  };
  root.addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c || c.disabled) return;
    const p = c.closest('.en-p'), i = +p.dataset.p;
    $$('.chip', p).forEach(x => x.setAttribute('aria-pressed', x === c)); S[i] = c.dataset.v; if (i === 1) S[2] = ''; sync();
    if (!RM) g.fromTo(out[i], { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: .35 });
  });
  $$('.chip', root).forEach(c => c.setAttribute('aria-pressed', 'false'));
  $$('[data-days] .chip', root).forEach(c => c.setAttribute('aria-pressed', 'false'));
  let st2; inp.addEventListener('input', () => { S[3] = inp.value.trim(); sync(); clearTimeout(st2); if (MOB && S[3]) st2 = setTimeout(() => tk.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' }), 900); });
  next.addEventListener('click', () => { if (S[step] && step < 3) { step++; sync(); const f = ps[step].querySelector('button:not(:disabled),input'); f && f.focus(); } });
  back.addEventListener('click', () => { if (step) { step--; sync(); } });
  tabs.forEach((t, i) => t.addEventListener('click', () => { if (i <= step || S.slice(0, i).every(Boolean)) { step = i; sync(); } }));
  $('.en-copy', root).addEventListener('click', e => {
    const msg = D.msg.replace('{w}', S[0] || '—').replace('{d}', S[1] || '—').replace('{t}', S[2] || '—').replace('{n}', S[3] || '—');
    const b = e.currentTarget, txt = b.textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(msg) : Promise.reject()).catch(() => {}).finally(() => { b.textContent = b.dataset.copied; setTimeout(() => { b.textContent = txt; }, 1800); });
  });
  sync();
}

/* ---------- ?demo=1 — автопрогон страницы для записи видео ---------- */
function demo() {
  if (!DEMO) return;
  const len = +(Q.get('len') || 60), wait = +(Q.get('wait') || 1.2);
  const ss = x => x * x * x * (x * (x * 6 - 15) + 10);
  let t0 = null; window.__demo = { t: 0, done: false };
  const step = now => {   // r6: футер и dimmer не показываем; на /de-salon/ — до финала 3D
    if (t0 === null) t0 = now;
    const t = (now - t0) / 1000 - wait; window.__demo.t = Math.max(0, t);
    const fin = $('.finale'), sp3 = $('[data-spiegel="full"]'), Hmax = document.documentElement.scrollHeight - innerHeight, H = sp3 ? Math.min(Hmax, sp3.offsetTop + sp3.offsetHeight - innerHeight) : fin ? Math.min(Hmax, fin.offsetTop - innerHeight - 12) : Hmax, u = clamp(t / len), y = (u * .55 + ss(u) * .45) * H;   
    if (MK.lenis) MK.lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y);
    if (t < len) requestAnimationFrame(step); else window.__demo.done = true;
  };
  addEventListener('diva:ready', () => requestAnimationFrame(step), { once: true });
}

/* ---------- старт ---------- */
if (MOB) $$('[data-horizontal]').forEach(e => e.removeAttribute('data-horizontal'));
MK.init({ three: false }); window.__lenis = MK.lenis;
$$('[data-lampen]').forEach(lampen);
cursor(); links(); finale(); frames(); glow(); transitions(); manifest(); board(); headerProg(); entree(); demo();
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { LAMPEN.forEach(s => { s.bulbs = bulbsAround(s.el, MOB ? 17 : 21, MOB ? 6 : 9); if (s.on) s.bulbs.forEach(b => b.classList.add('on')); }); ST.refresh(); }, 250); });
document.fonts && document.fonts.ready.then(() => { LAMPEN.forEach(s => { s.bulbs = bulbsAround(s.el, MOB ? 17 : 21, MOB ? 6 : 9); if (s.on) s.bulbs.forEach(b => b.classList.add('on')); }); ST.refresh(); });

const film = $('.film');
if (film) import('/assets/js/film.js').then(m => m.initFilm(film, D)).catch(e => console.warn('film', e));
const sps = $$('[data-spiegel]');
if (sps.length) {
  const go = () => import('/assets/js/spiegel.js').then(m => sps.forEach(s => m.initSpiegel(s, D))).catch(e => { console.warn('spiegel', e); dispatchEvent(new Event('diva:ready')); });
  if ($('[data-spiegel="full"]')) go(); else window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 600);
}
if (!$('[data-spiegel="full"]')) addEventListener('diva:revealed', () => setTimeout(() => dispatchEvent(new Event('diva:ready')), 300), { once: true });
lrReveal();

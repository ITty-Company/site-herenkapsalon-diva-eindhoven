// Фильм «Doek op, doek valt» (08:45 → 18:00) на скролле: 7 актов. Механика — от al-yas film.js, своя подача.
// Акт = крупный план j2..j6 (k1/k7 — общий план) с наездом; переход = «широкая» часть: общий план k_i -> k_{i+1} между двумя швами «Lampenrek»
// (сетка ламп вспыхивает диагональной волной и закрывает смену кадра). Широкая часть:
//   • есть клип c_i (window.__D.film.c[i], подключается _notes/clips_plan.py QC_DONE=True) -> скраб видео H.264 all-intra;
//   • клипа нет -> покадровый crossfade k_i -> k_{i+1} (одна камера, меняется только свет = time-lapse). Ничего переделывать не нужно.
// HUD: часы, AKTE 0X/07, 7 ламп. ?fp=0..1 — стоп-кадр. reduced-motion — без наездов/зерна.
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const toM = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
// цветокор по времени суток: [rgb, alpha] soft-light
const GRADE = [['120,150,220', .22], ['255,236,200', .06], ['255,250,240', .04], ['255,240,210', .05], ['255,200,130', .12], ['255,160,80', .18], ['60,70,160', .22]];
const ZOOM = [[1.04, .5, .5], [1.32, .78, .35], [1.38, .15, .5], [1.3, .62, .7], [1.34, .3, .6], [1.05, .5, .5]];   // r2: кадрирование клипа c1..c6
const KB = [[.6, .5, .05], [.42, .58, .09], [.35, .5, .1], [.4, .62, .11], [.55, .5, .08], [.6, .62, .1], [.62, .5, .05]];

export function initFilm(sec, D) {
  const F = D.film || { k: [], c: [], ins: [] }, NK = 7, CLOCK = D.clock || [], CAPS = D.caps || [];
  const mob = matchMedia('(max-width: 760px)').matches, RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // r4: переход с клипом = 1 ед. (общий план), без клипа = короткая жёсткая склейка крупных планов под вспышкой (.3 ед.) -> общий план ≤ 1/3
  const HD = [.85, 1.3, 1.3, 1.3, 1.3, 1.3, .9], TL = Array.from({ length: NK - 1 }, (_, i) => F.c && F.c[i] ? 1 : .3), UNITS = HD.reduce((a, b) => a + b, 0) + TL.reduce((a, b) => a + b, 0);
  const cv = sec.querySelector('.film-cv'), ctx = cv.getContext('2d', { alpha: false });
  const caps = [...sec.querySelectorAll('.cap')], clock = sec.querySelector('[data-clock]'), fno = sec.querySelector('[data-fno]'), hb = [...sec.querySelectorAll('.hud-bulbs i')], hint = sec.querySelector('.film-hint');
  let dirty = true, dpr = 1, vis = true, ps = -1, TS = 0, last = performance.now(), lastAct = -1;
  const mkImg = src => { const im = new Image(); im.decoding = 'async'; im._ok = false; im.onload = () => { im._ok = true; dirty = true; }; im.src = src; return im; };
  const K = Array.from({ length: NK }, (_, i) => F.k[i] ? mkImg(mob ? F.k[i].m : F.k[i].d) : null);
  const INS = Array.from({ length: NK }, (_, i) => F.ins && F.ins[i] ? mkImg(mob ? F.ins[i].m : F.ins[i].d) : null);
  const MID = Array.from({ length: NK }, (_, i) => F.mid && F.mid[i] ? mkImg(mob ? F.mid[i].m : F.mid[i].d) : null);   // r2: средний план — вторая половина акта
  const vids = Array.from({ length: NK - 1 }, (_, i) => { const c = F.c && F.c[i]; return c ? { src: mob ? c.m : c.mp4, el: null, ok: false } : null; });
  function loadClip(i) {
    const v = vids[i]; if (!v || v.el) return;
    const el = v.el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.preload = 'auto'; el.setAttribute('muted', ''); el.setAttribute('playsinline', '');
    el.addEventListener('loadeddata', () => { v.ok = true; dirty = true; }); el.addEventListener('seeked', () => { dirty = true; }); el.addEventListener('error', () => { v.ok = false; });
    el.src = v.src; el.load();
  }
  const grain = document.createElement('canvas'); grain.width = grain.height = 160;
  { const gx = grain.getContext('2d'), id = gx.createImageData(160, 160); for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 16; } gx.putImageData(id, 0, 0); }
  let gpat = null;
  function size() { dpr = Math.min(devicePixelRatio || 1, mob ? 1.5 : 1.25); cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr); gpat = ctx.createPattern(grain, 'repeat'); dirty = true; }
  addEventListener('resize', size); size();
  let MX = 0, MY = 0, mxs = 0, mys = 0;
  if (!mob && !RM) addEventListener('pointermove', e => { MX = e.clientX / innerWidth - .5; MY = e.clientY / innerHeight - .5; }, { passive: true });
  function draw(src, sw, sh, sc, fx, fy, a) {
    if (!sw || a <= 0) return;
    const cw = cv.width, ch = cv.height, r = Math.max(cw / sw, ch / sh) * sc, dw = sw * r, dh = sh * r;
    ctx.globalAlpha = a; ctx.drawImage(src, (cw - dw) * fx - mxs * cw * .012, (ch - dh) * fy - mys * ch * .01, dw, dh); ctx.globalAlpha = 1;
  }
  function placeholder(i, a) { ctx.globalAlpha = a; const gr = ctx.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, '#2B1A3A'); gr.addColorStop(1, '#1E5640'); ctx.fillStyle = gr; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalAlpha = 1; }
  function wideStill(i, h, a) {   // общий план k_i (камера стоит; лёгкий дрейф)
    const im = K[i], d = RM ? 0 : 1;
    if (!im || !im._ok) return placeholder(i, a);
    draw(im, im.naturalWidth, im.naturalHeight, 1.03 + d * (.025 * h + .006 * Math.sin(TS * .2)), .5 + d * .01 * Math.sin(TS * .1), .5, a);
  }
  function chap(i, h, a) {         // акт: крупный план j с наездом (k1/k7 — общий план)
    const im = INS[i];
    if (!im || !im._ok) { const kb = KB[i], d = RM ? 0 : 1, k = K[i]; if (!k || !k._ok) return placeholder(i, a);
      return draw(k, k.naturalWidth, k.naturalHeight, 1.04 + d * kb[2] * h, .5 + d * (kb[0] - .5) * h * .5, .5 + d * (kb[1] - .5) * h * .3, a); }
    const kb = KB[i], d = RM ? 0 : 1, sc = (mob ? 1.02 : 1.04) + d * (kb[2] * h + .006 * Math.sin(TS * .2 + i));
    draw(im, im.naturalWidth, im.naturalHeight, sc, .5 + d * ((kb[0] - .5) * h + .01 * Math.sin(TS * .11 + i)), .5 + d * ((kb[1] - .5) * h * .6), a);
    const md = MID[i];   // r4: средний план — жёсткая склейка на h=.5 (без кроссфейда, без «призраков»)
    if (md && md._ok && h >= .5) draw(md, md.naturalWidth, md.naturalHeight, 1.06 + d * .05 * (h - .5), .5 - d * .03 * (h - .5), .5, a);
  }
  function wide(i, u) {            // широкая часть перехода: клип или crossfade кадров
    const v = vids[i];
    if (v && v.ok && v.el.readyState >= 2) {
      const dur = v.el.duration || 2.04, tt = clamp(u) * (dur - .05);
      if (Math.abs(v.el.currentTime - tt) > 1 / 48 && !v.el.seeking) v.el.currentTime = tt;
      const z = ZOOM[i] || ZOOM[0], zz = mob ? 1 : z[0] + .04 * u; draw(v.el, v.el.videoWidth, v.el.videoHeight, zz, z[1], z[2], 1); return;
    }
    const k = ss(clamp((u - .12) / .76));
    wideStill(i, u, 1); if (k > 0) wideStill(i + 1, u, k);
  }
  function seg(p) {
    let u = clamp(p) * UNITS;
    for (let i = 0; i < NK; i++) { if (u <= HD[i]) return { i, hold: true, h: u / HD[i] }; u -= HD[i]; if (i < NK - 1) { if (u <= TL[i]) return { i, hold: false, t: u / TL[i] }; u -= TL[i]; } }
    return { i: NK - 1, hold: true, h: 1 };
  }
  // шов «Lampenrek»: сетка 12×7 ламп на Coulisse, диагональная волна; при k=1 кадр полностью закрыт
  function rek(k, dir) {
    if (k <= 0) return;
    const C = mob ? 6 : 12, R = mob ? 10 : 7, w = cv.width / C, h = cv.height / R, rad = Math.min(w, h) * .2;
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const wv = dir > 0 ? (c / C + r / R) / 2 : 1 - (c / C + r / R) / 2, l = clamp(k * 1.7 - wv * .7);
      if (l <= 0) continue;
      const x = c * w, y = r * h, cx = x + w / 2, cy = y + h / 2;
      ctx.fillStyle = `rgba(28,20,38,${(ss(l) * .5).toFixed(3)})`; ctx.fillRect(x - .5, y - .5, w + 1, h + 1);
      const fl = l > .5 ? 1 : (l * 2) * (.6 + .4 * Math.sin(TS * 40 + c * 3 + r));
      const band = 1 - Math.abs(l * 2 - 1) * .6, gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad * 2.2);   // r4: полупрозрачная вспышка-волна, не стена
      gr.addColorStop(0, `rgba(255,246,220,${(.6 * fl * band).toFixed(3)})`); gr.addColorStop(.35, `rgba(255,200,97,${(.45 * fl * band).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,200,97,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, rad * 2.2, 0, 6.2832); ctx.fill();
    }
  }
  function grade(i, t) {
    const a = GRADE[i], b = GRADE[Math.min(NK - 1, i + 1)], k = t || 0;
    ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(${k < .5 ? a[0] : b[0]},${lerp(a[1], b[1], k).toFixed(3)})`; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
    const vg = ctx.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * .35, cv.width / 2, cv.height / 2, cv.height * 1.05);
    vg.addColorStop(0, 'rgba(28,20,38,0)'); vg.addColorStop(1, 'rgba(28,20,38,.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, cv.width, cv.height);
  }
  const E0 = .1, E1 = .9, SW = .032;   // r2: шов — короткая вспышка
  function frame(p) {
    const S = seg(p), w = cv.width, h = cv.height;
    ctx.fillStyle = '#1C1426'; ctx.fillRect(0, 0, w, h);
    const i = S.i, t = S.hold ? 0 : S.t; let seam = 0, dir = 1;
    if (S.hold) chap(i, S.h, 1);
    else {
      [i - 1, i, i + 1].forEach(k => { if (k >= 0 && k < NK - 1) loadClip(k); });
      if (!vids[i]) { (t < .5 ? chap(i, 1, 1) : chap(i + 1, 0, 1)); const d = Math.abs(t - .5); if (d < .12) { seam = 1 - d / .12; dir = i % 2 ? -1 : 1; } }
      else {
      if (t < E0) chap(i, 1 + t * .8, 1);
      else if (t > E1) chap(i + 1, (t - E1) * .5, 1);
      else wide(i, (t - E0) / (E1 - E0));
      const d0 = Math.abs(t - E0), d1 = Math.abs(t - E1);
      if (d0 < SW) { seam = 1 - d0 / SW; dir = 1; } else if (d1 < SW) { seam = 1 - d1 / SW; dir = -1; } }
    }
    grade(i, t);
    if (gpat && !RM) { ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.translate((Math.random() * 160) | 0, (Math.random() * 160) | 0); ctx.fillStyle = gpat; ctx.fillRect(-160, -160, w + 320, h + 320); ctx.restore(); }
    if (seam > 0) { const k = ss(seam) * .5, gx = ctx.createRadialGradient(cv.width / 2, cv.height * .4, 0, cv.width / 2, cv.height * .4, cv.width * .8);   // r5: короткая тёплая вспышка без сетки
      gx.addColorStop(0, `rgba(255,236,190,${k.toFixed(3)})`); gx.addColorStop(1, `rgba(255,200,97,${(k * .35).toFixed(3)})`); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = gx; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); }
    caps.forEach((c, k) => {
      let a = 0;
      if (k === i && S.hold) a = k === 0 ? (S.h < .8 ? 1 : 1 - (S.h - .8) / .2) : (S.h < .16 ? S.h / .16 : S.h > .86 ? 1 - (S.h - .86) / .14 : 1);
      if (k === NK - 1 && i === NK - 1 && S.hold) a = Math.min(1, S.h / .16);
      a = clamp(a); c.style.opacity = a.toFixed(3); c.style.visibility = a > .01 ? 'visible' : 'hidden';
      if (!RM) c.style.transform = `translateY(${((1 - a) * 22).toFixed(1)}px)`;
    });
    const act = Math.min(NK - 1, i + (!S.hold && t > .5 ? 1 : 0));
    const m0 = toM(CLOCK[i] || '08:45'), m1 = toM(CLOCK[Math.min(NK - 1, i + 1)] || '18:00'), mm = Math.round(S.hold ? m0 : lerp(m0, m1, ss(clamp((t - E0) / (E1 - E0)))));
    if (clock) clock.textContent = `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    if (fno) fno.textContent = String(act + 1).padStart(2, '0');
    hb.forEach((b, k) => b.classList.toggle('on', k <= act));
    if (act !== lastAct) { lastAct = act; dispatchEvent(new CustomEvent('diva:act', { detail: { i: act, name: CAPS[act] } })); }
    if (hint) hint.style.opacity = p < .02 ? 1 : 0;
  }
  const FP = new URLSearchParams(location.search).get('fp');
  function prog() { if (FP != null) return clamp(+FP); const r = sec.getBoundingClientRect(), H = r.height - innerHeight; return H > 0 ? clamp(-r.top / H) : 0; }
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; }, { rootMargin: '200px' }).observe(sec);
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (!vis || document.hidden) return;
    TS += dt; mxs += (MX - mxs) * (1 - Math.exp(-4 * dt)); mys += (MY - mys) * (1 - Math.exp(-4 * dt));
    const target = prog(); ps = ps < 0 ? target : ps + (target - ps) * (1 - Math.exp(-9 * dt));
    frame(ps);
  }
  requestAnimationFrame(loop);
}

// «De Spiegel» — real-time 3D гримёрное зеркало с лампами (three.js r170, процедурно, без внешних ассетов). STYLE_3D.md.
// 8 частей (Achterwand, Bedrading, Fittingen, Gloeilampen, Lijst, Spiegelglas, Dimmer, Voet+scharnier), разлёт по Z слоями (задний первым) с выносками.
// Поза — чистая функция pose(p): ?p=0.34 всегда тот же кадр; скролл назад собирает идеально. Пружины курсора — аддитивно поверх.
// full (/de-salon/): прелоадер с честным счётчиком (импорты, текстуры, env, шрифты, ровные кадры) -> круг раскрывается в grade-шейдере; тур DEEL 0X/08.
// teaser (главная): лампы зажигаются от скролла, наклон, частичный разлёт с 3 выносками.
// PostFX desktop: UnrealBloom (нити ламп) + grade (виньетка, зерно, тёплый тон, круг-раскрытие) + OutputPass (ACES). Mobile: без postFX, DPR ≤1.5, меньше сегментов, выноски -> панели.
import * as THREE from 'three';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const FW = 60, FH = 80, IW = 42, IH = 62;
const LAMPS = [[-21, 35.5], [-7, 35.5], [7, 35.5], [21, 35.5], [25.5, 22], [25.5, 8], [25.5, -6], [25.5, -20], [-25.5, 22], [-25.5, 8], [-25.5, -6], [-25.5, -20]];
const ORDER = [0, 1, 2, 3, 4, 5, 6, 7];                 // сзади -> вперёд
const EXP = [-34, -21, -9, 6, 19, 31, 44, 30];          // смещение по Z (см) в разлёте
const EXY = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [16, -6], [0, -16]];
const ANCH = [[-26, 34, -2.6], [26, -28, -1.6], [21, 35.5, 2.8], [25.5, 8, 6.6], [-30, -38, 1.5], [12, 24, .3], [21, -35.5, 3], [20, -58, 0]];
const SEG = { dark: [0, .05], lamps: [.05, .17], tilt: [.17, .27], explode: [.27, .4], tour: [.4, .82], assemble: [.82, .93], fin: [.93, 1] };
// r2: 8 разных ракурсов тура (смещение камеры от центра части, см)
const TCAM = [[-95, 40, -70], [-70, 75, 40], [60, 55, 75], [85, 10, 55], [-80, -25, 95], [10, 20, 110], [55, -35, 60], [95, -10, 80]].map((v, k) => v.map(x => x * [2.7, 2.2, 2.0, 2.0, 2.5, 2.3, 3.4, 2.1][k]));   // r4: деталь целиком в кадре
const TOUR_N = 8, TOUR_L = (SEG.tour[1] - SEG.tour[0]) / TOUR_N;

function rrect(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function walnutTex(n) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), R = mulberry(22);
  g.fillStyle = '#5a3820'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 260; i++) { const y0 = R() * n, a = .05 + R() * .18, w = 1 + R() * 3, f = .004 + R() * .01, ph = R() * 6;
    g.strokeStyle = R() > .5 ? `rgba(30,16,8,${a})` : `rgba(140,96,58,${a * .8})`; g.lineWidth = w; g.beginPath();
    for (let x = 0; x <= n; x += 8) { const y = y0 + Math.sin(x * f + ph) * 10 + Math.sin(x * f * 3.1 + ph) * 3; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function tileTex(n) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), R = mulberry(9), k = n / 8;
  g.fillStyle = '#0b1c15'; g.fillRect(0, 0, n, n);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const l = .85 + R() * .3, gr = g.createLinearGradient(x * k, y * k, x * k + k, y * k + k);
    gr.addColorStop(0, `rgb(${46 * l | 0},${120 * l | 0},${88 * l | 0})`); gr.addColorStop(.5, `rgb(${30 * l | 0},${86 * l | 0},${64 * l | 0})`); gr.addColorStop(1, `rgb(${20 * l | 0},${62 * l | 0},${46 * l | 0})`);
    g.fillStyle = gr; g.fillRect(x * k + 2, y * k + 2, k - 4, k - 4);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x * k + 6, y * k + 6, k * .45, 3);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function bgTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  const gr = g.createRadialGradient(300, 240, 20, 256, 256, 400); gr.addColorStop(0, '#3d2753'); gr.addColorStop(.45, '#2B1A3A'); gr.addColorStop(1, '#140e1c');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function shadowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}


// r2: грани env-комнаты для отражения: напротив зеркала — стена с зеркалами в лампах (отражение «зала»), по бокам плитка с гирляндой, пол — ёлочка
function faceTex(kind) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), R = mulberry(kind.length * 7);
  if (kind === 'floor') { g.fillStyle = '#2a1a12'; g.fillRect(0, 0, 1024, 512); for (let y = 0; y < 512; y += 32) for (let x = 0; x < 1024; x += 64) { g.fillStyle = `rgb(${70 + R() * 30 | 0},${42 + R() * 18 | 0},${26 + R() * 10 | 0})`; g.save(); g.translate(x + ((y / 32) % 2) * 32, y); g.rotate(((y / 32) % 2 ? 1 : -1) * .5); g.fillRect(0, 0, 60, 14); g.restore(); } }
  else if (kind === 'ceil') { const gr = g.createRadialGradient(512, 256, 10, 512, 256, 500); gr.addColorStop(0, '#6b5a4a'); gr.addColorStop(1, '#1c1426'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512); }
  else {
    for (let y = 0; y < 512; y += 64) for (let x = 0; x < 1024; x += 64) { const l = .8 + R() * .35; g.fillStyle = `rgb(${34 * l | 0},${100 * l | 0},${72 * l | 0})`; g.fillRect(x + 2, y + 2, 60, 60); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 8, y + 8, 26, 4); }
    g.fillStyle = 'rgba(12,8,16,.25)'; g.fillRect(0, 0, 1024, 512);
    if (kind === 'front') {   // напротив зеркала: в центре (то, что реально видно в стекле ±6°) — ряд зеркал в лампах, стойка, кресло; мелкая плитка
      g.fillStyle = '#163f2f'; g.fillRect(0, 0, 1024, 512);
      for (let y = 0; y < 512; y += 16) for (let x = 0; x < 1024; x += 16) { const l = .75 + R() * .4; g.fillStyle = `rgb(${30 * l | 0},${92 * l | 0},${66 * l | 0})`; g.fillRect(x + 1, y + 1, 14, 14); }
      const bulb = (bx, by, r) => { const b = g.createRadialGradient(bx, by, 0, bx, by, r * 2.4); b.addColorStop(0, '#fffaf0'); b.addColorStop(.35, '#ffc861'); b.addColorStop(1, 'rgba(255,200,97,0)'); g.fillStyle = b; g.beginPath(); g.arc(bx, by, r * 2.4, 0, 6.3); g.fill(); };
      [[372, 150, 70, 96], [462, 140, 100, 116], [582, 150, 70, 96]].forEach(([x, y, w, h]) => {
        g.fillStyle = '#7a4c26'; g.fillRect(x - 9, y - 9, w + 18, h + 18);
        const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#b9cac4'); gr.addColorStop(.45, '#5f7a70'); gr.addColorStop(1, '#2c3b36'); g.fillStyle = gr; g.fillRect(x, y, w, h);
        for (let k = 0; k <= 4; k++) { bulb(x - 4 + (w + 8) * k / 4, y - 5, 4); }
        for (let k = 1; k <= 4; k++) { bulb(x - 5, y - 4 + (h + 8) * k / 4, 4); bulb(x + w + 5, y - 4 + (h + 8) * k / 4, 4); } });
      g.fillStyle = '#5a3820'; g.fillRect(330, 282, 360, 12); g.fillStyle = '#d4a24e'; g.fillRect(330, 282, 360, 2);
      g.fillStyle = '#0d0a10'; g.beginPath(); g.ellipse(512, 330, 34, 24, 0, 0, 6.3); g.fill(); g.fillRect(492, 300, 40, 40); g.fillRect(508, 350, 8, 40); g.fillStyle = '#9a9a9a'; g.fillRect(488, 388, 48, 5);
      g.fillStyle = '#4a1f3c'; g.fillRect(150, 360, 160, 40); g.fillRect(714, 360, 160, 40);
      g.fillStyle = 'rgba(255,214,150,.18)'; g.fillRect(0, 0, 1024, 70);
    } else { g.strokeStyle = 'rgba(255,200,97,.8)'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 1024; x += 16) g.lineTo(x, 60 + Math.sin(x / 70) * 18); g.stroke();
      for (let x = 20; x < 1024; x += 48) { const y = 60 + Math.sin(x / 70) * 18, b = g.createRadialGradient(x, y, 0, x, y, 12); b.addColorStop(0, '#fff3cc'); b.addColorStop(1, 'rgba(255,200,97,0)'); g.fillStyle = b; g.beginPath(); g.arc(x, y, 12, 0, 6.3); g.fill(); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function roomFaces() {
  const m = k => new THREE.MeshBasicMaterial({ map: faceTex(k), side: THREE.BackSide, color: new THREE.Color(.95, .95, .95) });
  return [m('side'), m('side2'), m('ceil'), m('floor'), m('front'), m('back')];   // +x, -x, +y, -y, +z (напротив зеркала), -z
}


// r4: «зал» напротив зеркала для отражения — hi-res холст (лампы, зеркала, стойка, кресла, плитка, тёплый потолок)
function reflCanvas(n, renderer) {
  const c = document.createElement('canvas'); c.width = n; c.height = n / 2; const g = c.getContext('2d'), s = n / 2048, R = mulberry(31);
  const gr0 = g.createLinearGradient(0, 0, 0, c.height); gr0.addColorStop(0, '#3a2c22'); gr0.addColorStop(.18, '#1d4a37'); gr0.addColorStop(1, '#123326'); g.fillStyle = gr0; g.fillRect(0, 0, c.width, c.height);
  for (let y = 150 * s; y < 780 * s; y += 28 * s) for (let x = 0; x < c.width; x += 28 * s) { const l = .78 + R() * .35; g.fillStyle = `rgba(${42 * l | 0},${118 * l | 0},${86 * l | 0},.9)`; g.fillRect(x + 1.5 * s, y + 1.5 * s, 25 * s, 25 * s); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 4 * s, y + 4 * s, 10 * s, 2 * s); }
  const lg = g.createLinearGradient(0, 0, 0, 220 * s); lg.addColorStop(0, 'rgba(255,214,150,.45)'); lg.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = lg; g.fillRect(0, 0, c.width, 220 * s);
  const bulb = (x, y, r) => { const b = g.createRadialGradient(x, y, 0, x, y, r * 3); b.addColorStop(0, '#fffaf0'); b.addColorStop(.3, '#ffd88a'); b.addColorStop(.55, 'rgba(255,200,97,.45)'); b.addColorStop(1, 'rgba(255,200,97,0)'); g.fillStyle = b; g.beginPath(); g.arc(x, y, r * 3, 0, 6.3); g.fill(); };
  for (let m = 0; m < 5; m++) { const x = (180 + m * 360) * s, y = 250 * s, w = 250 * s, h = 300 * s;
    g.fillStyle = '#6e4423'; g.fillRect(x - 22 * s, y - 22 * s, w + 44 * s, h + 44 * s);
    const mg = g.createLinearGradient(x, y, x + w, y + h); mg.addColorStop(0, '#c9d6d1'); mg.addColorStop(.4, '#6f8a80'); mg.addColorStop(1, '#25352f'); g.fillStyle = mg; g.fillRect(x, y, w, h);
    for (let k = 0; k <= 4; k++) bulb(x - 8 * s + (w + 16 * s) * k / 4, y - 11 * s, 7 * s);
    for (let k = 1; k <= 5; k++) { bulb(x - 11 * s, y - 8 * s + (h + 16 * s) * k / 5, 7 * s); bulb(x + w + 11 * s, y - 8 * s + (h + 16 * s) * k / 5, 7 * s); } }
  g.fillStyle = '#5b3a21'; g.fillRect(0, 600 * s, c.width, 40 * s); g.fillStyle = '#d6a556'; g.fillRect(0, 600 * s, c.width, 4 * s);
  for (let m = 0; m < 4; m++) { const x = (360 + m * 360) * s; g.fillStyle = '#0c090f'; g.beginPath(); g.ellipse(x, 700 * s, 70 * s, 50 * s, 0, 0, 6.3); g.fill(); g.fillRect(x - 46 * s, 650 * s, 92 * s, 80 * s); g.fillStyle = '#b8b8bc'; g.fillRect(x - 8 * s, 760 * s, 16 * s, 120 * s); g.fillRect(x - 60 * s, 870 * s, 120 * s, 10 * s); }
  for (let y = 880 * s; y < c.height; y += 24 * s) for (let x = 0; x < c.width; x += 60 * s) { g.fillStyle = `rgb(${66 + R() * 30 | 0},${40 + R() * 16 | 0},${24 + R() * 10 | 0})`; g.fillRect(x + ((y / (24 * s)) % 2) * 30 * s, y, 56 * s, 20 * s); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(.12, 'rgba(255,226,160,.95)'); gr.addColorStop(.32, 'rgba(255,190,90,.45)'); gr.addColorStop(.62, 'rgba(255,160,60,.12)'); gr.addColorStop(1, 'rgba(255,150,50,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function sheenTex() { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 256);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.38, 'rgba(255,255,255,0)'); gr.addColorStop(.46, 'rgba(255,255,255,.22)'); gr.addColorStop(.52, 'rgba(255,255,255,0)'); gr.addColorStop(.6, 'rgba(255,255,255,.08)'); gr.addColorStop(.66, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); }

// --- поза: чистые функции прогресса ---
function lampLit(i, p) { const t0 = SEG.lamps[0] + i * .0088; return ss((p - t0) / .012); }
function explodeAmt(k, p) {
  const r = ORDER.indexOf(k);
  if (p < SEG.assemble[0]) { const t0 = SEG.explode[0] + r / 7 * .05; return ss((p - t0) / .08); }
  const t0 = SEG.assemble[0] + (7 - r) / 7 * .04; return 1 - ss((p - t0) / .07);
}
function tiltAmt(p) { return p < SEG.assemble[0] ? .2 * ss((p - SEG.tilt[0]) / (SEG.tilt[1] - SEG.tilt[0])) : lerp(.2, .1, ss((p - SEG.assemble[0]) / .11)); }
function tourState(p) {
  if (p < SEG.tour[0] || p >= SEG.tour[1]) return null;
  const u = (p - SEG.tour[0]) / TOUR_L, k = Math.min(TOUR_N - 1, Math.floor(u)), f = u - k;
  return { k, f, hl: ss(f / .25) * (1 - ss((f - .82) / .18)) };
}
function segIndex(p) { const ks = Object.keys(SEG); for (let i = 0; i < ks.length; i++) if (p < SEG[ks[i]][1]) return i; return ks.length - 1; }

export async function initSpiegel(sec, D) {
  const full = sec.dataset.spiegel === 'full';
  const mob = matchMedia('(max-width: 760px)').matches;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Q = new URLSearchParams(location.search), PFIX = full && Q.has('p') ? clamp(+Q.get('p')) : null;
  const cv = sec.querySelector('.sp-cv'), pre = sec.querySelector('.sp-pre');
  const ready = () => dispatchEvent(new Event('diva:ready'));
  // ---------- прелоадер (только full, первый заход в сессии) ----------
  let preOn = false, preT = 0, preShown = 0, preStart = performance.now(), preDone = null;
  const preN = pre && pre.querySelector('[data-pre-n]'), preBulbs = [];
  try { preOn = full && !RM && !Q.has('demo') && PFIX === null && location.hash !== '#spiegel' && !sessionStorage.getItem('diva-3d'); } catch (e) { preOn = false; }
  if (preOn && pre) {
    pre.classList.add('on'); document.documentElement.style.overflow = 'hidden'; window.__lenis && window.__lenis.stop();
    const fr = pre.querySelector('.pre-frame'), W = 220, H = 150;
    const pts = []; for (let i = 0; i < 10; i++) pts.push([W * i / 10, 0]); for (let i = 0; i < 6; i++) pts.push([W, H * i / 6]); for (let i = 0; i < 10; i++) pts.push([W - W * i / 10, H]); for (let i = 0; i < 6; i++) pts.push([0, H - H * i / 6]);
    pts.forEach(([x, y]) => { const b = document.createElement('i'); b.className = 'bulb'; b.style.left = x + 'px'; b.style.top = y + 'px'; fr.appendChild(b); preBulbs.push(b); });
    const skip = pre.querySelector('.pre-skip'), sk = () => { if (performance.now() - preStart > 1000) preT = 1; };
    setTimeout(() => skip.classList.add('on'), 1000); skip.addEventListener('click', () => { preT = 1; });
    addEventListener('wheel', sk, { passive: true }); addEventListener('touchstart', sk, { passive: true }); addEventListener('keydown', e => { if (e.code === 'Space') sk(); });
    (function tick() { if (preDone) return; preShown += Math.min(1 / 30, Math.max(0, preT - preShown) * .2 + .002) * (preShown < preT ? 1 : 0); preShown = Math.min(preShown, preT);
      const v = Math.round(preShown * 100); preN.textContent = String(v).padStart(2, '0'); const n = Math.round(preBulbs.length * preShown); preBulbs.forEach((b, i) => b.classList.toggle('on', i < n));
      if (preShown >= .999) { preDone = performance.now(); return; } requestAnimationFrame(tick); })();
  }
  const bump = v => { preT = Math.max(preT, v); };
  // ---------- WebGL ----------
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !mob, powerPreference: 'high-performance' }); if (!renderer.getContext()) throw 0; }
  catch (e) { document.documentElement.classList.remove('pre3d'); const fb = sec.querySelector('.sp-fallback'); if (fb) fb.hidden = false; sec.querySelectorAll('.sp-labels,.sp-lines').forEach(x => x.style.display = 'none'); if (pre) pre.classList.remove('on'); document.documentElement.style.overflow = ''; window.__lenis && window.__lenis.start(); ready(); return; }
  bump(.1);
  const mods = {};
  if (!mob) {
    const list = [['EffectComposer', 'postprocessing/EffectComposer.js'], ['RenderPass', 'postprocessing/RenderPass.js'], ['UnrealBloomPass', 'postprocessing/UnrealBloomPass.js'], ['ShaderPass', 'postprocessing/ShaderPass.js'], ['OutputPass', 'postprocessing/OutputPass.js']];
    let n = 0; await Promise.all(list.map(([k, f]) => import('three/addons/' + f).then(m => { mods[k] = m[k]; bump(.1 + .45 * (++n / list.length)); })));
  }
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js'); bump(.58);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = mob ? (full ? 2.0 : 2.5) : 1.05;   // r6: mobile +35% renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = bgTex();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 2000);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = mob ? .8 : .55;
  // своя «комната» для отражения в зеркале: плитка Green room, бархат Pluche, тёплые лампы
  const tiles = tileTex(mob ? 256 : 512); tiles.repeat.set(6, 3);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.BoxGeometry(400, 220, 400), roomFaces(tiles)));   // r2: «комната» с зеркальной стеной ламп напротив, плиткой, полом
  const mirrorEnv = pmrem.fromScene(envScene, .01, .1, 1000).texture;
  // ---------- материалы ----------
  const walnut = walnutTex(mob ? 256 : 512);
  // r5: отражение = настоящий кадр салона (k2, sfeerbeeld), зеркально, с параллаксом; холст — запасной, пока фото грузится
  const reflTex = reflCanvas(mob ? 1024 : 2048, renderer); reflTex.repeat.set(.42, .6);
  new THREE.TextureLoader().load(mob ? '/assets/film/k2-s.webp' : '/assets/film/k2.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.wrapS = THREE.MirroredRepeatWrapping;
    reflTex.image = t.image; reflTex.wrapS = THREE.MirroredRepeatWrapping; reflTex.repeat.set(-.5, .78); reflTex.needsUpdate = true; reflPhoto = true; });
  let reflPhoto = false;
  const M = {
    walnut: new THREE.MeshStandardMaterial({ map: walnut, roughness: .55, metalness: 0 }),
    lacquer: new THREE.MeshPhysicalMaterial({ color: mob ? 0x251c2e : 0x120c18, roughness: .28, clearcoat: 1, clearcoatRoughness: .08 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9994a, metalness: 1, roughness: .32 }),
    brassDark: new THREE.MeshStandardMaterial({ color: 0x8a6428, metalness: 1, roughness: .4 }),
    cord: new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: .85 }),
    glass: new THREE.MeshBasicMaterial({ map: reflTex, color: mob ? 0xfff4e6 : 0xd8d4cf, toneMapped: !mob }),   // r4: чёткое «отражение» зала: hi-res холст + параллакс от взгляда (без пикселей cube-map)
    shell: mob ? new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }) : new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, transmission: .92, thickness: 1.2, ior: 1.4, metalness: 0 }),
    core: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    knob: new THREE.MeshPhysicalMaterial({ color: 0x18121e, roughness: .35, clearcoat: .6 }),
  };
  const seg = mob ? .5 : 1, hl = [];
  // ---------- модель ----------
  const root = new THREE.Group(); scene.add(root);
  const stand = new THREE.Group(); root.add(stand);
  const pivot = new THREE.Group(); pivot.position.set(0, -42, -1); root.add(pivot);       // петля наклона
  const mirror = new THREE.Group(); mirror.position.set(0, 42, 1); pivot.add(mirror);
  const parts = []; for (let k = 0; k < 8; k++) { const g = new THREE.Group(); g.userData.k = k; parts.push(g); (k === 7 ? stand : mirror).add(g); }
  const pick = [];
  const add = (k, mesh) => { mesh.userData.k = k; parts[k].add(mesh); pick.push(mesh); hl[k] = hl[k] || []; if (mesh.material && mesh.material.emissive) hl[k].push(mesh.material); return mesh; };
  // 0 Achterwand
  add(0, new THREE.Mesh(new THREE.BoxGeometry(FW - 3, FH - 3, 1.2, 1, 1, 1), M.walnut.clone())).position.z = -2.6;
  // 1 Bedrading
  const cpts = LAMPS.slice(0, 4).concat(LAMPS.slice(4, 8)).concat([[18, -34], [0, -37.5]]).concat(LAMPS.slice(8).reverse()).map(([x, y]) => new THREE.Vector3(x * .96, y * .96, -1.6));
  add(1, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cpts, true, 'centripetal'), Math.round(220 * seg), .4, 8, true), M.cord.clone()));
  const lead = new THREE.CatmullRomCurve3([new THREE.Vector3(18, -34, -1.6), new THREE.Vector3(21, -35.5, -1), new THREE.Vector3(21, -39, -2.4), new THREE.Vector3(14, -44, -3)]);
  add(1, new THREE.Mesh(new THREE.TubeGeometry(lead, 40, .4, 8, false), M.cord.clone()));
  // 2 Fittingen (InstancedMesh)
  const fitG = new THREE.CylinderGeometry(1.5, 1.8, 2.6, Math.round(18 * seg) + 6); fitG.rotateX(Math.PI / 2);
  const fit = add(2, new THREE.InstancedMesh(fitG, M.brass.clone(), 12));
  const m4 = new THREE.Matrix4();
  LAMPS.forEach(([x, y], i) => { m4.makeTranslation(x, y, 2.8); fit.setMatrixAt(i, m4); });
  // 3 Gloeilampen: матовая колба + нить (InstancedMesh, цвет на экземпляр = яркость)
  const shell = add(3, new THREE.InstancedMesh(new THREE.SphereGeometry(3.1, Math.round(24 * seg) + 8, Math.round(16 * seg) + 6), M.shell, 12));
  const core = new THREE.InstancedMesh(new THREE.SphereGeometry(1.45, 12, 8), M.core, 12); core.userData.k = 3; parts[3].add(core);
  LAMPS.forEach(([x, y], i) => { m4.makeTranslation(x, y, 6.6); shell.setMatrixAt(i, m4); core.setMatrixAt(i, m4); });
  const col = new THREE.Color(); LAMPS.forEach((_, i) => { core.setColorAt(i, col.setRGB(.15, .13, .12)); shell.setColorAt(i, col.setRGB(1, 1, 1)); });
  // r6: mobile без bloom -> тёплый ореол-спрайт на каждую лампу (аддитивно, без тонмаппинга)
  const halos = []; if (mob) { const gt = glowTex(); LAMPS.forEach(([x, y]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
    s.position.set(x, y, 9.5); s.scale.set(15, 15, 1); s.renderOrder = 10; parts[3].add(s); halos.push(s); }); }
  // 4 Lijst: рама Extrude (чёрный лак) + латунная кромка
  const fr = rrect(FW, FH, 3.2); fr.holes.push(rrect(IW, IH, .6));
  const frG = new THREE.ExtrudeGeometry(fr, { depth: 3, bevelEnabled: true, bevelThickness: .5, bevelSize: .5, bevelSegments: mob ? 1 : 3, curveSegments: mob ? 4 : 8 }); frG.translate(0, 0, -1.5);
  add(4, new THREE.Mesh(frG, M.lacquer.clone()));
  const lip = rrect(IW + 1.8, IH + 1.8, 1); lip.holes.push(rrect(IW, IH, .6));
  const lipG = new THREE.ExtrudeGeometry(lip, { depth: 3.4, bevelEnabled: false, curveSegments: 4 }); lipG.translate(0, 0, -1.6);
  add(4, new THREE.Mesh(lipG, M.brass.clone()));
  // 5 Spiegelglas
  add(5, new THREE.Mesh(new THREE.PlaneGeometry(IW, IH), M.glass)).position.z = .25;
  const glassMesh = parts[5].children[0];
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(IW, IH), new THREE.MeshBasicMaterial({ map: sheenTex(), transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending })); sheen.position.z = .32; parts[5].add(sheen);
  const rv = new THREE.Vector3(), nv = new THREE.Vector3(), gc = new THREE.Vector3();
  // 6 Dimmer: Lathe-ручка с насечкой + шайба
  const kp = [[0, 0], [2.9, 0], [3, .25], [3, 1.9], [2.7, 2.3], [1.2, 2.5], [0, 2.5]].map(([x, y]) => new THREE.Vector2(x, y));
  const knobG = new THREE.LatheGeometry(kp, Math.round(48 * seg) + 16); knobG.rotateX(Math.PI / 2);
  { const pa = knobG.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), r = Math.hypot(x, y); if (r > 2.85 && z > .3 && z < 2) { const a = Math.atan2(y, x), f = 1 + .045 * Math.sign(Math.sin(a * 24)); pa.setXY(i, x * f, y * f); } } knobG.computeVertexNormals(); }
  const knob = add(6, new THREE.Mesh(knobG, M.knob.clone())); knob.position.set(21, -35.5, 1.6);
  const tick = new THREE.Mesh(new THREE.BoxGeometry(.5, 1.6, .3), M.brass); tick.position.set(0, 1.6, 2.55); knob.add(tick);
  const washer = add(6, new THREE.Mesh(new THREE.TorusGeometry(3.4, .35, 8, 32), M.brass.clone())); washer.position.set(21, -35.5, 1.7);
  // 7 Voet + scharnier
  const hinge = add(7, new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 24, 20), M.brass.clone())); hinge.rotation.z = Math.PI / 2; hinge.position.set(0, -42, -1);
  [-10, 10].forEach(x => { const arm = add(7, new THREE.Mesh(new THREE.BoxGeometry(2.4, 15, 2.4), M.brassDark.clone())); arm.position.set(x, -50, -1); });
  const baseG = new THREE.ExtrudeGeometry(rrect(46, 20, 4), { depth: 3, bevelEnabled: true, bevelThickness: .6, bevelSize: .6, bevelSegments: 2, curveSegments: 6 }); baseG.rotateX(-Math.PI / 2);
  add(7, new THREE.Mesh(baseG, M.brass.clone())).position.set(0, -60.5, -1);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(110, 50), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, -61.2, -1); stand.add(shadow);
  // стена плитки (Green room) далеко позади
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(900, 520), new THREE.MeshStandardMaterial({ map: tiles.clone(), color: 0x46524d, roughness: .45, metalness: .05 }));
  scene.fog = new THREE.Fog(0x1c1426, 330, 760);   // r2: плитка-фон уходит в глубину, не спорит с объектом
  wall.material.map.repeat.set(14, 8); wall.material.map.needsUpdate = true; wall.position.set(0, 0, -260); scene.add(wall);
  // свет
  const key = new THREE.DirectionalLight(0xffe7c4, mob ? 2.2 : 1.6); key.position.set(-120, 160, 200); scene.add(key);
  scene.add(new THREE.HemisphereLight(0x8a6aa8, 0x1E5640, mob ? 1.5 : .35));
  const lampLight = new THREE.PointLight(0xffc861, 0, 0, 2); lampLight.position.set(0, 60, 40); mirror.add(lampLight);
  const wallLight = new THREE.PointLight(0xffc861, 0, 0, 2); wallLight.position.set(0, 0, -150); scene.add(wallLight);
  const glint = new THREE.PointLight(0xfff0d0, 0, 60, 2); mirror.add(glint);
  bump(.8);
  // ---------- postFX ----------
  let composer = null, gradePass = null;
  if (!mob && mods.EffectComposer) {
    composer = new mods.EffectComposer(renderer);
    composer.addPass(new mods.RenderPass(scene, camera));
    composer.addPass(new mods.UnrealBloomPass(new THREE.Vector2(512, 512), .62, .55, .86));
    gradePass = new mods.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uReveal: { value: preOn ? 0 : 1 }, uAspect: { value: 1 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uTime,uReveal,uAspect;varying vec2 vUv;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 q=vUv-.5;q.x*=uAspect;float d=length(q);
          c.rgb*=mix(1.,.55,smoothstep(.35,1.05,d));c.rgb=mix(c.rgb,c.rgb*vec3(1.06,.98,.9),.5);
          c.rgb+=(h(vUv*vec2(913.,577.)+fract(uTime))-.5)*.018;
          float r=uReveal*1.25;float m=smoothstep(r,r-.02,d);c.rgb=mix(vec3(.011,.007,.02),c.rgb,m);
          float ring=smoothstep(.012,0.,abs(d-r))*(1.-step(.999,uReveal));c.rgb+=vec3(1.,.78,.38)*ring*.8;gl_FragColor=c;}` });
    composer.addPass(gradePass);
    composer.addPass(new mods.OutputPass());
  }
  // ---------- размер, качество ----------
  let W = 1, H = 1, dprBase = Math.min(devicePixelRatio || 1, mob ? 1.5 : 1.6), dprScale = 1;
  function resize() {
    const r = cv.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setPixelRatio(dprBase * dprScale); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(dprBase * dprScale); composer.setSize(W, H); gradePass.uniforms.uAspect.value = W / H; }
  }
  addEventListener('resize', resize); resize();
  // ---------- камера: ключи (pos, target) ----------
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
  const wpos = (k, out) => { parts[k].updateWorldMatrix(true, false); const a = ANCH[k]; return out.set(a[0], a[1], a[2]).applyMatrix4(parts[k].matrixWorld); };
  const centerOf = (k, out) => { const a = ANCH[k]; parts[k].updateWorldMatrix(true, false); return out.set(a[0] * .55, a[1] * .55, a[2]).applyMatrix4(parts[k].matrixWorld); };
  function camAt(p, outPos, outTgt) {
    const dist = Math.max(1, .95 / (W / H)) * (mob && !full ? 1.22 : 1), offX = full && !mob ? -18 : (!full && !mob ? -30 : 0), ty = mob ? (full ? -26 : -36) : -5;
    const keys = [[0, V(0, 2, 240), V(offX, ty, 0)], [SEG.lamps[1], V(0, 4, 215), V(offX, ty, 0)], [SEG.tilt[1], V(80, 24, 210), V(offX, ty, 0)],
      [SEG.explode[1], V(205, 66, 190), V(offX * .6, ty, 6)], [SEG.assemble[0], V(205, 66, 190), V(offX * .6, ty, 6)], [SEG.assemble[1], V(55, 16, 220), V(offX, ty, 0)], [1, V(0, 6, 220), V(offX, ty, 0)]];
    if (mob && !full) keys.forEach(k => { k[1].y *= .35; });
    let a = keys[0], b = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) if (p >= keys[i][0] && p <= keys[i + 1][0]) { a = keys[i]; b = keys[i + 1]; break; }
    const t = ss((p - a[0]) / Math.max(1e-6, b[0] - a[0]));
    outPos.lerpVectors(a[1], b[1], t); outTgt.lerpVectors(a[2], b[2], t);
    const T = tourState(p);
    if (T && full) {   // тур: камера подъезжает к части k, перетекает к k+1
      const k = T.k, k2 = Math.min(7, k + 1), m = ss((T.f - .72) / .28), w = ss(T.f / .2) * (k === 7 ? 1 - ss((T.f - .6) / .4) : 1);
      centerOf(k, tmpA); centerOf(k2, tmpB); tmpC.lerpVectors(tmpA, tmpB, k === 7 ? 0 : m);
      const into = ss(Math.min(1, (p - SEG.tour[0]) / .02)) * (1 - ss((p - (SEG.tour[1] - .02)) / .02));
      const o1 = TCAM[k], o2 = TCAM[k2], om = k === 7 ? 0 : m; tmpA.set(lerp(o1[0], o2[0], om), lerp(o1[1], o2[1], om), lerp(o1[2], o2[2], om));
      outTgt.lerp(tmpC, into * .92);
      outPos.lerp(tmpB.copy(tmpC).add(tmpA), into * .9);
    }
    outPos.multiplyScalar(1).sub(outTgt).multiplyScalar(dist).add(outTgt);
  }
  // ---------- выноски ----------
  const labels = [...sec.querySelectorAll('.lbl')], svg = sec.querySelector('.sp-lines');
  const lines = labels.map(() => { const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 3); svg && svg.append(l, c); return { l, c }; });
  function placeLabels(p, tt) {   // r4: выноски рядом с деталью (короткие линии, без пересечений); в туре — одна активная
    if (mob || !labels.length) return;
    const vis = full ? clamp((p - .34) / .04) * (1 - clamp((p - .84) / .03)) : clamp((tt - .62) / .1);
    const T = tourState(p), items = [];
    labels.forEach((el, i) => { const k = +el.dataset.part; wpos(k, tmpA); tmpA.project(camera); items.push({ el, i, k, x: (tmpA.x * .5 + .5) * W, y: (-tmpA.y * .5 + .5) * H, w: el.offsetWidth || 140 }); });
    items.forEach(it => { it.side = it.x > W * .5 ? 1 : -1; it.lx = it.side > 0 ? it.x + 46 : it.x - 46 - it.w; if (it.lx + it.w > W - 16) { it.side = -1; it.lx = it.x - 46 - it.w; } if (it.lx < 16) { it.side = 1; it.lx = it.x + 46; } it.ly = it.y; });
    [-1, 1].forEach(sd => { const grp = items.filter(it => it.side === sd).sort((a, b) => a.y - b.y); let last = -1e9; grp.forEach(it => { it.ly = Math.max(it.ly, last + 48, 90); last = it.ly; }); });
    items.forEach(it => {
      const { el, i } = it, hot = T && T.k === it.k, a = T ? (hot ? vis * T.hl : 0) : vis;
      el.style.opacity = a.toFixed(3); el.classList.toggle('hot', !!hot);
      el.style.transform = `translate(${it.lx.toFixed(1)}px, ${(it.ly - 20).toFixed(1)}px)`;
      const Ln = lines[i]; if (!Ln) return;
      Ln.l.setAttribute('x1', it.x.toFixed(1)); Ln.l.setAttribute('y1', it.y.toFixed(1)); Ln.l.setAttribute('x2', (it.side > 0 ? it.lx - 4 : it.lx + it.w + 4).toFixed(1)); Ln.l.setAttribute('y2', it.ly.toFixed(1));
      Ln.l.style.opacity = a.toFixed(3); Ln.c.setAttribute('cx', it.x.toFixed(1)); Ln.c.setAttribute('cy', it.y.toFixed(1)); Ln.c.style.opacity = a.toFixed(3);
    });
  }
  // ---------- панели (full) ----------
  const panels = [...sec.querySelectorAll('.sp-panel')], tour = sec.querySelector('.sp-tour'), deel = sec.querySelector('[data-deel]'), tn = sec.querySelector('[data-tname]'), tx = sec.querySelector('[data-ttext]'), prog = sec.querySelector('.sp-prog'), head = sec.querySelector('.sf-head');
  let lastSeg = -1, lastTour = -1;
  function ui(p) {
    if (!full) return;
    const T = tourState(p), si = segIndex(p), segMap = [0, 1, 2, 3, 4, 5, 6];
    const showPanel = T ? -1 : segMap[si];
    if (showPanel !== lastSeg) { panels.forEach((el, i) => el.classList.toggle('on', i === showPanel)); lastSeg = showPanel; }
    tour.classList.toggle('on', !!T);
    if (T && T.k !== lastTour) { lastTour = T.k; deel.textContent = String(T.k + 1).padStart(2, '0'); tn.textContent = (D.parts[T.k] || [''])[0]; tx.textContent = D.tour[T.k] || ''; }
    if (prog) prog.style.setProperty('--sp', p.toFixed(4));
    if (head) head.style.opacity = (1 - clamp((p - .2) / .05)).toFixed(3);
  }
  // ---------- пружины курсора (аддитивно) ----------
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9);
  let mIn = false, lastMove = 0, hover = -1;
  const sp = { rx: 0, ry: 0, vx: 0, vy: 0 }, lift = new Array(8).fill(0), liftV = new Array(8).fill(0);
  if (!mob && !RM) {
    cv.parentElement.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); mIn = true; lastMove = performance.now(); }, { passive: true });
    cv.parentElement.addEventListener('pointerleave', () => { mIn = false; mouse.set(9, 9); });
  }
  // ---------- прогресс ----------
  function target() {
    if (PFIX !== null) return PFIX;
    const r = sec.getBoundingClientRect(), Hs = r.height - innerHeight; return Hs > 0 ? clamp(-r.top / Hs) : 0;
  }
  function toP(t) { return full ? t : (t < .45 ? SEG.lamps[0] + t / .45 * (SEG.tilt[1] - SEG.lamps[0]) : Math.min(SEG.explode[1] - .002, SEG.tilt[1] + (t - .45) / .33 * (SEG.explode[1] - SEG.tilt[1]))); }
  // ---------- кадр ----------
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  let tProg = -1, TS = 0, last = performance.now(), visible = true, frameN = 0, slowT = 0, fastT = 0, warm = 0, warmGood = 0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '150px' }).observe(sec);
  function applyPose(p, dt, tt) {
    // лампы
    let litSum = 0; const T = tourState(p), fin = ss((p - .945) / .01) * (1 - ss((p - .965) / .02));
    let nearest = -1;
    if (mIn && glassMesh) { ray.setFromCamera(mouse, camera); const hit = ray.intersectObject(glassMesh)[0];
      if (hit) { const lp = mirror.worldToLocal(hit.point.clone()); glint.position.set(lp.x, lp.y, 8); glint.intensity = lerp(glint.intensity, 900, .15); let bd = 1e9; LAMPS.forEach(([x, y], i) => { const d = Math.hypot(x - lp.x, y - lp.y); if (d < bd) { bd = d; nearest = i; } }); }
      else glint.intensity *= .85; } else glint.intensity *= .85;
    for (let i = 0; i < 12; i++) {
      let l = lampLit(i, p); if (!full && p > SEG.lamps[1]) l = 1;
      const flick = PFIX === null && !RM ? 1 - .06 * Math.max(0, Math.sin(TS * 13 + i * 7) * Math.sin(TS * 3.1 + i)) : 1;
      let v = l * flick * (1 + fin * .9 + (i === nearest ? .5 : 0) + (T && T.k === 3 ? T.hl * .4 : 0));
      litSum += l;
      if (mob) { const w = Math.min(1.3, v); shell.setColorAt(i, col.setRGB(.36 + .64 * Math.min(1, w), .3 + .56 * Math.min(1, w), .26 + .22 * w)); const h = halos[i]; if (h) { const dm = parts[3].userData.dim ?? 1; h.material.opacity = Math.min(1, .95 * w) * (.45 + .55 * dm); const sc = 13 + 7 * w; h.scale.set(sc, sc, 1); } } else core.setColorAt(i, col.setRGB(.15 + 5.5 * v, .13 + 3.6 * v, .12 + 1.3 * v));
    }
    (mob ? shell : core).instanceColor.needsUpdate = true;
    lampLight.intensity = (mob ? 520 : 380) * (litSum / 12) * (1 + fin * .6); wallLight.intensity = 4000 * (litSum / 12);
    // наклон и разлёт
    pivot.rotation.x = tiltAmt(p);
    for (let k = 0; k < 8; k++) {
      const e = explodeAmt(k, p), g = parts[k];
      if (PFIX === null && !RM) { const tgt = (hover === k && e > .5 ? 1 : 0) + (T && T.k === k ? T.hl * .6 : 0); liftV[k] += ((tgt - lift[k]) * 190 - liftV[k] * 19) * dt; lift[k] += liftV[k] * dt; }
      else lift[k] = T && T.k === k ? T.hl * .6 : 0;
      g.position.set(EXY[k][0] * e, EXY[k][1] * e + lift[k] * 3, EXP[k] * e + lift[k] * 9);
      const glow = (T && T.k === k ? T.hl : 0) * (k === 0 ? .25 : 1);
      (hl[k] || []).forEach(m => { m.emissive.setRGB(.3 * glow, .19 * glow, .06 * glow); });
      const dimK = T ? (T.k === k ? 1 : 1 - (mob ? .4 : .45) * ss(Math.min(1, (p - SEG.tour[0]) / .015)) * (1 - ss((p - (SEG.tour[1] - .015)) / .015))) : 1;   // r2: остальное приглушить
      if (g.userData.dim !== dimK) { g.userData.dim = dimK; g.traverse(o => { if (o.material && o.material !== M.shell && !o.isSprite) { o.material.transparent = dimK < .999; o.material.opacity = dimK; o.material.depthWrite = dimK > .5; } }); }
    }
    knob.rotation.z = -p * 9 - (T && T.k === 6 ? T.hl * 1.2 : 0);
    // курсор: наклон всего объекта (stiffness 38, damping 8.5)
    const tx = mIn ? mouse.y * -.06 : 0, ty = mIn ? mouse.x * .14 : 0;
    if (PFIX === null && !RM) { sp.vx += ((tx - sp.rx) * 38 - sp.vx * 8.5) * dt; sp.vy += ((ty - sp.ry) * 38 - sp.vy * 8.5) * dt; sp.rx += sp.vx * dt; sp.ry += sp.vy * dt; }
    const idle = PFIX === null && !RM ? 1 : 0;
    root.rotation.set(sp.rx + idle * .015 * Math.sin(TS * .5), sp.ry + idle * .03 * Math.sin(TS * .3), 0);
    root.position.y = idle * .6 * Math.sin(TS * .8);
    // камера
    camAt(p, camPos, camTgt); camera.position.copy(camPos); camera.lookAt(camTgt);
    // hover-деталь (raycast по частям)
    hover = -1;
    if (mIn && explodeAmt(3, p) > .5) { ray.setFromCamera(mouse, camera); const h = ray.intersectObjects(pick, false)[0]; if (h) hover = h.object.userData.k; }
    placeLabels(p, tt); ui(p);
  }
  function reflUpdate() {   // направление отражённого взгляда -> смещение «зала» в стекле (параллакс как у зеркала)
    glassMesh.updateWorldMatrix(true, false); gc.setFromMatrixPosition(glassMesh.matrixWorld); nv.set(0, 0, 1).transformDirection(glassMesh.matrixWorld);
    rv.subVectors(gc, camera.position).normalize().reflect(nv);
    const lx = rv.dot(tmpA.set(1, 0, 0).transformDirection(glassMesh.matrixWorld)), ly = rv.dot(tmpB.set(0, 1, 0).transformDirection(glassMesh.matrixWorld));
    if (reflPhoto) reflTex.offset.set(clamp(.78 + lx * .45, .55, 1), clamp(.12 + ly * .45, 0, .22)); else reflTex.offset.set(clamp(.29 + lx * .55, 0, .58), clamp(.2 + ly * .7, 0, .4));
  }
  function render() { if (composer) composer.render(); else renderer.render(scene, camera); }
  let revealed = !preOn, revealT0 = 0, qLevel = Q.get('q') === '1' ? 1 : 0;
  if (qLevel) { composer = null; }
  function loop(now) {
    requestAnimationFrame(loop);
    const dtr = (now - last) / 1000, dt = Math.min(.05, dtr); last = now;
    if (document.hidden || (!visible && revealed)) return;
    TS += dt; frameN++;
    const tt = target(); tProg = tProg < 0 || PFIX !== null || RM ? tt : tProg + (tt - tProg) * (1 - Math.exp(-5 * dt));
    const idle = Math.abs(tt - tProg) < 1e-4 && performance.now() - lastMove > 1500 && revealed;
    if (idle && frameN % 2) return;           // в покое — 30 fps
    applyPose(toP(tProg), dt, tProg); reflUpdate();
    if (gradePass) gradePass.uniforms.uTime.value = TS;
    render();
    // прелоадер: ровные кадры -> 100%
    if (!revealed) {
      warm++; if (dtr < .034) warmGood++;
      bump(.9 + .1 * Math.min(1, warmGood / 24)); if (performance.now() - preStart > 4000) bump(1);
      if (preDone && !revealT0) { revealT0 = now; try { sessionStorage.setItem('diva-3d', '1'); } catch (e) {} }
      if (revealT0) {
        const k = clamp((now - revealT0) / 1500), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        if (gradePass) gradePass.uniforms.uReveal.value = e;
        pre.style.opacity = gradePass ? String(1 - clamp(k * 3)) : String(1 - e); pre.style.clipPath = gradePass ? '' : `circle(${((1 - e) * 120).toFixed(1)}% at 50% 50%)`;
        if (k >= 1) { revealed = true; pre.classList.remove('on'); document.documentElement.classList.remove('pre3d'); pre.style.opacity = ''; document.documentElement.style.overflow = ''; window.__lenis && window.__lenis.start(); ready(); }
      }
    } else if (!RM) {   // адаптивный DPR
      if (dtr > .04) { slowT += dtr; fastT = 0; } else { fastT += dtr; slowT = Math.max(0, slowT - dtr * .5); }
      if (slowT > 1 && dprScale > .6) { dprScale = Math.max(.6, dprScale - .12); slowT = 0; resize(); }
      else if (slowT > 1.5 && qLevel === 0 && !mob) { qLevel = 1; slowT = 0; composer = null;   // уровень качества 1: без postFX и transmission
        shell.material = new THREE.MeshStandardMaterial({ color: 0xf3ece2, roughness: .5, transparent: true, opacity: .55 }); }
      if (fastT > 4 && dprScale < 1) { dprScale = Math.min(1, dprScale + .06); fastT = 0; resize(); }
    }
  }
  if (document.fonts) document.fonts.ready.then(() => bump(.9)); else bump(.9);
  if (!preOn) { document.documentElement.classList.remove('pre3d'); if (pre) pre.classList.remove('on'); if (full) ready(); }
  requestAnimationFrame(loop);
  window.__spiegel = { pose: p => { applyPose(p, 0, p); render(); }, renderer };
}

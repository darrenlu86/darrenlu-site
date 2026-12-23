import { lift } from './lift.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');

/* ── 湖面與花瓣 ──
   一片平靜的湖，用等距的線畫出來（近疏遠密）。花瓣飄下來，落到水面起一圈漣漪、漂一會兒再淡掉；
   滑鼠經過會起漣漪，也會帶動旁邊的花瓣。 */
const FAR = 3.6, DEPTH = 620;

function water(canvas) {
  const g = canvas.getContext('2d');
  const drops = [];
  const sky = canvas.parentElement.insertBefore(document.createElement('canvas'), canvas.nextSibling), f = sky.getContext('2d');
  sky.className = 'petals'; sky.setAttribute('aria-hidden', 'true');
  let W = 0, H = 0, S = 0, top = 0, ink, petals = [], visible = false, raf = 0, last = 0, then = 0;

  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink = g.createLinearGradient(0, 0, W, 0);
    ink.addColorStop(0, 'rgb(70 126 190 / .4)');
    ink.addColorStop(0.5, 'rgb(70 126 190 / 1)');
    ink.addColorStop(1, 'rgb(70 126 190 / .55)');
    S = canvas.parentElement.clientHeight; top = canvas.offsetTop;
    sky.width = W * dpr; sky.height = S * dpr;
    f.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((W < 700 ? 7 : 13) * (canvas.closest('.hero') ? 1 : 0.6));
    petals = Array.from({ length: n }, (_, i) => petal(i % 5 < 2, true));
  };
  // 畫面高度 ↔ 距離
  const toY = (z) => 14 + ((1 / z - 1 / FAR) / (1 - 1 / FAR)) * (H - 14);
  const toZ = (y) => 1 / (((y - 14) / (H - 14)) * (1 - 1 / FAR) + 1 / FAR);

  const draw = (t) => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = ink;
    g.lineWidth = 1;
    const step = 5, n = H < 260 ? 22 : 34, calm = Math.min(1, H / 380);
    for (let i = 0; i < n; i++) {
      const z = FAR - (i / (n - 1)) * (FAR - 0.92), s = 1 / z, Z = z * DEPTH, y0 = toY(z);
      g.globalAlpha = 0.12 + 0.34 * s;
      g.beginPath();
      for (let x = -step; x <= W + step; x += step) {
        const X = (x - W / 2) * z;
        let h = 7 * Math.sin(X * 0.0042 + Z * 0.006 + t * 0.55) + 5 * Math.sin(X * 0.0071 - Z * 0.011 - t * 0.42) + 3 * Math.sin(X * 0.015 + Z * 0.017 + t * 0.8);
        for (const d of drops) {
          const r = Math.hypot(X - d.X, Z - d.Z), age = t - d.t, front = age * 190 - r;
          if (front > 0 && front < 420) h += d.a * (1 - Math.exp(-front * 0.025)) * Math.sin(front * 0.055) * Math.exp(-front * 0.009) * Math.exp(-age * 0.75);
        }
        x < 0 ? g.moveTo(x, y0 - h * s * calm) : g.lineTo(x, y0 - h * s * calm);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const drop = (x, y, a) => {
    const z = toZ(Math.min(Math.max(y, 24), H));
    drops.push({ X: (x - W / 2) * z, Z: z * DEPTH, t: performance.now() / 1000, a });
    if (drops.length > 7) drops.shift();
  };
  // 一片花瓣：afloat＝已經在水上；scatter＝開場時散在各個高度
  const petal = (afloat, scatter) => {
    const far = Math.random(), land = top + H * (0.1 + far * 0.72);
    // 有樹就從花叢裡落下，沒有樹就從上方飄進來
    const tree = !afloat && !scatter && canvas.parentElement.querySelector('.tree')?.getBoundingClientRect(), o = canvas.parentElement.getBoundingClientRect();
    const from = tree ? { x: tree.left - o.left + tree.width * (0.08 + Math.random() * 0.9), y: tree.top - o.top + tree.height * (0.1 + Math.random() * 0.25) } : { x: W * (0.03 + Math.random() * 0.94), y: -20 };
    return { x: from.x, y: afloat ? land : scatter ? Math.random() * land * 0.9 : from.y, land, afloat, age: scatter ? 2 : 0,
      r: (5 + far * 5) * (W < 700 ? 0.85 : 1), fall: 20 + far * 16, turn: Math.random() * 6.3, seed: Math.random() * 6.3, life: afloat ? 3 + Math.random() * 6 : 0,
      gx: 0, gy: 0, tone: ['#f7b8c8', '#f9cbd7', '#f3a5b9'][Math.floor(Math.random() * 3)] };
  };
  const drift = (t, dt) => {
    f.clearRect(0, 0, W, S);
    petals.forEach((p, i) => {
      if (p.afloat) {
        p.life += dt; p.x += (3 + p.gx * 0.3) * dt; p.turn += dt * 0.08;
        if (p.life > 13) { petals[i] = petal(false, false); return; }
      } else {
        p.age += dt; p.x += (Math.sin(t * 0.8 + p.seed) * 20 - 14 + p.gx) * dt; p.y += (p.fall + Math.sin(t * 1.7 + p.seed) * 9 + p.gy) * dt; p.turn += dt * (0.5 + 0.35 * Math.sin(p.seed));
        if (p.y >= p.land) { p.y = p.land; p.afloat = true; drop(p.x, p.land - top, 7); }
      }
      const calm = Math.exp(-dt * 1.6); p.gx *= calm; p.gy *= calm;
      if (p.x > W + 30) p.x = -20; else if (p.x < -30) p.x = W + 20;
      f.save();
      f.globalAlpha = p.afloat ? Math.min(1, (13 - p.life) / 3) : Math.min(0.95, p.age);
      f.translate(p.x, p.y + (p.afloat ? Math.sin(t * 1.1 + p.seed) * 1.2 : 0));
      if (p.afloat) f.scale(1, 0.42);
      f.rotate(p.turn);
      if (!p.afloat) f.scale(0.35 + 0.65 * Math.abs(Math.cos(t * 1.1 + p.seed)), 1);
      const r = p.r;
      f.beginPath(); f.moveTo(0, r);
      f.bezierCurveTo(-r * 0.85, r * 0.4, -r * 0.85, -r * 0.6, -r * 0.24, -r); f.lineTo(0, -r * 0.7); f.lineTo(r * 0.24, -r);
      f.bezierCurveTo(r * 0.85, -r * 0.6, r * 0.85, r * 0.4, 0, r);
      f.fillStyle = p.tone; f.fill(); f.restore();
    });
  };
  const loop = (now) => {
    const t = now / 1000;
    while (drops.length && t - drops[0].t > 6) drops.shift();
    draw(t);
    drift(t, Math.min(0.05, t - then)); then = t;
    raf = visible && !still.matches ? requestAnimationFrame(loop) : 0;
  };
  const rest = () => { draw(4); drift(4, 0); };
  const wake = () => { if (visible && !raf) { if (still.matches) rest(); else { then = performance.now() / 1000; raf = requestAnimationFrame(loop); } } };

  new ResizeObserver(() => { size(); if (!raf) rest(); }).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(canvas);
  canvas.parentElement.addEventListener('pointermove', (e) => {
    if (still.matches || e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect(), y = e.clientY - r.top, now = performance.now();
    for (const p of petals) {
      const near = 1 - Math.hypot(e.clientX - r.left - p.x, y + top - p.y) / 150;
      if (near > 0) { p.gx = Math.max(-140, Math.min(140, p.gx + e.movementX * near * 5)); p.gy = Math.max(-60, Math.min(60, p.gy + e.movementY * near * 3)); }
    }
    if (y < 0 || now - last < 260) return;
    last = now;
    drop(e.clientX - r.left, y, 11);
  });
}
$$('.water').forEach(water);

/* ── 立體插圖與標誌 ── */
for (const el of $$('.work')) lift($('svg', el), el);
lift($('.island'), $('.hire'));
for (const el of $$('.jobs li')) lift($('svg', el), el);

/* ── 沙盤：清單和小東西互相對應 ── */
const also = $('.also'), hop = lift($('.desk'), also);
const tell = (name) => {
  hop(name);
  for (const b of $$('[data-tell]', also)) b.classList.toggle('on', b.dataset.tell === name);
};
for (const b of $$('[data-tell]', also)) {
  b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && tell(b.dataset.tell));
  b.addEventListener('focus', () => tell(b.dataset.tell));
  b.addEventListener('click', () => tell(b.dataset.tell));
}
for (const g of $$('.desk .thing')) {
  g.addEventListener('pointerenter', () => tell(g.dataset.thing));
  g.addEventListener('click', () => tell(g.dataset.thing));
}
also.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && tell(null));

/* ── 照片：人和沙丘分兩層，跟著游標有一點景深 ── */
const photo = $('.stand');
if (!still.matches) {
  let x = 0, y = 0, gx = 0, gy = 0, on = 0;
  const step = () => {
    x += (gx - x) * 0.08; y += (gy - y) * 0.08;
    photo.style.setProperty('--x', x.toFixed(4)); photo.style.setProperty('--y', y.toFixed(4));
    on = Math.abs(gx - x) + Math.abs(gy - y) > 0.002 ? requestAnimationFrame(step) : 0;
  };
  const go = (a, b) => { gx = a; gy = b; if (!on) on = requestAnimationFrame(step); };
  $('.hero').addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = photo.getBoundingClientRect();
    go(Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * 0.5))), Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (innerHeight * 0.5))));
  });
  $('.hero').addEventListener('pointerleave', () => go(0, 0));
  if (matchMedia('(hover: none)').matches) addEventListener('scroll', () => go(Math.min(1, scrollY / 400) * 0.8, Math.min(1, scrollY / 400)), { passive: true });
}

/* ── 頁首：捲動後墊底色，標出目前在哪一區 ── */
const top = $('.top'), links = $$('.top nav a'), areas = links.map((a) => $(a.hash));
const mark = () => {
  top.classList.toggle('stuck', scrollY > 24);
  let k = -1;
  areas.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.4) k = i; });
  if (scrollY + innerHeight > document.documentElement.scrollHeight - 4) k = areas.length - 1;
  links.forEach((a, i) => (i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
};
addEventListener('scroll', mark, { passive: true });
mark();

/* ── 複製信箱 ── */
const copy = $('#copy');
copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText('hello@darrenlu.com'); copy.textContent = '已複製'; }
  catch { copy.textContent = '請手動選取'; }
  setTimeout(() => (copy.textContent = '複製'), 2000);
});

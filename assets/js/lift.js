/* 插圖平放是平面圖，轉個角度就一層層浮起來。
   每個 <g data-z> 是一片平面，用正投影算出它的位置；data-t 是厚度，data-shadow 會在底下投影。 */
const NS = 'http://www.w3.org/2000/svg';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const rad = Math.PI / 180;

class Scene {
  constructor(svg) {
    const v = svg.viewBox.baseVal;
    [this.pitch0, this.yaw0, this.drop] = (svg.dataset.rest || '44 -16 0').split(' ').map(Number);
    [this.cx, this.cy] = svg.dataset.center ? svg.dataset.center.split(' ').map(Number) : [v.x + v.width / 2, v.y + v.height / 2];
    this.svg = svg;
    this.sway = Number(svg.dataset.sway || 0);
    this.now = { pitch: 0, yaw: 0, k: 0 };
    this.goal = { pitch: 0, yaw: 0, k: 0 };
    this.planes = []; this.wires = []; this.dots = [];
    // 會自己跳起來的小東西：h 是目前高度，to 是目標
    this.things = new Map([...svg.querySelectorAll('[data-thing]')].map((g) => [g.dataset.thing, { g, h: 0, v: 0, to: 0 }]));
    const own = (el) => this.things.get(el.closest('[data-thing]')?.dataset.thing);
    this.own = own;
    for (const g of [...svg.querySelectorAll('[data-z]')]) this.plane(g);
    for (const p of svg.querySelectorAll('[data-wire]')) this.wires.push([p, JSON.parse(p.dataset.wire), own(p)]);
    for (const c of svg.querySelectorAll('[data-dot]')) this.dots.push([c, c.dataset.dot.split(' ').map(Number), own(c)]);
  }
  plane(g) {
    const z = Number(g.dataset.z), t = Number(g.dataset.t || 0);
    const face = g.querySelector('.p'), thing = this.own(g);
    const under = (cls, z, dx = 0, dy = 0) => {
      const c = face.cloneNode(false), w = document.createElementNS(NS, 'g');
      c.setAttribute('class', cls); c.removeAttribute('style');
      w.append(c); g.before(w);
      this.planes.push({ el: w, z, dx, dy, thing: cls === 'shade' ? null : thing });
      return c;
    };
    if (g.dataset.shadow) { const on = Number(g.dataset.shadow), h = z - t - on; under('shade', on, h * 0.2, h * 0.3); }
    if (t) {
      const n = Math.ceil(t / 1.1);
      under('p foot', z - t);
      for (let i = 1; i < n; i++) under('edge', z - t + (t * i) / n);
      if (g.dataset.edge) for (const el of this.planes.slice(-n)) el.el.firstChild.style.fill = el.el.firstChild.style.stroke = g.dataset.edge;
    }
    this.planes.push({ el: g, z, dx: 0, dy: 0, thing });
  }
  draw() {
    const { pitch, yaw, k } = this.now, { cx, cy } = this;
    const c = Math.cos(yaw * rad), s = Math.sin(yaw * rad), ct = Math.cos(pitch * rad), st = Math.sin(pitch * rad);
    const a = c, b = s * ct, m = -s, d = c * ct, y0 = cy + this.drop * k;
    this.svg.style.setProperty('--k', Math.min(1, k).toFixed(3));
    const at = (x, y, z) => [cx + x * a + y * m, y0 + x * b + y * d - z * k * st];
    for (const p of this.planes) {
      const [e, f] = at(p.dx * k - cx, p.dy * k - cy, p.z + (p.thing?.h || 0));
      p.el.setAttribute('transform', `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${m.toFixed(4)} ${d.toFixed(4)} ${e.toFixed(2)} ${f.toFixed(2)})`);
    }
    const pt = (q, t) => at(q[0], q[1], q[2] + (t?.h || 0));
    for (const [el, lines, t] of this.wires) el.setAttribute('d', lines.map((l) => 'M' + l.map((q) => pt(q, t).map((n) => n.toFixed(1)).join(' ')).join('L')).join(''));
    for (const [el, q, t] of this.dots) { const [x, y] = pt(q, t); el.setAttribute('cx', x); el.setAttribute('cy', y); }
  }
  // 游標位置 (-1…1)；null 代表沒有在上面，就跟著捲動微微轉
  aim(x, y) {
    this.hover = x !== null;
    const g = this.goal;
    if (!this.up) { g.pitch = g.yaw = g.k = 0; return; }
    if (this.hover) { g.yaw = this.yaw0 + x * 26; g.pitch = this.pitch0 - y * 16; g.k = this.svg.dataset.calm ? 1 : 1.22; }
    else {
      const r = this.svg.getBoundingClientRect(), v = (r.top + r.height / 2) / innerHeight - 0.5;
      g.yaw = this.yaw0 + v * 16; g.pitch = this.pitch0 - v * 10; g.k = 1;
    }
  }
}

const scenes = new Map();
let raf = 0, last = 0;
function tick(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
  let busy = false;
  for (const s of scenes.values()) {
    if (!s.seen) continue;
    const e = 1 - Math.exp(-dt * (s.hover ? 9 : 4.2));
    const sway = s.up && !s.hover ? Math.sin(t / 2600) * s.sway : 0;
    let d = 0;
    for (const key of ['pitch', 'yaw', 'k']) {
      const g = s.goal[key] + (key === 'yaw' ? sway : 0), diff = g - s.now[key];
      s.now[key] += diff * e; d = Math.max(d, Math.abs(diff) * (key === 'k' ? 40 : 1));
    }
    for (const o of s.things.values()) {
      o.v += ((o.to - o.h) * 190 - o.v * 11) * dt; o.h += o.v * dt;
      d = Math.max(d, Math.abs(o.v) * 0.1, Math.abs(o.to - o.h));
    }
    if (d > 0.02 || s.sway) { s.draw(); busy = true; }
  }
  raf = busy ? requestAnimationFrame(tick) : 0;
}
const wake = () => { if (!raf && !still.matches) { last = performance.now(); raf = requestAnimationFrame(tick); } };

export function lift(svg, host = svg) {
  const s = new Scene(svg);
  scenes.set(svg, s);
  if (still.matches) { Object.assign(s.now, { pitch: s.pitch0, yaw: s.yaw0, k: 1 }); s.draw(); return () => {}; }
  svg.classList.add('ready');
  s.draw();
  new IntersectionObserver(([e]) => {
    s.seen = e.isIntersecting;
    if (!s.up && e.intersectionRatio > 0.45) setTimeout(() => { s.up = true; svg.classList.add('up'); s.aim(null); wake(); }, Number(svg.dataset.wait || 150));
    if (s.seen) { if (!s.hover) s.aim(null); wake(); }
  }, { threshold: [0, 0.5] }).observe(svg);
  host.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !s.up) return;
    const r = host.getBoundingClientRect();
    s.aim(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1); wake();
  });
  host.addEventListener('pointerleave', () => { s.aim(null); wake(); });
  // 讓指定的小東西跳起來，其他的落下
  return (name) => { for (const [k, o] of s.things) o.to = k === name ? 26 : 0; wake(); };
}
addEventListener('scroll', () => { for (const s of scenes.values()) if (s.seen && !s.hover) s.aim(null); wake(); }, { passive: true });

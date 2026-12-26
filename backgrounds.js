/* Spoel Consulting: engineering backgrounds.
   Give any <canvas> a data-art attribute: contours | dither | thermal | airflow | gcode.
   Everything is standard 2D canvas, sized to its box, and holds still for reduced motion. */
{
const INK = [10, 20, 38], BLUE = [77, 133, 255], PALE = [220, 228, 242], WARM = [204, 138, 104];
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BAYER = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,
               3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
// Small repeatable random generator, so the art looks the same on every visit
const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Redraws on resize; if the art moves, runs it only while it is on screen
function mount(cv, art) {
  const ctx = cv.getContext('2d');
  let state = null, W = 0, H = 0, visible = false, raf = 0, last = 0;
  const paint = t => { if (state) { ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); art.draw(ctx, W, H, state, t / 1000); } };
  const loop = t => { raf = 0; if (!visible) return; if (t - last > 32) { last = t; paint(t); } if (!art.done || !art.done(state)) raf = requestAnimationFrame(loop); };
  const start = () => { if (art.moves && !still && visible && !raf) raf = requestAnimationFrame(loop); };
  const resize = new ResizeObserver(() => {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    state = art.setup(W, H, cv, () => paint(performance.now()));
    paint(performance.now()); start();
  });
  resize.observe(cv);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(cv);
}

/* 1. Contours: mode shapes of a vibrating plate, blended slowly from one to the next */
const MODES = [[3, 1], [4, 2], [5, 3], [3, 5], [4, 1]];
let push = 0;
addEventListener('wheel', e => { push += e.deltaY * 0.00025; }, { passive: true });
let lastY = scrollY, touchY = null;
const track = e => { touchY = e.touches.length === 1 ? e.touches[0].clientY : null; };
for (const n of ['touchstart', 'touchend', 'touchcancel']) addEventListener(n, track, { passive: true });
addEventListener('touchmove', e => {
  if (touchY === null || e.touches.length !== 1) return;
  const d = document.documentElement, dy = touchY - e.touches[0].clientY; touchY = e.touches[0].clientY;
  if (d.scrollHeight - d.clientHeight <= 2) push += dy * 0.0004;
}, { passive: true });
addEventListener('scroll', () => { push += (scrollY - lastY) * 0.0004; lastY = scrollY; }, { passive: true });
const contours = {
  moves: true,
  setup(W, H) { const c = Math.max(9, Math.sqrt(W * H / 9000)); const nx = Math.ceil(W / c), ny = Math.ceil(H / c); return { nx, ny, z: new Float32Array((nx + 1) * (ny + 1)), p: push, side: Math.max(W, H) }; },
  draw(ctx, W, H, s, t) {
    s.p += (push - s.p) * 0.06;
    const pos = Math.abs(0.35 + (still ? 0 : t * 0.02) + s.p) % MODES.length, i0 = Math.floor(pos), f = pos - i0, k = f * f * (3 - 2 * f);
    const [a, b] = MODES[i0], [c, d] = MODES[(i0 + 1) % MODES.length], { nx, ny, z } = s, P = Math.PI;
    const dx = W / nx, dy = H / ny, ox = (s.side - W) / 2, oy = (s.side - H) / 2;
    for (let j = 0, n = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, n++) {
      const x = P * (i * dx + ox) / s.side, y = P * (j * dy + oy) / s.side;
      const u = Math.cos(a * x) * Math.cos(b * y) - Math.cos(b * x) * Math.cos(a * y);
      const v = Math.cos(c * x) * Math.cos(d * y) - Math.cos(d * x) * Math.cos(c * y);
      z[n] = u * (1 - k) + v * k;
    }
    ctx.clearRect(0, 0, W, H); ctx.lineWidth = 1;
    for (let l = -7; l <= 7; l++) {
      const L = l * 0.24; ctx.beginPath();
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const n = j * (nx + 1) + i, p = z[n] - L, q = z[n + 1] - L, r = z[n + nx + 2] - L, e = z[n + nx + 1] - L;
        const pts = [];
        if (p > 0 !== q > 0) pts.push([i + p / (p - q), j]);
        if (q > 0 !== r > 0) pts.push([i + 1, j + q / (q - r)]);
        if (e > 0 !== r > 0) pts.push([i + e / (e - r), j + 1]);
        if (p > 0 !== e > 0) pts.push([i, j + p / (p - e)]);
        for (let m = 0; m + 1 < pts.length; m += 2) { ctx.moveTo(pts[m][0] * dx, pts[m][1] * dy); ctx.lineTo(pts[m + 1][0] * dx, pts[m + 1][1] * dy); }
      }
      ctx.strokeStyle = rgba(BLUE, l === 0 ? 0.62 : 0.3); ctx.stroke();
    }
  }
};

/* 2. Dither: the photo from the <img> beside the canvas, in square blueprint dots */
const dither = {
  setup(W, H, cv, repaint) {
    const img = cv.parentElement.querySelector('img'), s = { img };
    if (!img.complete) img.addEventListener('load', repaint, { once: true });
    return s;
  },
  draw(ctx, W, H, { img }) {
    if (!img.complete || !img.naturalWidth) return;
    const cell = (devicePixelRatio || 1) >= 1.5 ? 1.5 : 2, w = Math.ceil(W / cell), h = Math.ceil(H / cell);
    const off = document.createElement('canvas'); off.width = w; off.height = h;
    const o = off.getContext('2d', { willReadFrequently: true });
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
    o.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    const d = o.getImageData(0, 0, w, h).data, g = new Float32Array(w * h), hist = [];
    for (let i = 0; i < g.length; i++) { g[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255; if (i % 7 === 0) hist.push(g[i]); }
    hist.sort((a, b) => a - b);
    const lo = hist[Math.floor(hist.length * 0.03)], hi = hist[Math.floor(hist.length * 0.97)];
    ctx.fillStyle = rgba(INK, 1); ctx.fillRect(0, 0, W, H);
    // Three tones: dark ink, blue, pale highlight
    const paths = [new Path2D(), new Path2D()];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = Math.pow(Math.min(1, Math.max(0, (g[y * w + x] - lo) / (hi - lo))), 1.5) * 1.9;
      const level = Math.floor(v + (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64);
      if (level > 0) paths[Math.min(level, 2) - 1].rect(x * cell, y * cell, cell, cell);
    }
    ctx.fillStyle = rgba(BLUE, 0.85); ctx.fill(paths[0]);
    ctx.fillStyle = rgba(PALE, 0.95); ctx.fill(paths[1]);
  }
};

/* 3. Thermal: a solved steady temperature field between a warm frame and a cold magnet */
const thermal = {
  setup(W, H) {
    const nx = 120, ny = Math.round(nx * H / W), T = new Float32Array(nx * ny).fill(0.5), fixed = new Uint8Array(nx * ny);
    const box = { x0: 0.33, x1: 0.67, y0: 0.36, y1: 0.64 }, wall = 0.05;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const u = (x + 0.5) / nx, v = (y + 0.5) / ny, i = y * nx + x;
      if (u < wall || u > 1 - wall || v < wall * W / H || v > 1 - wall * W / H) { T[i] = 1; fixed[i] = 1; }
      else if (u > box.x0 && u < box.x1 && v > box.y0 && v < box.y1) { T[i] = 0; fixed[i] = 1; }
    }
    // Successive over-relaxation of Laplace's equation
    for (let n = 0; n < 260; n++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const i = y * nx + x; if (!fixed[i]) T[i] += 1.86 * ((T[i - 1] + T[i + 1] + T[i - nx] + T[i + nx]) / 4 - T[i]);
    }
    return { nx, ny, T, box, wall, rnd: seeded(7) };
  },
  draw(ctx, W, H, s) {
    const { nx, ny, T, box } = s, cold = mix(INK, BLUE, 0.62), mid = mix(INK, BLUE, 0.1), warm = mix(INK, WARM, 0.6), rnd = seeded(7);
    const w = Math.round(W), h = Math.round(H), off = document.createElement('canvas'); off.width = w; off.height = h;
    const o = off.getContext('2d'), im = o.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = Math.min(nx - 1.001, Math.max(0, x / w * nx - 0.5)), fy = Math.min(ny - 1.001, Math.max(0, y / h * ny - 0.5));
      const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, n = j * nx + i;
      let t = (T[n] * (1 - a) + T[n + 1] * a) * (1 - b) + (T[n + nx] * (1 - a) + T[n + nx + 1] * a) * b;
      t = Math.min(1, Math.max(0, t + (rnd() - 0.5) * 0.13));
      const c = t < 0.5 ? mix(cold, mid, t * 2) : mix(mid, warm, Math.pow((t - 0.5) * 2, 3.2)), q = (y * w + x) * 4;
      im.data[q] = c[0]; im.data[q + 1] = c[1]; im.data[q + 2] = c[2]; im.data[q + 3] = 255;
    }
    o.putImageData(im, 0, 0); ctx.drawImage(off, 0, 0, W, H);
    const X = u => u * W, Y = v => v * H, in0 = s.wall, inv = s.wall * W / H;
    ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(WARM, 0.95); ctx.strokeRect(X(in0), Y(inv), X(1 - 2 * in0), Y(1 - 2 * inv));
    // Strings, each coloured from its warm end to its cold end
    const r = Math.max(2.4, W / 170);
    const ends = [[in0, inv, box.x0, box.y0], [1 - in0, inv, box.x1, box.y0], [in0, 1 - inv, box.x0, box.y1], [1 - in0, 1 - inv, box.x1, box.y1],
                  [0.42, inv, 0.58, box.y0], [0.58, inv, 0.42, box.y0], [0.42, 1 - inv, 0.58, box.y1], [0.58, 1 - inv, 0.42, box.y1]];
    for (const [a, b, c, d] of ends) {
      const g = ctx.createLinearGradient(X(a), Y(b), X(c), Y(d)); g.addColorStop(0, rgba(mix(WARM, PALE, 0.12), 1)); g.addColorStop(1, rgba(mix(BLUE, PALE, 0.35), 1));
      ctx.strokeStyle = g; ctx.lineWidth = Math.max(1.6, W / 300); ctx.beginPath(); ctx.moveTo(X(a), Y(b)); ctx.lineTo(X(c), Y(d)); ctx.stroke();
      ctx.fillStyle = rgba(mix(WARM, PALE, 0.12), 1); ctx.beginPath(); ctx.arc(X(a), Y(b), r, 0, 7); ctx.fill();
      ctx.fillStyle = rgba(mix(BLUE, PALE, 0.35), 1); ctx.beginPath(); ctx.arc(X(c), Y(d), r, 0, 7); ctx.fill();
    }
    // Magnet: a coil seen side on
    const bx = X(box.x0), by = Y(box.y0), bw = X(box.x1) - bx, bh = Y(box.y1) - by;
    ctx.fillStyle = rgba(INK, 0.55); ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = rgba(BLUE, 0.55); ctx.lineWidth = 1; ctx.beginPath();
    for (let x = bx + bw * 0.12; x <= bx + bw * 0.881; x += bw * 0.04) { ctx.moveTo(x, by); ctx.lineTo(x, by + bh); }
    ctx.stroke(); ctx.strokeStyle = rgba(mix(BLUE, PALE, 0.4), 1); ctx.lineWidth = 1.4; ctx.strokeRect(bx, by, bw, bh);
    for (const e of [0.08, 0.92]) { ctx.beginPath(); ctx.moveTo(bx + bw * e, by); ctx.lineTo(bx + bw * e, by + bh); ctx.stroke(); }
  }
};

/* 4. Airflow: dots seeded by air speed, drifting along the room's two circulation cells */
const airflow = {
  moves: true,
  setup(W, H) {
    const rnd = seeded(21), top = H * 0.17, h = H - top;
    // Stream function: psi = -sin(2 pi x) sin(pi sqrt(y)), fast along the ceiling and up the middle
    const psi = (x, y) => -Math.sin(2 * Math.PI * x) * Math.sin(Math.PI * Math.sqrt(y));
    const vel = (x, y) => { const e = Math.sqrt(Math.max(0.004, y)); return [-Math.sin(2 * Math.PI * x) * Math.PI * Math.cos(Math.PI * e) * 0.5 / e, 2 * Math.PI * Math.cos(2 * Math.PI * x) * Math.sin(Math.PI * e)]; };
    const speed = (x, y) => { const [u, v] = vel(x, y); return Math.hypot(u * W, v * h) / h; };
    const spawn = p => {
      for (let i = 0; i < 60; i++) {
        p.x = rnd(); p.y = rnd(); p.s = speed(p.x, p.y);
        const q = Math.abs(psi(p.x, p.y)) * 9, near = Math.abs(q - Math.round(q));
        if (rnd() < Math.exp(-(near * near) / 0.012) * (0.1 + Math.pow(Math.min(1, p.s / 7), 1.3)) + 0.004) break;
      }
      p.life = 2.5 + rnd() * 3.5; return p;
    };
    const N = Math.round(Math.min(7000, W * H / 24)), dots = Array.from({ length: N }, () => { const p = spawn({}); p.age = rnd() * p.life; return p; });
    return { dots, vel, spawn, top, h, t: 0 };
  },
  draw(ctx, W, H, s, t) {
    const dt = s.t && !still ? Math.min(0.06, t - s.t) : 0; s.t = t;
    ctx.fillStyle = rgba(INK, 1); ctx.fillRect(0, 0, W, H);
    const r = Math.max(1.1, W / 420), bins = [[], [], [], []];
    for (const p of s.dots) {
      if (dt) { const [u, v] = s.vel(p.x, p.y); p.x += u * dt * 0.022; p.y += v * dt * 0.022; p.age += dt;
        if (p.age > p.life || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) { s.spawn(p); p.age = 0; } }
      const a = Math.min(1, p.age / 0.5, (p.life - p.age) / 0.5) * (0.45 + 0.55 * Math.min(1, p.s / 6));
      if (a > 0.06) bins[Math.min(3, Math.floor(a * 4))].push(p);
    }
    bins.forEach((b, i) => { ctx.fillStyle = rgba(i === 3 ? mix(BLUE, PALE, 0.45) : BLUE, 0.3 + i * 0.22); for (const p of b) ctx.fillRect(p.x * W, s.top + p.y * s.h, r, r); });
    // Ceiling line and the unit in section
    const cx = W / 2, hw = W * 0.17, uy = s.top * 0.28, uh = s.top * 0.62;
    ctx.strokeStyle = rgba(BLUE, 0.7); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, s.top * 0.9); ctx.lineTo(cx - hw, s.top * 0.9); ctx.moveTo(cx + hw, s.top * 0.9); ctx.lineTo(W, s.top * 0.9);
    for (let x = 6; x < W; x += 11) if (Math.abs(x - cx) > hw + 4) { ctx.moveTo(x, s.top * 0.9); ctx.lineTo(x + 7, s.top * 0.9 - 7); } ctx.stroke();
    ctx.strokeStyle = rgba(PALE, 0.9); ctx.lineWidth = 1.4; ctx.strokeRect(cx - hw, uy, hw * 2, uh);
    ctx.beginPath(); for (let i = -5; i <= 5; i++) { const x = cx + i * hw * 0.09; ctx.moveTo(x, uy + uh * 0.55); ctx.lineTo(x, uy + uh); }
    for (const e of [-1, 1]) { ctx.moveTo(cx + e * hw * 0.68, uy + uh); ctx.lineTo(cx + e * hw * 0.86, uy + uh * 0.55); } ctx.stroke();
  }
};

/* 5. G-code: a plenum box written in the program that would cut its panels */
function program() {
  const L = 600, B = 300, D = 250, R = 100, out = ['G21 G90 G17', 'M3 S18000'];
  const move = (x, y) => out.push(`G0 X${x} Y${y}`, 'G1 Z-1.2 F900');
  const rect = (x, y, w, h) => { move(x, y); out.push(`G1 X${x + w} F4500`, `G1 Y${y + h}`, `G1 X${x}`, `G1 Y${y}`, 'G0 Z5'); };
  rect(0, 0, L, B); rect(0, B + 10, L, D); rect(0, B + D + 20, L, D); rect(L + 10, 0, D, B); rect(L + 10, B + 10, D, B);
  move(L / 2 - R, B / 2); out.push(`G2 I${R} J0`, 'G0 Z5'); out.push('M5', 'G0 X0 Y0', 'M30');
  return out.map(l => l.replace(/ /g, '')).join(' ') + ' ';
}
const gcode = {
  moves: true, done: s => s.k >= 1,
  setup(W, H) {
    const fs = Math.max(5.4, Math.min(8, W / 74)), cw = fs * 0.62, ch = fs * 1.12, nx = Math.ceil(W / cw), ny = Math.ceil(H / ch), q = 4;
    const off = document.createElement('canvas'); off.width = nx * q; off.height = ny * q; const o = off.getContext('2d', { willReadFrequently: true });
    o.scale(nx * q / W, ny * q / H); o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
    // Oblique box: front face, top, right side, round spigot on the front
    const u = Math.min(W / 1.34, H * 1.22), bw = u * 0.86, bh = u * 0.43, dx = u * 0.3, dy = u * 0.2, x = (W - bw - dx) / 2, y = (H - bh + dy) / 2 + u * 0.01;
    const poly = (c, ...p) => { o.fillStyle = `rgb(${c},${c},${c})`; o.beginPath(); p.forEach(([a, b], i) => i ? o.lineTo(a, b) : o.moveTo(a, b)); o.closePath(); o.fill(); };
    poly(150, [x, y], [x + dx, y - dy], [x + bw + dx, y - dy], [x + bw, y]);
    poly(48, [x + bw, y], [x + bw + dx, y - dy], [x + bw + dx, y + bh - dy], [x + bw, y + bh]);
    poly(92, [x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]);
    o.strokeStyle = '#fff'; o.lineWidth = ch * 0.95; o.lineJoin = 'round'; o.beginPath();
    o.moveTo(x, y); o.lineTo(x + dx, y - dy); o.lineTo(x + bw + dx, y - dy); o.lineTo(x + bw + dx, y + bh - dy); o.lineTo(x + bw, y + bh); o.lineTo(x, y + bh); o.closePath();
    o.moveTo(x, y); o.lineTo(x + bw, y); o.lineTo(x + bw + dx, y - dy); o.moveTo(x + bw, y); o.lineTo(x + bw, y + bh); o.stroke();
    const cx = x + bw * 0.52, cy = y + bh * 0.46, r = bh * 0.31;
    const disc = (c, a, b, R) => { o.fillStyle = `rgb(${c},${c},${c})`; o.beginPath(); o.arc(a, b, R, 0, 7); o.fill(); };
    for (let i = 0; i <= 12; i++) disc(i > 11 ? 255 : 140, cx - i / 12 * dx * 0.24, cy + i / 12 * dy * 0.24, r);
    disc(26, cx - dx * 0.24, cy + dy * 0.24, r * 0.76);
    const d = o.getImageData(0, 0, nx * q, ny * q).data, src = program(), cells = [];
    for (let j = 0, n = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let v = 0; for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) v += d[((j * q + b) * nx * q + i * q + a) * 4];
      v /= q * q * 255; const c = src[n++ % src.length]; if (c !== ' ') cells.push([i * cw, (j + 0.82) * ch, c, v, j / ny]);
    }
    return { cells, fs, k: still ? 1 : 0, t0: 0 };
  },
  draw(ctx, W, H, s, t) {
    if (!still) { if (!s.t0) s.t0 = t; s.k = Math.min(1, (t - s.t0) / 1.6); }
    ctx.fillStyle = rgba(INK, 1); ctx.fillRect(0, 0, W, H); ctx.font = `700 ${s.fs}px "Space Mono", ui-monospace, monospace`;
    for (const [x, y, c, v, row] of s.cells) {
      if (v < 0.12 || row > s.k) ctx.fillStyle = rgba(BLUE, 0.1);
      else ctx.fillStyle = v > 0.7 ? rgba([255, 255, 255], 1) : rgba(mix(BLUE, PALE, Math.max(0, v - 0.4) * 1.6), Math.min(1, 0.2 + v * 1.35));
      ctx.fillText(c, x, y);
    }
  }
};

const ART = { contours, dither, thermal, airflow, gcode };
const go = () => document.querySelectorAll('canvas[data-art]').forEach(cv => mount(cv, ART[cv.dataset.art]));
(document.fonts ? Promise.race([document.fonts.load('700 9px "Space Mono"'), new Promise(r => setTimeout(r, 1200))]) : Promise.resolve()).then(go, go);
}

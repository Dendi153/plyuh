/* Геометрия сцены: лагуна, остров, пирс, виллы над водой, пальмы, лодка.
   Всё строится кодом, внешних моделей и картинок нет. */
(function () {
  'use strict';
  const { sin, cos, sqrt, min, max, abs, floor, exp, pow, hypot, PI } = Math;
  const TAU = PI * 2;
  const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- шум ---------- */
  const PERM = new Float32Array(65536);
  { const r = rng(77); for (let i = 0; i < 65536; i++) PERM[i] = r(); }
  const lat = (x, y) => PERM[((x & 255) | ((y & 255) << 8))];
  function vnoise(x, y) {
    const xi = floor(x), yi = floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
    return mix(mix(lat(xi, yi), lat(xi + 1, yi), u), mix(lat(xi, yi + 1), lat(xi + 1, yi + 1), u), v);
  }
  function fbm(x, y, o) {
    let s = 0, a = .5, n = 0;
    for (let i = 0; i < o; i++) { s += a * vnoise(x, y); n += a; a *= .5; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; }
    return s / n;
  }

  /* Бесшовная текстура: R — облачный шум, G/B — его наклоны, A — ячейки */
  function noiseTexture(N) {
    const h = new Float32Array(N * N), out = new Float32Array(N * N * 4);
    const per = (x, y, p) => PERM[((((x % p) + p) % p) | ((((y % p) + p) % p) << 8)) & 65535];
    const pn = (x, y, p) => {
      const xi = floor(x), yi = floor(y); let u = x - xi, v = y - yi;
      u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
      return mix(mix(per(xi, yi, p), per(xi + 1, yi, p), u), mix(per(xi, yi + 1, p), per(xi + 1, yi + 1, p), u), v);
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0, a = .5, f = 6;
      for (let o = 0; o < 5; o++) { s += a * pn(x / N * f, y / N * f, f); a *= .5; f *= 2; }
      h[y * N + x] = s / .96875;
    }
    const G = 12, r = rng(5), cx = [], cy = [];
    for (let i = 0; i < G * G; i++) { cx.push(r()); cy.push(r()); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 4;
      const l = h[y * N + (x + N - 1) % N], q = h[y * N + (x + 1) % N];
      const d = h[((y + N - 1) % N) * N + x], u = h[((y + 1) % N) * N + x];
      const px = x / N * G, py = y / N * G, ix = floor(px), iy = floor(py);
      let d1 = 9, d2 = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const c = ((iy + j + G) % G) * G + (ix + i + G) % G;
        const dd = hypot(ix + i + cx[c] - px, iy + j + cy[c] - py);
        if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
      }
      out[k] = h[y * N + x]; out[k + 1] = (q - l) * N / 28; out[k + 2] = (u - d) * N / 28; out[k + 3] = d2 - d1;
    }
    return out;
  }

  /* ---------- сборщик мешей: p3 n3 c3 mat uv2 ---------- */
  const M = { WOOD: 0, THATCH: 1, LEAF: 2, GLASS: 3, GROUND: 4, CLOTH: 5, GLOW: 6, CANOPY: 7, BARK: 8 };
  const lin = v => pow(v, 2.2);
  const hex = s => [1, 3, 5].map(i => lin(parseInt(s.substr(i, 2), 16) / 255));
  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = hypot(a[0], a[1], a[2]); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]; };

  class Mesh {
    constructor() { this.v = []; this.i = []; this.n = 0; }
    vert(p, n, c, m, u, w) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], m, u, w); return this.n++; }
    quad(a, b, c, d, col, m, uv) {
      const n = norm(cross(sub(b, a), sub(d, a))); uv = uv || [0, 0, 1, 0, 1, 1, 0, 1];
      const k = this.vert(a, n, col, m, uv[0], uv[1]); this.vert(b, n, col, m, uv[2], uv[3]);
      this.vert(c, n, col, m, uv[4], uv[5]); this.vert(d, n, col, m, uv[6], uv[7]);
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    tri(a, b, c, col, m, uv) {
      const n = norm(cross(sub(b, a), sub(c, a)));
      const k = this.vert(a, n, col, m, uv[0], uv[1]); this.vert(b, n, col, m, uv[2], uv[3]); this.vert(c, n, col, m, uv[4], uv[5]);
      this.i.push(k, k + 1, k + 2);
    }
    /* коробка: центр, полуразмеры, оси; длинная сторона получает волокна */
    boxAx(o, X, Y, Z, col, m) {
      const P = (x, y, z) => [0, 1, 2].map(i => o[i] + X[i] * x + Y[i] * y + Z[i] * z);
      const lx = hypot(...X), ly = hypot(...Y), lz = hypot(...Z);
      const f = (a, b, c, d, u, w) => { // u вдоль волокна
        if (u >= w) this.quad(a, b, c, d, col, m, [0, 0, u, 0, u, w, 0, w]); else this.quad(a, b, c, d, col, m, [0, 0, 0, u, w, u, w, 0]);
      };
      f(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), lx * 2, lz * 2);
      f(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), lx * 2, lz * 2);
      f(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), lx * 2, ly * 2);
      f(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), lx * 2, ly * 2);
      f(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), lz * 2, ly * 2);
      f(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), lz * 2, ly * 2);
    }
    box(x0, y0, z0, x1, y1, z1, col, m = 0) {
      this.boxAx([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, 0, 0], [0, (y1 - y0) / 2, 0], [0, 0, (z1 - z0) / 2], col, m);
    }
    beam(a, b, w, h, col, m = 0) {
      const d = sub(b, a), L = hypot(...d), D = norm(d);
      let s = abs(D[1]) > .95 ? [1, 0, 0] : norm(cross([0, 1, 0], D));
      const u = norm(cross(D, s));
      this.boxAx([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], shade(D, L / 2), shade(u, h / 2), shade(s, w / 2), col, m);
    }
    /* труба по точкам с радиусами */
    tube(pts, rad, seg, col, m) {
      const base = this.n; let len = 0;
      for (let k = 0; k < pts.length; k++) {
        const D = norm(sub(pts[min(k + 1, pts.length - 1)], pts[max(k - 1, 0)]));
        const s = norm(cross(abs(D[1]) > .99 ? [0, 0, 1] : [0, 1, 0], D)), u = cross(D, s);
        if (k) len += hypot(...sub(pts[k], pts[k - 1]));
        for (let j = 0; j <= seg; j++) {
          const a = j / seg * TAU, n = [0, 1, 2].map(i => s[i] * cos(a) + u[i] * sin(a));
          this.vert(add(pts[k], n, rad[k]), n, col, m, len, j / seg);
        }
      }
      const w = seg + 1;
      for (let k = 0; k < pts.length - 1; k++) for (let j = 0; j < seg; j++) {
        const a = base + k * w + j; this.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    }
    /* крыша из колец-суперэллипсов */
    loft(rings, seg, col, m, cx = 0, cz = 0) {
      const w = seg + 1, base = this.n, P = [];
      rings.forEach(([a, b, y]) => {
        for (let j = 0; j <= seg; j++) {
          const t = j / seg * TAU, c = cos(t), s = sin(t), e = .42;
          P.push([cx + a * Math.sign(c) * pow(abs(c), e), y, cz + b * Math.sign(s) * pow(abs(s), e)]);
        }
      });
      const N = P.map(() => [0, 0, 0]), I = [];
      for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < seg; j++) {
        const a = k * w + j, q = [a, a + w, a + 1, a + 1, a + w, a + w + 1]; I.push(...q);
        for (let t = 0; t < 6; t += 3) {
          const n = cross(sub(P[q[t + 1]], P[q[t]]), sub(P[q[t + 2]], P[q[t]]));
          for (let z = 0; z < 3; z++) N[q[t + z]] = add(N[q[t + z]], n);
        }
      }
      for (let k = 0; k < rings.length; k++) {
        const n = add(N[k * w], N[k * w + seg]); N[k * w] = n; N[k * w + seg] = n;
        for (let j = 0; j <= seg; j++) {
          const p = P[k * w + j], u = abs(p[0] - cx) > abs(p[2] - cz) * rings[k][0] / rings[k][1] ? p[2] : p[0];
          this.vert(p, norm(N[k * w + j]), col, m, u, p[1]);
        }
      }
      I.forEach(q => this.i.push(base + q));
    }
    done() { const r = { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; this.v = this.i = null; return r; }
  }

  /* ---------- рельеф ---------- */
  const ISLETS = [[15.5, 15, 4.4, 3.5], [-33, -30, 5.2, 3.6]];
  function ground(x, z) {
    const dx = (x + 30) / 260, dz = (z + 330) / 215;
    const e = 1 - sqrt(dx * dx + dz * dz) + (fbm(x * .013 + 7, z * .013 + 3, 3) - .5) * .13;
    let h;
    if (e > 0) {
      h = 1.9 * ss(0, .055, e) + 44 * ss(.05, .55, e) * (.25 + fbm(x * .016, z * .016, 4));
    } else {
      const q = -e;
      h = -2.0 * ss(0, .07, q) - .9 * (fbm(x * .05 + 40, z * .05, 3) - .5) * ss(.02, .1, q);
      h += 1.75 * exp(-pow((q - .80) / .035, 2)) * (.65 + .5 * fbm(x * .04, z * .04, 2));
      h -= 36 * ss(.83, 1.06, q);
    }
    const vx = x + 250, vz = z + 930, r = hypot(vx, vz), ang = Math.atan2(vz, vx);
    const cone = max(0, 1 - r / 520);
    let vol = 205 * pow(cone, 1.75) * (1 + .16 * (fbm(ang * 3.2 + 20, r * .006, 3) - .5) * 2);
    if (r < 26) vol -= (26 - r) * .55 * (.6 + .4 * sin(ang));
    h = max(h, vol + (vol > 3 ? 0 : -99));
    for (const [ix, iz, s, a] of ISLETS) {
      const d2 = (x - ix) ** 2 + (z - iz) ** 2;
      if (d2 < s * s * 14) h += a * exp(-d2 / (2 * s * s));
    }
    return h;
  }

  function terrain() {
    const NX = 230, NZ = 250, m = new Mesh();
    const X = [], Z = [];
    for (let i = 0; i <= NX; i++) { const u = i / NX * 2 - 1; X.push(-4 + 62 * u + 980 * pow(abs(u), 4.2) * Math.sign(u)); }
    for (let j = 0; j <= NZ; j++) { const u = j / NZ * 2 - 1; Z.push(-26 + 96 * u + (u < 0 ? -1420 : 260) * pow(abs(u), 4.2)); }
    const H = []; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) H.push(ground(X[i], Z[j]));
    const sand = hex('#f3e2bd'), wet = hex('#d9c596'), jungle = hex('#2f6b34'), dark = hex('#174a2e'), rock = hex('#5b6a5a'), coral = hex('#4b5a45');
    const mx = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const k = j * (NX + 1) + i, h = H[k], x = X[i], z = Z[j];
      const i0 = max(i - 1, 0), i1 = min(i + 1, NX), j0 = max(j - 1, 0), j1 = min(j + 1, NZ);
      const n = norm([-(H[j * (NX + 1) + i1] - H[j * (NX + 1) + i0]) / (X[i1] - X[i0]), 1, -(H[j1 * (NX + 1) + i] - H[j0 * (NX + 1) + i]) / (Z[j1] - Z[j0])]);
      let c;
      if (h < .15) {
        c = mx(sand, wet, ss(-.6, .1, h));
        c = mx(c, coral, ss(.56, .66, fbm(x * .085 + 3, z * .085 + 8, 3)) * ss(-.8, -1.7, h) * .8);
      } else {
        c = mx(wet, sand, ss(.1, .5, h));
        c = mx(c, mx(dark, jungle, fbm(x * .06, z * .06, 3)), ss(1.5, 2.6, h + fbm(x * .2, z * .2, 2) - .4));
        c = mx(c, rock, ss(90, 170, h) * .8);
      }
      m.vert([x, h, z], n, c, M.GROUND, x, z);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + NX + 1; m.i.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return m.done();
  }

  /* ---------- пирс ---------- */
  const DECK = 1.2;
  const pierX = z => 7.2 + 4.6 * sin((z + 4) / 34) * ss(16, -60, z) - max(0, -z - 70) * .05;
  const VILLAS = [ // [z вдоль пирса, сторона, отступ, поворот]
    [-6, 1, 8.2, -.10], [-19, -1, 8.4, .16], [-31, 1, 8.4, -.05], [-43, -1, 8.6, .10],
    [-56, 1, 8.4, 0], [-68, -1, 8.6, .06], [-81, 1, 8.4, 0], [-93, -1, 8.6, 0]
  ];
  function pier() {
    const m = new Mesh(), r = rng(11);
    const W1 = hex('#a9835a'), W2 = hex('#8a6640'), W3 = hex('#5f452c'), rope = hex('#d8c49a'), lamp = hex('#ffcf8a');
    const at = z => { const d = norm([pierX(z - .5) - pierX(z + .5), 0, -1]); return { o: [pierX(z), DECK, z], d, s: [-d[2], 0, d[0]] }; };
    for (let z = 30; z > -121; z -= .235) {
      const { o, d, s } = at(z), w = 1.22 + (r() - .5) * .05, k = .78 + r() * .4;
      m.boxAx([o[0], DECK - .035 + (r() - .5) * .014, o[2]], shade(s, w), [0, .035, 0], shade(d, .105), shade(r() < .5 ? W1 : W2, k), M.WOOD);
    }
    for (let z = 30; z > -118; z -= 3.4) {
      const a = at(z), b = at(z - 3.4);
      for (const q of [-1, 1]) {
        const p = add(a.o, a.s, q * 1.16), p2 = add(b.o, b.s, q * 1.16);
        m.beam([p[0], DECK - .19, p[2]], [p2[0], DECK - .19, p2[2]], .12, .2, W3);
        m.tube([[p[0], -3.6, p[2]], [p[0], DECK + .92, p[2]]], [.115, .095], 9, shade(W3, 1.15), M.BARK);
        const top = [p[0], DECK + .82, p[2]], tp2 = [p2[0], DECK + .82, p2[2]], pts = [];
        for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([mix(top[0], tp2[0], t), DECK + .82 - .2 * 4 * t * (1 - t), mix(top[2], tp2[2], t)]); }
        m.tube(pts, pts.map(() => .02), 5, rope, M.CLOTH);
      }
      m.beam([a.o[0] - a.s[0] * 1.1, DECK - .3, a.o[2] - a.s[2] * 1.1], [a.o[0] + a.s[0] * 1.1, DECK - .3, a.o[2] + a.s[2] * 1.1], .1, .14, W3);
    }
    let q = -1;
    for (let z = 23.2; z > -112; z -= 6.8) { // фонари
      const a = at(z), p = add(a.o, a.s, (q = -q) * 1.16);
      m.box(p[0] - .1, DECK + .95, p[2] - .1, p[0] + .1, DECK + 1.2, p[2] + .1, lamp, M.GLOW);
      m.box(p[0] - .15, DECK + 1.2, p[2] - .15, p[0] + .15, DECK + 1.25, p[2] + .15, W3);
      m.box(p[0] - .13, DECK + .91, p[2] - .13, p[0] + .13, DECK + .95, p[2] + .13, W3);
    }
    for (const [z, side, off] of VILLAS) { // мостки к виллам
      const a = at(z), n = 24, L = off - 1.2 - 3.3;
      for (let i = 0; i < n; i++) {
        const c = add(a.o, a.s, side * (1.25 + (i + .5) / n * L));
        m.boxAx([c[0], DECK - .04, c[2]], shade(a.d, .75), [0, .035, 0], shade(a.s, L / n / 2 * .9), shade(W1, .75 + r() * .4), M.WOOD);
      }
      for (const e of [-1, 1]) {
        const s0 = add(add(a.o, a.s, side * 1.2), a.d, e * .68), s1 = add(add(a.o, a.s, side * (1.25 + L)), a.d, e * .68), c = add(s0, sub(s1, s0), .5);
        m.beam([s0[0], DECK - .17, s0[2]], [s1[0], DECK - .17, s1[2]], .1, .18, W3);
        m.tube([[c[0], -3.6, c[2]], [c[0], DECK, c[2]]], [.1, .1], 7, W3, M.BARK);
      }
    }
    return m.done();
  }

  /* ---------- вилла ---------- */
  function villa() {
    const m = new Mesh(), r = rng(3);
    const W1 = hex('#a67c50'), W2 = hex('#7b5735'), W3 = hex('#4f3823'), wall = hex('#b98d5c'), th = hex('#b58a5a'), white = hex('#f6efe2'), sun = hex('#f6b63a'), lamp = hex('#ffc680');
    const D = 1.3;
    for (let x = -3.4; x < 4.75; x += .24) m.box(x, D - .07, -3.7, x + .215, D + (r() - .5) * .012, 3.7, shade(r() < .5 ? W1 : W2, .8 + r() * .35));
    for (const z of [-3.66, -1.2, 1.2, 3.66]) m.box(-3.4, D - .32, z - .07, 4.8, D - .07, z + .07, W3);
    for (const x of [-3.42, 4.8]) m.box(x - .05, D - .32, -3.72, x + .05, D + .02, 3.72, W3);
    for (const x of [-3, -.4, 2.1, 4.5]) for (const z of [-3.3, 0, 3.3]) m.tube([[x, -3.8, z], [x, D - .1, z]], [.15, .13], 9, W3, M.BARK);
    // стены: доски, окна, двери
    const Y0 = D, Y1 = 3.85;
    for (const s of [-1, 1]) {
      const z = s * 2.6;
      m.box(-2.6, Y0, min(z, z - s * .08), 1.6, Y1, max(z, z - s * .08), shade(W3, .8));
      for (let x = -2.6; x < 1.58; x += .155) if (x < -1.55 || x > .72) m.box(x, Y0, min(z, z + s * .05), x + .125, Y1, max(z, z + s * .05), shade(wall, .8 + r() * .35));
      const a = [-1.45, Y0 + .12, z + s * .03], b = [.7, Y0 + .12, z + s * .03], c = [.7, Y1 - .25, z + s * .03], d = [-1.45, Y1 - .25, z + s * .03];
      if (s > 0) m.quad(a, b, c, d, lamp, M.GLASS); else m.quad(b, a, d, c, lamp, M.GLASS);
      for (const x of [-1.5, -.42, .7]) m.box(x - .045, Y0, min(z, z + s * .09), x + .045, Y1, max(z, z + s * .09), W2);
      for (const y of [Y0 + .06, Y1 - .2]) m.box(-1.5, y - .05, min(z, z + s * .09), .7, y + .05, max(z, z + s * .09), W2);
    }
    m.box(-2.6, Y0, -2.6, -2.5, Y1, 2.6, wall); m.box(-2.68, Y0, -.55, -2.6, 3.45, .55, W2);
    m.quad([1.6, Y0 + .08, 2.5], [1.6, Y0 + .08, -2.5], [1.6, Y1 - .2, -2.5], [1.6, Y1 - .2, 2.5], lamp, M.GLASS);
    for (const z of [-2.55, -1.28, 0, 1.28, 2.55]) m.box(1.57, Y0, z - .05, 1.68, Y1, z + .05, W2);
    m.box(1.57, Y1 - .22, -2.6, 1.68, Y1 - .12, 2.6, W2);
    // шторы
    for (const z of [-2.35, 2.35]) m.box(1.62, Y0 + .1, z - .2, 1.7, Y1 - .25, z + .2, white, M.CLOTH);
    // столбы террасы и балки
    for (const z of [-3.25, 3.25]) {
      for (const x of [-3, .2, 3.35]) m.box(x - .08, D, z - .08, x + .08, 3.95, z + .08, W2);
      m.box(-3.5, 3.78, z - .08, 3.6, 3.95, z + .08, W2);
    }
    for (const x of [-3, .2, 3.35]) m.box(x - .07, 3.8, -3.3, x + .07, 3.94, 3.3, W2);
    // двухъярусная крыша из алант-алант
    m.loft([[4.35, 4.35, 3.52], [4.5, 4.5, 3.6], [4.42, 4.42, 3.82], [3.6, 3.6, 4.32], [2.75, 2.8, 4.98], [2.3, 2.4, 5.45]], 44, th, M.THATCH, .15, 0);
    m.loft([[2.62, 2.74, 5.22], [2.68, 2.8, 5.3], [2.55, 2.66, 5.5], [1.75, 1.95, 6.45], [.95, 1.25, 7.55], [.35, .72, 8.35], [.1, .5, 8.5]], 44, shade(th, 1.08), M.THATCH, .15, 0);
    m.loft([[4.3, 4.3, 3.54], [2.2, 2.2, 4.3], [.1, .1, 4.5]], 28, shade(W2, .55), M.WOOD, .15, 0);
    m.beam([.15, 8.5, -.62], [.15, 8.5, .62], .16, .16, W3);
    m.tube([[.15, 8.5, 0], [.15, 8.72, 0], [.15, 8.8, 0], [.15, 9.15, 0]], [.09, .13, .05, .01], 8, W3, M.BARK);
    // перила, лестница в воду
    for (const s of [-1, 1]) {
      for (const x of [1.9, 3.35, 4.7]) m.box(x - .045, D, s * 3.62 - .045, x + .045, D + .85, s * 3.62 + .045, W2);
      m.box(1.9, D + .8, s * 3.62 - .05, 4.75, D + .87, s * 3.62 + .05, W1);
      m.box(1.9, D + .4, s * 3.62 - .025, 4.75, D + .45, s * 3.62 + .025, W1);
    }
    for (const z of [1.65, 2.55]) m.beam([4.75, D + .05, z], [6.1, -1.2, z], .07, .14, W2);
    for (let i = 0; i < 6; i++) { const t = (i + .6) / 6; m.box(4.75 + 1.35 * t - .13, D - 2.45 * t, 1.65, 4.75 + 1.35 * t + .13, D - 2.45 * t + .05, 2.55, W1); }
    // шезлонги и балийский зонт
    for (const z of [-2.3, -.7]) {
      m.box(2.5, D + .22, z - .33, 4.2, D + .3, z + .33, W1); m.box(2.55, D + .3, z - .3, 3.75, D + .4, z + .3, white, M.CLOTH);
      m.beam([2.75, D + .38, z], [2.1, D + .85, z], .6, .1, white, M.CLOTH);
      for (const x of [2.6, 4.05]) m.box(x, D, z - .3, x + .08, D + .24, z + .3, W2);
    }
    m.tube([[3.2, D, -1.5], [3.2, D + 2.35, -1.5]], [.035, .03], 6, W2, M.BARK);
    const ur = []; for (let j = 0; j <= 20; j++) { const a = j / 20 * TAU; ur.push([cos(a), sin(a)]); }
    for (let j = 0; j < 20; j++) {
      const [c0, s0] = ur[j], [c1, s1] = ur[j + 1], col = j % 4 < 2 ? sun : white;
      const R = 1.25, y = D + 1.92, A = [3.2 + c0 * R, y, -1.5 + s0 * R], B = [3.2 + c1 * R, y, -1.5 + s1 * R], T = [3.2, D + 2.42, -1.5];
      m.tri(A, B, T, col, M.CLOTH, [0, 0, 1, 0, .5, 1]);
      m.quad([A[0], y - .2, A[2]], [B[0], y - .2, B[2]], B, A, shade(col, .9), M.CLOTH);
    }
    // тёплые фонарики
    for (const [x, z] of [[2.2, 3.1], [2.2, -3.1], [-2.8, 3.1], [-2.8, -3.1]]) { m.box(x - .09, 3.3, z - .09, x + .09, 3.55, z + .09, lamp, M.GLOW); m.box(x - .01, 3.55, z - .01, x + .01, 3.85, z + .01, W3); }
    return m.done();
  }

  /* ---------- пальма ---------- */
  function palm(seed, fronds, leaflets, wide, lean) {
    const m = new Mesh(), r = rng(seed), H = 7.6;
    const g1 = hex('#4f8f2f'), g2 = hex('#2f6f2d'), g3 = hex('#8aa83c'), bark = hex('#8d7657');
    const P = [], R = [];
    for (let i = 0; i <= 11; i++) { const t = i / 11; P.push([lean * pow(t, 1.7), -.6 + (H + .6) * (t - .06 * sin(t * PI)), .25 * sin(t * 3)]); R.push(mix(.25, .12, pow(t, .7)) + (i ? 0 : .08)); }
    m.tube(P, R, 9, bark, M.BARK);
    const top = P[11];
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + r(), c = [top[0] + cos(a) * .24, top[1] - .2 - r() * .15, top[2] + sin(a) * .24]; m.tube([[c[0], c[1] - .13, c[2]], [c[0], c[1] - .06, c[2]], [c[0], c[1] + .06, c[2]], [c[0], c[1] + .13, c[2]]], [.03, .12, .12, .03], 7, shade(g3, .7), M.BARK); }
    for (let f = 0; f < fronds; f++) {
      const a = f * 2.39996 + r() * .3, k = f / fronds, el = mix(1.25, -.35, pow(k, .8)) + (r() - .5) * .2, L = 3.5 * (.85 + r() * .3), bend = 1.25 + r() * .5;
      const out = [cos(a), 0, sin(a)], side = [-sin(a), 0, cos(a)], N = 14, rib = [], dir = [];
      let p = top.slice();
      for (let i = 0; i <= N; i++) {
        const s = i / N, e = el - bend * pow(s, 1.25), d = [out[0] * cos(e), sin(e), out[2] * cos(e)];
        rib.push(p); dir.push(d); p = add(p, d, L / N);
      }
      const col = [0, 1, 2].map(i => mix(k > .8 ? g3[i] : g1[i], g2[i], r() * .7));
      for (let i = 0; i < N; i++) { const w0 = .035 * (1 - i / N) + .008, w1 = .035 * (1 - (i + 1) / N) + .008; m.quad(add(rib[i], side, -w0), add(rib[i], side, w0), add(rib[i + 1], side, w1), add(rib[i + 1], side, -w1), g3, M.LEAF, [i / N, 0, i / N, 0, (i + 1) / N, 0, (i + 1) / N, 0]); }
      for (let q = 0; q < leaflets; q++) for (const e of [-1, 1]) {
        const s = .08 + .91 * (q + (e > 0 ? .5 : 0)) / leaflets, i = min(N - 1, floor(s * N)), t = s * N - i, b = add(rib[i], sub(rib[i + 1], rib[i]), t), d = dir[i];
        const up = norm(cross(side, d)), l = 1.0 * pow(sin(PI * (.13 + .8 * s)), .75) * (.9 + r() * .2);
        const v = norm([0, 1, 2].map(j => side[j] * e * .82 + d[j] * .6 + Math.abs(up[1]) * 0 - (j === 1 ? .30 + r() * .15 : 0)));
        const mid = add(b, v, l * .45), tip = add(add(b, v, l), [0, -1, 0], l * .22), wd = shade(d, wide);
        const c = shade(col, .85 + r() * .35), a0 = add(mid, wd, -1), a1 = add(mid, wd, 1);
        const n = norm(add(shade(cross(v, d), e), [0, .4, 0])), u = [s, 0, s, .5, s, .5, s, 1];
        const k0 = m.vert(b, n, c, M.LEAF, u[0], u[1]); m.vert(a0, n, c, M.LEAF, u[2], u[3]); m.vert(a1, n, c, M.LEAF, u[4], u[5]); m.vert(tip, n, c, M.LEAF, u[6], u[7]);
        m.i.push(k0, k0 + 1, k0 + 2, k0 + 1, k0 + 3, k0 + 2);
      }
    }
    return m.done();
  }

  function canopy() { // кусты и кроны
    const m = new Mesh(), S = 14, R = 9, c = hex('#2f7a35');
    for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) {
      const a = i / S * TAU, b = j / R * PI * .62, n = [cos(a) * sin(b), cos(b), sin(a) * sin(b)];
      const k = .8 + .42 * fbm((n[0] + 2) * 2.2, (n[2] + n[1] + 2) * 2.2, 3);
      m.vert([n[0] * k, n[1] * k * .85, n[2] * k], norm([n[0], n[1] + .25, n[2]]), shade(c, .7 + .5 * n[1]), M.CANOPY, n[0], n[2]);
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; m.i.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
    return m.done();
  }

  function jukung() { // балийская лодка с балансирами
    const m = new Mesh(), hull = hex('#f4f0e4'), band = hex('#1794a8'), red = hex('#e0234c'), bam = hex('#d9b56c'), wood = hex('#6b4a2c'), sail = [hex('#ffb52e'), hex('#e0234c'), hex('#f7f2e6')];
    const N = 18, sec = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N * 2 - 1, w = .36 * pow(1 - pow(abs(t), 2.6), .6) + .02, lift = .55 * pow(abs(t), 3), L = 2.9 * t;
      sec.push([[L, .42 + lift, -w], [L, .16 + lift * .9, -w * .86], [L, -.18 + lift * .8, -w * .3], [L, -.18 + lift * .8, w * .3], [L, .16 + lift * .9, w * .86], [L, .42 + lift, w]]);
    }
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < 5; j++) m.quad(sec[i][j], sec[i + 1][j], sec[i + 1][j + 1], sec[i][j + 1], j === 0 || j === 4 ? band : j === 2 ? red : hull, M.CLOTH);
      const lo = p => [p[0], p[1] - .12, p[2] * .9]; m.quad(lo(sec[i][5]), lo(sec[i + 1][5]), lo(sec[i + 1][0]), lo(sec[i][0]), wood, M.WOOD);
    }
    for (const x of [-1.1, 1.1]) m.tube([[x, .1, -1.9], [x, .55, -1.3], [x, .62, 0], [x, .55, 1.3], [x, .1, 1.9]], [.035, .04, .045, .04, .035], 6, bam, M.CLOTH);
    for (const z of [-1.9, 1.9]) m.tube([[-2.3, .16, z], [-1.6, .06, z], [1.8, .06, z], [2.5, .2, z]], [.03, .07, .07, .03], 7, bam, M.CLOTH);
    m.tube([[.5, .3, 0], [.5, 3.1, 0]], [.05, .035], 6, wood, M.BARK);
    const A = [1.9, .95, .12], B = [-2.3, 4.7, .1], C = [-2.0, 1.0, .5];
    m.beam(A, B, .05, .05, bam, M.CLOTH); m.beam(A, C, .045, .045, bam, M.CLOTH);
    const K = 7, pt = (s, t) => { const p = add(A, sub(B, A), s), q = add(A, sub(C, A), s), o = add(p, sub(q, p), t); o[2] += .55 * sin(PI * s) * sin(PI * t); return o; };
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) m.quad(pt(i / K, j / K), pt((i + 1) / K, j / K), pt((i + 1) / K, (j + 1) / K), pt(i / K, (j + 1) / K), sail[j % 3], M.CLOTH);
    return m.done();
  }

  /* ---------- размещение: x y z масштаб | поворот фаза оттенок качка ---------- */
  function layout() {
    const r = rng(21), villas = [], near = [], far = [], bush = [];
    for (const [z, side, off, yaw] of VILLAS) {
      const dx = pierX(z - .5) - pierX(z + .5), nx = pierX(z) + side * off;
      villas.push([nx, 0, z + side * off * dx, 1, (side > 0 ? 0 : PI) + yaw, r() * 6, 1, 0]);
    }
    const put = (arr, x, z, s, yaw, t = 1) => arr.push([x, ground(x, z) - .1, z, s, yaw, r() * 6, t, 0]);
    put(near, 16.4, 13.2, .95, PI * 1.2); put(near, 18.2, 16.8, 1.1, .3);
    put(near, -33.6, -29.2, 1.1, .4); put(near, -31.2, -31.2, .92, PI * 1.8); put(near, -35.2, -32.4, .98, PI * .8);
    let g = 0;
    while (far.length < 95 && g++ < 4000) { const x = -250 + r() * 450, z = -105 - r() * 120, h = ground(x, z); if (h > 1.0 && h < 9 && abs(x - pierX(-118)) > 4) put(far, x, z, .85 + r() * .7, r() * TAU, .8 + r() * .4); }
    g = 0;
    while (bush.length < 1500 && g++ < 16000) { const x = -300 + r() * 540, z = -112 - r() * 210, h = ground(x, z); if (h > 1.9 && abs(x - pierX(-118)) > 5) put(bush, x, z, 1.7 + 3.6 * r() * r() + (z < -170 ? 1 : 0), r() * TAU, .55 + r() * .75); }
    for (const [ix, iz] of ISLETS) for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() * 2.4; put(bush, ix + cos(a) * d, iz + sin(a) * d, .35 + r() * .55, r() * TAU, 1 + r() * .4); }
    const boat = [[-19, 0, -24, 1.2, .35, 0, 1, 1], [-4, 0, -58, 1.1, 2.6, 2, 1, 1]];
    const lean = [[10.6, -1.2, 14.6, .92, PI * .98, 1, 1.05, 0]];
    return { villas, near, far, bush, boat, lean };
  }

  window.World = { rng, clamp, mix, ss, noiseTexture, terrain, pier, villa, palm, canopy, jukung, layout, ground, pierX };
})();

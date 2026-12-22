/* Движок сцены: рендер, камера, заставка, всплески. Наружу отдаёт window.Scene */
(function () {
  'use strict';
  const W = window.World, S = window.Shaders, { clamp, mix, ss } = W;
  const { sin, cos, tan, sqrt, min, max, abs, floor, exp, pow, hypot, PI, random } = Math;
  const TAU = PI * 2;

  /* ---------- математика ---------- */
  const v3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  };
  function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
  function persp(fy, as, n, f) { const t = 1 / tan(fy / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
  function view(eye, F, R, U) { return new Float32Array([R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -v3.dot(R, eye), -v3.dot(U, eye), v3.dot(F, eye), 1]); }
  const SUN = v3.norm([-.64, .47, -.61]);

  let gl, cv, hooks = {}, P = {}, geo = {}, tex = {}, fb = {}, ok = false, dead = false;
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
  const ND = mobile ? 12 : 20;
  const st = { t: 0, last: 0, scroll: 0, scrollTo: 0, px: 0, py: 0, mx: 0, my: 0, calm: false, slow: false, intro: null, scale: 1, frames: 0, acc: 0, fps: 60, skip: 0, still: false };
  const drops = new Float32Array(ND * 4), dropA = new Float32Array(ND * 2); let dropI = 0, trailI = 0;
  const parts = [], crowns = [], later = [];
  const partBuf = new Float32Array(900 * 8), crownBuf = new Float32Array(12 * 8);

  /* ---------- GL-помощники ---------- */
  function program(vs, fs) {
    const p = gl.createProgram(), mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); return h; };
    p.sh = [mk(gl.VERTEX_SHADER, vs), mk(gl.FRAGMENT_SHADER, fs)]; gl.linkProgram(p); return p;
  }
  function finish(p, name) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader ' + name + ': ' + p.sh.map(h => gl.getShaderInfoLog(h)).join('\n') + gl.getProgramInfoLog(p));
    p.u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); p.u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
  }
  function mesh(m, inst) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 2, 10]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 48, o * 4); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
    instBuf(new Float32Array((inst || [[0, 0, 0, 1, 0, 0, 1, 0]]).flat()), gl.STATIC_DRAW);
    return { vao, n: m.i.length, k: inst ? inst.length : 1 };
  }
  function instBuf(data, use) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use);
    [4, 5].forEach((l, i) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(l, 1); });
    return b;
  }
  function flat(data, idx, inst) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
    return { vao, n: idx.length, buf: inst ? instBuf(inst, gl.DYNAMIC_DRAW) : null };
  }
  function target(w, h, depth, mip) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let d = null; if (depth) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); }
    return { t, f, d, w, h };
  }
  function drop(o) { if (!o) return; if (o.t) gl.deleteTexture(o.t); if (o.d) gl.deleteRenderbuffer(o.d); if (o.c) gl.deleteRenderbuffer(o.c); gl.deleteFramebuffer(o.f); }

  function resize() {
    const dpr = min(devicePixelRatio || 1, mobile ? 1.6 : 1.5), w = max(2, floor(cv.clientWidth * dpr * st.scale)), h = max(2, floor(cv.clientHeight * dpr * st.scale));
    if (cv.width === w && cv.height === h && fb.scene) return;
    cv.width = w; cv.height = h; [fb.scene, fb.ms, fb.refl, ...(fb.bloom || [])].forEach(drop);
    fb.scene = target(w, h);
    const ms = { w, h, f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() };
    const sm = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), n = min(sm && sm.length ? sm[0] : 0, mobile ? 2 : 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms.f);
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ms.c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ms.d);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer');
    fb.ms = ms; const k = mobile ? .5 : .6; fb.refl = target(max(2, floor(w * k)), max(2, floor(h * k)), true);
    fb.bloom = []; let bw = w, bh = h; for (let i = 0; i < 5; i++) { bw = max(2, bw >> 1); bh = max(2, bh >> 1); fb.bloom.push(target(bw, bh)); }
  }

  /* ---------- запуск ---------- */
  async function start(canvas, h) {
    cv = canvas; hooks = h || {};
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return false;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; dead = true; hooks.lost && hooks.lost(); });
    const par = gl.getExtension('KHR_parallel_shader_compile');
    try {
      P = {
        obj: program(S.OBJ_VS, S.OBJ_FS), depth: program(S.OBJ_VS, S.DEPTH_FS), sky: program(S.FULL_VS, S.SKY_FS), water: program(S.WATER_VS, S.WATER_FS(ND)),
        drop: program(S.DROP_VS, S.DROP_FS), crown: program(S.CROWN_VS, S.CROWN_FS), cloud: program(S.FULL_VS, S.CLOUD_FS(mobile ? 22 : 44)),
        down: program(S.FULL_VS, S.DOWN_FS), up: program(S.FULL_VS, S.UP_FS), post: program(S.FULL_VS, S.POST_FS)
      };
      gl.flush();
      const N = 256, nz = W.noiseTexture(N);
      tex.noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex.noise); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.FLOAT, nz); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, mobile ? 2 : 8);
      const L = W.layout();
      const steps = [
        () => geo.terrain = mesh(W.terrain()), () => geo.pier = mesh(W.pier()), () => geo.villa = mesh(W.villa(), L.villas),
        () => geo.palm = mesh(W.palm(4, 22, 26, .042, 1.9), L.near), () => geo.palmFar = mesh(W.palm(9, 14, 11, .10, 1.4), L.far),
        () => geo.lean = mesh(W.palm(6, 24, 30, .036, 6.2), L.lean), () => geo.bush = mesh(W.canopy(), L.bush), () => geo.boat = mesh(W.jukung(), L.boat)
      ];
      for (const s of steps) { s(); await new Promise(r => setTimeout(r)); }
      geo.water = flat([-1, -1, 1, -1, 1, 1, -1, 1], [0, 1, 2, 0, 2, 3]);
      geo.drop = flat([-1, -1, 1, -1, 1, 1, -1, 1], [0, 1, 2, 0, 2, 3], partBuf);
      const cvx = [], ci = [], A = 72, B = 7; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) cvx.push(i / A, j / B);
      for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; ci.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
      geo.crown = flat(cvx, ci, crownBuf); geo.full = gl.createVertexArray(); gl.bindVertexArray(null);
      if (par) { const all = Object.values(P); for (let i = 0; i < 900 && !all.every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 10)); }
      for (const k in P) finish(P[k], k);
      if (dead) return false;
      shadowPass(); resize();
    } catch (e) { console.warn('Сцена не запустилась:', e.message); return false; }
    ok = true; st.last = performance.now(); addEventListener('resize', () => ok && resize());
    requestAnimationFrame(loop); return true;
  }

  function shadowPass() {
    const F = [-SUN[0], -SUN[1], -SUN[2]], R = v3.norm(v3.cross(F, [0, 1, 0])), U = v3.cross(R, F);
    let b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (const x of [-27, 36]) for (const y of [-3, 10]) for (const z of [-108, 32]) { const p = [x, y, z], q = [v3.dot(p, R), v3.dot(p, U), v3.dot(p, F)]; for (let i = 0; i < 3; i++) { b[i * 2] = min(b[i * 2], q[i]); b[i * 2 + 1] = max(b[i * 2 + 1], q[i]); } }
    const sx = 2 / (b[1] - b[0]), sy = 2 / (b[3] - b[2]), sz = 2 / (b[5] - b[4] + 60), ox = -(b[1] + b[0]) / 2 * sx, oy = -(b[3] + b[2]) / 2 * sy, oz = -(b[5] + b[4]) / 2 * sz;
    tex.svp = new Float32Array([R[0] * sx, U[0] * sy, F[0] * sz, 0, R[1] * sx, U[1] * sy, F[1] * sz, 0, R[2] * sx, U[2] * sy, F[2] * sz, 0, ox, oy, oz, 1]);
    const N = 2048, t = tex.shadow = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, N, N);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.viewport(0, 0, N, N); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    const p = P.depth; gl.useProgram(p); gl.uniformMatrix4fv(p.u.uVP, false, tex.svp); gl.uniform1f(p.u.uTime, 0); gl.uniform1f(p.u.uSway, 1);
    ['pier', 'villa', 'palm', 'lean', 'bush'].forEach(k => draw(geo[k])); gl.deleteFramebuffer(f);
  }
  function draw(g) { gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0, g.k); }
  function full() { gl.bindVertexArray(geo.full); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function bind(p, name, unit, t) { if (!p.u[name]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u[name], unit); }

  /* ---------- камера ---------- */
  // ключи: горизонтальный экран | вертикальный
  const lerpA = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
  function hero() {
    const as = cv.clientWidth / cv.clientHeight, k = clamp((as - .55) / 1.05);
    return { e: lerpA([-1.2, 4.6, 25], [-3.4, 4.0, 21.5], k), d: lerpA([.20, -.205, -1], [.17, -.115, -1], k), f: mix(60, 46, ss(0, 1, k)) };
  }
  const deep = { e: [-7, 11.5, 13], d: [.10, -1.35, -1], f: 50 };
  const PATH = [ // время, позиция, направление
    [0, [70, 392, 640], [-.30, -.10, -1]], [1.5, [56, 376, 560], [-.28, -.13, -1]], [2.5, [36, 318, 420], [-.18, -.30, -1]],
    [3.25, [14, 214, 292], [-.03, -.62, -1]], [4.25, [-10, 62, 128], [.10, -.42, -1]], [5.15, [-10, 5.0, 52], [.26, -.06, -1]]
  ];
  const INTRO = 6.5;
  function hermite(keys, t, idx) {
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h), z = keys[i - 1], y = keys[i + 2];
    return a[idx].map((p, j) => {
      const m0 = z ? (b[idx][j] - z[idx][j]) / (b[0] - z[0]) : (b[idx][j] - p) / h, m1 = y ? (y[idx][j] - p) / (y[0] - a[0]) : 0, u2 = u * u, u3 = u2 * u;
      return p * (2 * u3 - 3 * u2 + 1) + m0 * h * (u3 - 2 * u2 + u) + b[idx][j] * (3 * u2 - 2 * u3) + m1 * h * (u3 - u2);
    });
  }
  function camera() {
    const H = hero(); let e, d, f = H.f, roll = 0;
    if (st.intro) {
      const t = st.intro.t, keys = [...PATH, [INTRO, H.e, H.d]]; e = hermite(keys, t, 1); d = hermite(keys, t, 2);
      f = mix(H.f, H.f + 16, ss(2.2, 3.4, t) * (1 - ss(4.8, INTRO, t))); roll = -.16 * ss(2.4, 3.6, t) * (1 - ss(3.9, 5.2, t));
      e[1] = max(e[1], 1.6);
    } else {
      const k = st.scroll; e = lerpA(H.e, deep.e, k); d = lerpA(H.d, deep.d, k); f = mix(H.f, deep.f, k);
      if (!st.calm) { const m = 1 - k * .6; e[0] += st.mx * .55 * m + sin(st.t * .23) * .12; e[1] += -st.my * .28 * m + sin(st.t * .41) * .06; d[0] += st.mx * .022 * m; d[1] += -st.my * .008 * m; }
    }
    const F = v3.norm(d); let R = v3.norm(v3.cross(F, [0, 1, 0])), U = v3.cross(R, F);
    if (roll) { const c = cos(roll), s = sin(roll), R2 = [0, 1, 2].map(i => R[i] * c + U[i] * s); U = [0, 1, 2].map(i => U[i] * c - R[i] * s); R = R2; }
    const as = cv.width / cv.height, th = tan(f * PI / 360);
    return { e, F, R, U, as, th, fr: R.map(x => x * th * as), fu: U.map(x => x * th), vp: mul(persp(f * PI / 180, as, .3, 9000), view(e, F, R, U)) };
  }
  let cam = null;

  /* ---------- всплески ---------- */
  const water = [];
  function ripple(x, z, scale, amp, foam, weak) {
    // слабые следы курсора живут в своей трети буфера и не вытесняют настоящие всплески
    const cut = floor(ND * .4); let i;
    if (weak) { i = trailI; trailI = (trailI + 1) % cut; } else { i = cut + dropI; dropI = (dropI + 1) % (ND - cut); }
    drops.set([x, z, st.t, scale], i * 4); dropA.set([amp, foam], i * 2);
  }
  function burst(x, z, s, power) {
    const k = st.calm ? .35 : 1, n = floor((mobile ? 110 : 210) * power * k), sd = random();
    ripple(x, z, s, .95 * power, 1.25 * power);
    crowns.push({ x, z, s: s * (.7 + .3 * power), t: 0, d: .74 + .12 * power, sd, h: 1.05 * power });
    if (crowns.length > 12) crowns.shift();
    for (let i = 0; i < n && parts.length < 890; i++) {
      const a = random() * TAU, q = random(), up = (1.7 + 4.4 * pow(random(), 1.6)) * sqrt(power), out = (.35 + 1.75 * q * q) * sqrt(power), r = .22 + random() * .2;
      parts.push({ x: cos(a) * r, y: .05 + random() * .1, z: sin(a) * r, vx: cos(a) * out, vy: up, vz: sin(a) * out, r: (.013 + .046 * pow(random(), 3.2)) * (1 - .3 * q), X: x, Z: z, s, a: 1, w: random() * .05, big: 0 });
    }
    // обратная струя: поднимается из центра и падает второй волной
    later.push({ t: .20, f() { const j = st.calm ? 5 : 16; for (let i = 0; i < j && parts.length < 890; i++) { const u = i / j; parts.push({ x: (random() - .5) * .05, y: 0, z: (random() - .5) * .05, vx: (random() - .5) * .22, vy: (1.5 + 3.4 * u) * sqrt(power), vz: (random() - .5) * .22, r: mix(.085, .055, u) * (.8 + random() * .4), X: x, Z: z, s, a: 1, w: 0, big: i === j - 1 ? 1 : 0 }); } } });
  }
  function stepSplash(dt) {
    for (let i = later.length; i--;) { const l = later[i]; if ((l.t -= dt) <= 0) { later.splice(i, 1); l.f(); } }
    for (let i = parts.length; i--;) {
      const p = parts[i]; if (p.w > 0) { p.w -= dt; continue; }
      p.vy -= 7.4 * dt; const dr = 1 - .5 * dt; p.vx *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0 && p.vy < 0) {
        if (p.big) { ripple(p.X + p.x * p.s, p.Z + p.z * p.s, p.s * .55, .62, .5); hooks.plop && hooks.plop(.35, st.panX || 0); }
        else if (p.r > .034 && random() < .22) ripple(p.X + p.x * p.s, p.Z + p.z * p.s, p.s * .24, .34, .12, true);
        parts[i] = parts[parts.length - 1]; parts.pop();
      }
    }
    for (let i = crowns.length; i--;) if ((crowns[i].t += dt) > crowns[i].d) crowns.splice(i, 1);
  }
  function rayAt(cx, cy) {
    const r = cv.getBoundingClientRect(), x = (cx - r.left) / r.width * 2 - 1, y = 1 - (cy - r.top) / r.height * 2;
    const d = [0, 1, 2].map(i => cam.F[i] + cam.fr[i] * x + cam.fu[i] * y); if (d[1] > -.004) return null;
    const t = -cam.e[1] / d[1]; return { x: cam.e[0] + d[0] * t, z: cam.e[2] + d[2] * t, dist: t * hypot(...d), sx: x };
  }
  const px4 = new Float32Array(4);
  function isWater(cx, cy) { // спрашиваем у кадра, вода ли под пальцем
    const r = cv.getBoundingClientRect(), x = floor((cx - r.left) / r.width * cv.width), y = floor((1 - (cy - r.top) / r.height) * cv.height);
    px4[3] = NaN; gl.bindFramebuffer(gl.FRAMEBUFFER, fb.scene.f); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, px4);
    return !(px4[3] <= 300); // видеокарта не дала прочитать кадр: верим лучу, он уже попал в воду
  }
  function splash(cx, cy) {
    if (!ok || !cam || st.intro) return false;
    const h = rayAt(cx, cy); if (!h || h.dist > 420 || !isWater(cx, cy)) return false;
    const s = clamp(h.dist * .098, .9, 20); st.panX = clamp(h.sx, -1, 1) * .7;
    burst(h.x, h.z, s, 1); hooks.plop && hooks.plop(1, st.panX); return true;
  }
  let lx = 0, ly = 0;
  function trail(cx, cy) {
    if (!ok || !cam || st.intro || st.calm || hypot(cx - lx, cy - ly) < 46) return; lx = cx; ly = cy;
    const h = rayAt(cx, cy); if (h && h.dist < 70) ripple(h.x, h.z, clamp(h.dist * .016, .16, 1.1), .30, 0, true);
  }

  /* ---------- кадр ---------- */
  function common(p, eye) { const u = p.u; gl.uniform1f(u.uTime, st.t); gl.uniform3fv(u.uSun, SUN); gl.uniform3fv(u.uCam, eye); bind(p, 'uNoise', 0, tex.noise); }
  function rays(p, c, m) { gl.uniform3fv(p.u.uF, m ? [c.F[0], -c.F[1], c.F[2]] : c.F); gl.uniform3fv(p.u.uR, m ? [c.fr[0], -c.fr[1], c.fr[2]] : c.fr); gl.uniform3fv(p.u.uU, m ? [c.fu[0], -c.fu[1], c.fu[2]] : c.fu); }
  function scene(c, mirror) {
    const eye = mirror ? [c.e[0], -c.e[1], c.e[2]] : c.e; let vp = c.vp;
    if (mirror) { vp = new Float32Array(vp); for (let i = 4; i < 8; i++) vp[i] = -vp[i]; }
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
    let p = P.sky; gl.useProgram(p); common(p, eye); rays(p, c, mirror); full();
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    p = P.obj; gl.useProgram(p); common(p, eye); gl.uniformMatrix4fv(p.u.uVP, false, vp); gl.uniformMatrix4fv(p.u.uSVP, false, tex.svp); gl.uniform1f(p.u.uSway, 1); gl.uniform1f(p.u.uMirror, mirror ? 1 : 0); bind(p, 'uShadow', 3, tex.shadow);
    ['villa', 'pier', 'palm', 'lean', 'palmFar', 'boat', 'bush', 'terrain'].forEach(k => draw(geo[k]));
  }
  function resolve() { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb.scene.f); gl.blitFramebuffer(0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
  function render() {
    const c = cam = camera(), w = cv.width, h = cv.height, I = st.intro;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.refl.f); gl.viewport(0, 0, fb.refl.w, fb.refl.h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); scene(c, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.ms.f); gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); scene(c, false); resolve();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.ms.f);
    let p = P.water; gl.useProgram(p); common(p, c.e); rays(p, c); gl.uniformMatrix4fv(p.u.uVP, false, c.vp); gl.uniform2f(p.u.uRes, w, h); gl.uniform1f(p.u.uWind, 1);
    gl.uniform4fv(p.u.uDrop, drops); gl.uniform2fv(p.u.uDropA, dropA); bind(p, 'uScene', 1, fb.scene.t); bind(p, 'uRefl', 2, fb.refl.t);
    gl.bindVertexArray(geo.water.vao); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0);
    gl.enable(gl.BLEND); gl.depthMask(false);
    if (parts.length || crowns.length) {
      resolve(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.ms.f); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      if (crowns.length) {
        crowns.forEach((q, i) => crownBuf.set([q.x, 0, q.z, q.s, q.t, q.d, q.sd, q.h], i * 8));
        p = P.crown; gl.useProgram(p); common(p, c.e); gl.uniform3fv(p.u.uR, c.fr); gl.uniformMatrix4fv(p.u.uVP, false, c.vp); gl.uniform2f(p.u.uRes, w, h); bind(p, 'uScene', 1, fb.scene.t);
        gl.bindVertexArray(geo.crown.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.crown.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, crownBuf, 0, crowns.length * 8);
        gl.drawElementsInstanced(gl.TRIANGLES, geo.crown.n, gl.UNSIGNED_INT, 0, crowns.length);
      }
      let n = 0; for (const q of parts) if (q.w <= 0 && n < 900) { partBuf.set([q.X + q.x * q.s, max(q.y * q.s, 0.01), q.Z + q.z * q.s, q.r * q.s, q.vx, q.vy, q.vz, .95], n * 8); n++; }
      if (n) {
        p = P.drop; gl.useProgram(p); common(p, c.e); gl.uniformMatrix4fv(p.u.uVP, false, c.vp); gl.uniform2f(p.u.uRes, w, h); bind(p, 'uScene', 1, fb.scene.t);
        gl.bindVertexArray(geo.drop.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.drop.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, partBuf, 0, n * 8); gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0, n);
      }
    }
    const cl = I ? 1 - ss(3.5, 4.4, I.t) : 0;
    if (cl > 0) { gl.disable(gl.DEPTH_TEST); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); p = P.cloud; gl.useProgram(p); common(p, c.e); rays(p, c); gl.uniform1f(p.u.uCloud, cl); gl.uniform1f(p.u.uSeed, (st.frames % 64) * 5.588); full(); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); resolve();
    // свечение
    p = P.down; gl.useProgram(p); let src = fb.scene;
    fb.bloom.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.uniform2f(p.u.uPx, 1 / src.w, 1 / src.h); gl.uniform1f(p.u.uKnee, i ? 0 : 1.15); bind(p, 'uT', 1, src.t); full(); src = b; });
    p = P.up; gl.useProgram(p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = fb.bloom.length - 1; i > 0; i--) { const a = fb.bloom[i], b = fb.bloom[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.uniform2f(p.u.uPx, .5 / a.w, .5 / a.h); bind(p, 'uT', 1, a.t); full(); }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); p = P.post; gl.useProgram(p); bind(p, 'uT', 1, fb.scene.t); bind(p, 'uB', 2, fb.bloom[0].t);
    gl.uniform2f(p.u.uRes, w, h); gl.uniform1f(p.u.uTime, st.t); gl.uniform1f(p.u.uExp, 1.0);
    const it = I ? I.t : 99; gl.uniform1f(p.u.uLit, ss(0, .35, it)); gl.uniform1f(p.u.uOpen, I ? ss(.25, 1.15, it) : 1); gl.uniform1f(p.u.uZoom, it > 2.75 ? 99 : exp(2.35 * pow(ss(1.1, 2.75, it), 1.35)));
    full();
  }
  function loop(now) {
    if (!ok) return; requestAnimationFrame(loop);
    const raw = (now - st.last) / 1000; if (st.slow && (st.skip ^= 1)) return; st.last = now;
    const dt = min(raw, .05); tick(dt); if (!st.still) render(); st.frames++;
    // если устройство не тянет, понижаем разрешение сцены
    if (raw < .25 && !st.slow && document.visibilityState === 'visible') {
      st.acc += raw; st.n = (st.n || 0) + 1;
      if (st.acc > 1.2) { st.fps = st.n / st.acc; st.acc = st.n = 0; if (st.fps < 44 && st.scale > .5 && performance.now() > st.t0 + 1500) { st.scale = max(.5, st.scale * .84); resize(); } }
    }
  }
  st.t0 = performance.now();
  function tick(dt) {
    st.t += dt * (st.calm ? .45 : 1); const k = 1 - exp(-dt * 4.5);
    st.scroll += (st.scrollTo - st.scroll) * (st.calm ? 1 : k); st.mx += (st.px - st.mx) * k * .5; st.my += (st.py - st.my) * k * .5;
    stepSplash(dt);
    const I = st.intro; if (!I) return; I.t += dt;
    if (I.t > 4.7 && I.t < 5.9 && I.t > (I.w || 0)) { I.w = I.t + .09; const e = cam.e; ripple(e[0] + cam.F[0] * 5 + (random() - .5), e[2] + cam.F[2] * 5, .5, .5, .25, true); } // след от полёта над водой
    hooks.intro && hooks.intro(min(1, I.t / INTRO), cam ? cam.e[1] : 390);
    if (I.t >= INTRO) endIntro();
  }
  function endIntro() {
    st.intro = null; cam = camera(); hooks.introEnd && hooks.introEnd();
  }
  // большой приветственный всплеск там, где на экране открытая вода
  function welcome(cx, cy) { const h = cam && rayAt(cx, cy); if (h) { burst(h.x, h.z, clamp(h.dist * .085, .8, 6), 1.15); } }

  window.Scene = {
    start, splash, trail, welcome,
    playIntro() { st.intro = { t: 0 }; st.last = performance.now(); },
    skipIntro() { if (st.intro) endIntro(); },
    scroll(v) { st.scrollTo = v; if (st.intro) st.scroll = v; }, pointer(x, y) { st.px = x; st.py = y; },
    calm(v) { st.calm = v; }, slow(v) { st.slow = v; },
    get alive() { return ok; }, get playing() { return !!st.intro; }, get state() { return st; },
    /* для проверки: поставить заставку на момент t и нарисовать кадр */
    debug: { frame(t, dt) { if (t != null) { st.intro = { t }; } if (dt) tick(dt); render(); }, st, parts, crowns, get cam() { return cam; }, render, tick }
  };
})();

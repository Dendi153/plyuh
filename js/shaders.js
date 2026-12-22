/* Шейдеры сцены (GLSL ES 3.00) */
(function () {
  'use strict';
  const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
`;

  const COMMON = `
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uSun, uCam;
const vec3 SUNC = vec3(3.5, 2.75, 1.95);
float sq(float x){ return x*x; }

vec3 skyBase(vec3 d){
  float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  float side = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * .5 + .5;
  vec3 c = mix(vec3(.24, .60, .80), vec3(.045, .25, .56), 1. - exp(-y * 2.6));
  vec3 hc = mix(vec3(.58, .82, .92), vec3(1.42, 1.06, .70), pow(side, 3.));
  c = mix(c, hc, exp(-y * 9.5) * .9);
  c += vec3(1.2, .62, .26) * pow(s, 7.) * .28 + vec3(1.6, 1., .55) * pow(s, 90.) * .7;
  return c;
}
vec3 sky(vec3 d){
  vec3 c = skyBase(d);
  float s = max(dot(d, uSun), 0.);
  c += vec3(26., 19., 11.) * smoothstep(.99935, .99975, s);
  if(d.y > .005){
    vec2 p = d.xz / (d.y + .16) * .105 + vec2(uTime * .0011, 0.);
    vec2 l = normalize(uSun.xz) * .018;
    float w = texture(uNoise, p * .45 + .3).r;
    float n = texture(uNoise, p).r * .62 + texture(uNoise, p * 2.7 + .2).r * .26 + texture(uNoise, p * 6.1).r * .12;
    float m = texture(uNoise, p + l).r * .62 + texture(uNoise, p * 2.7 + l + .2).r * .26 + .06;
    float k = n + (w - .5) * .55;
    float a = smoothstep(.50, .70, k) * smoothstep(.0, .16, d.y);
    float lit = clamp(.62 + (n - m) * 5., 0., 1.);
    vec3 cc = mix(vec3(.62, .70, .82), vec3(1.55, 1.34, 1.14), lit) * (1. + .5 * pow(s, 5.));
    c = mix(c, cc, a * .88);
  }
  return c;
}
float ridge(vec2 p){ return 1. - abs(texture(uNoise, p).r * 2. - 1.); }
float caustic(vec2 p){
  float t = uTime * .016;
  vec2 w = vec2(texture(uNoise, p * .05 + t).r, texture(uNoise, p * .05 - t + .4).r) * .12;
  float a = texture(uNoise, p * .062 + w + vec2(t, t * .6)).a, b = texture(uNoise, p * .051 - w.yx - vec2(t * .7, t)).a;
  return pow(clamp(1. - min(a, b) * 1.25, 0., 1.), 5.) * 2.4;
}
`;

  /* ---- объекты ---- */
  const OBJ_VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aUV;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB;
uniform mat4 uVP; uniform float uTime, uSway;
out vec3 vW, vN, vC; out vec2 vUV; flat out int vM;
void main(){
  float c = cos(iB.x), s = sin(iB.x);
  vec3 p = aP * iA.w, n = aN;
  if(iB.w > 0.){ // лодка качается
    float a = sin(uTime * .9 + iB.y) * .045, b = sin(uTime * .7 + iB.y * 2.) * .03;
    p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz; p.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xy;
    p.y += sin(uTime * .8 + iB.y) * .05;
  }
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
  vec3 w = p + iA.xyz;
  vM = int(aC.a + .5);
  if(vM == 2){
    float f = aUV.x * aUV.x * uSway, h = uTime * 1.1 + iB.y + aP.x * .5;
    w += vec3(sin(h) * .20 + sin(h * 2.3 + aP.z) * .06, sin(h * 1.4 + aP.z) * .14, cos(h * .8) * .12) * f;
    w.y += sin(uTime * 4.2 + aP.x * 5. + aP.z * 4.) * .03 * aUV.y * uSway;
  }
  vW = w; vN = n; vC = aC.rgb * iB.z; vUV = aUV;
  gl_Position = uVP * vec4(w, 1.);
}`;

  const OBJ_FS = HEAD + COMMON + `
in vec3 vW, vN, vC; in vec2 vUV; flat in int vM;
uniform highp sampler2DShadow uShadow; uniform mat4 uSVP; uniform float uMirror;
out vec4 o;
float shadow(vec3 w, vec3 n){
  vec4 q = uSVP * vec4(w + n * .06, 1.); vec3 p = q.xyz * .5 + .5;
  if(p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return 1.;
  float s = 0., e = 1. / 2048.; p.z -= .0009;
  s += texture(uShadow, p + vec3(-e, -e * .4, 0.)); s += texture(uShadow, p + vec3(e, e * .4, 0.));
  s += texture(uShadow, p + vec3(-e * .4, e, 0.)); s += texture(uShadow, p + vec3(e * .4, -e, 0.));
  return s * .25;
}
void main(){
  if(uMirror > .5 && vW.y < .0) discard;
  vec3 V = uCam - vW; float dist = length(V); V /= dist;
  vec3 N = normalize(vN); if(dot(N, V) < 0. && vM != 2) N = -N;
  vec3 base = vC; float spec = 0., wrap = 0., emis = 0., ao = 1.;
  if(vM == 0){
    float g = texture(uNoise, vec2(vUV.x * .11, vUV.y * 2.3) + vW.xz * .013).r;
    float f = texture(uNoise, vec2(vUV.x * .5, vUV.y * 9.)).r;
    base *= .62 + g * .5 + f * .28; spec = .10;
    base = mix(base, base * vec3(.55, .62, .55), smoothstep(.55, .0, vW.y));
  } else if(vM == 1){
    float g = texture(uNoise, vec2(vUV.x * 1.9, vUV.y * .10)).r, f = texture(uNoise, vec2(vUV.x * 5.1, vUV.y * .33 + .4)).r;
    float w = texture(uNoise, vW.xz * .09).r;
    float l = fract(vUV.y * 1.7 + g * .22);
    base *= (.40 + g * .72 + f * .42) * mix(.80, 1.06, smoothstep(0., .10, l)); base *= .82 + .4 * texture(uNoise, vec2(vUV.x * 11., vUV.y * .5)).r;
    base = mix(base, base * vec3(.72, .78, .74), smoothstep(.4, .75, w) * .7);
    N = normalize(N + vec3(g - .5, 0., f - .5) * .8); wrap = .25;
  } else if(vM == 2){
    wrap = .35; spec = .22; base *= .85 + .3 * vUV.x;
  } else if(vM == 4){
    float n1 = texture(uNoise, vW.xz * .012).r, n2 = texture(uNoise, vW.xz * .11).r, n3 = texture(uNoise, vW.xz * .9).r;
    if(vW.y > 1.4){
      vec2 g = texture(uNoise, vW.xz * .022).gb * 1.0 + texture(uNoise, vW.xz * .006).gb * 1.3;
      float k = smoothstep(1.4, 5., vW.y);
      N = normalize(N + vec3(-g.x, 0., -g.y) * k * .8); base *= mix(1., .55 + n1 * .5 + n2 * .5, k);
    } else {
      vec2 rp = texture(uNoise, vW.xz * vec2(.10, .035) + n1 * .2).gb;
      N = normalize(N + vec3(rp.x, 0., rp.y) * .16); base *= .86 + n3 * .28;
    }
  } else if(vM == 5){ wrap = .3; }
  else if(vM == 7){
    vec2 g = texture(uNoise, vW.xz * .09 + vW.y * .05).gb; float n1 = texture(uNoise, vW.xz * .17 + vW.y * .13).r, n2 = texture(uNoise, vW.xy * .42 + vW.z * .11).r, n3 = texture(uNoise, vW.zy * .95 + vW.x * .2).r;
    N = normalize(N + vec3(g.x, (n1 - .5) * 1.6, g.y) * 1.2 + (n2 - .5) * vec3(1.6, 1.2, -1.4)); base *= (.10 + n1 * .8 + smoothstep(.40, .66, n2) * .75) * (.55 + n3 * .9) * mix(.45, 1.15, smoothstep(-.3, .8, vN.y)); wrap = .15;
  } else if(vM == 8){
    float g = texture(uNoise, vec2(vUV.y * .8, vUV.x * .7)).r; base *= (.62 + g * .75) * (.86 + .14 * sin(vUV.x * 26.));
    base = mix(base, base * vec3(.42, .55, .42), smoothstep(.5, .1, vW.y)); spec = .06;
  }
  float nl = dot(N, uSun);
  float sh = shadow(vW, normalize(vN) * sign(dot(normalize(vN), uSun) + 1e-4));
  float dif = max((nl + wrap) / (1. + wrap), 0.) * sh;
  if(vM == 2) dif = mix(dif, max(abs(nl), .15) * sh, .6);
  float up = N.y * .5 + .5;
  vec3 amb = mix(vec3(.26, .38, .38), vec3(.40, .56, .78), up) * mix(1., .72, smoothstep(2., -1., vW.y));
  if(vM < 2) amb *= vec3(1.42, 1.08, .84); vec3 c = base * (SUNC * dif + amb * ao);
  if(vM == 2) c += base * vec3(1.3, 1.5, .3) * SUNC * max(-nl, 0.) * sh * .22;
  // солнечные зайчики от воды снизу на дереве и стенах
  if(vW.y > 0. && vW.y < 9. && vM != 4 && vM != 7 && dist < 90.){
    float k = clamp(.55 - N.y * .8, 0., 1.) * exp(-vW.y * .22);
    c += base * vec3(1.05, .98, .78) * caustic(vW.xz * 1.6 + vW.y * vec2(1.3, 1.1)) * k * .55;
  }
  if(spec > 0.){ vec3 H = normalize(V + uSun); c += SUNC * spec * pow(max(dot(N, H), 0.), 36.) * sh; }
  if(vM == 3){
    vec3 R = reflect(-V, N); float F = .05 + .95 * pow(1. - max(dot(N, V), 0.), 5.);
    float g = texture(uNoise, vW.xy * .05 + vW.z * .05).r;
    vec2 q = (vUV - vec2(.62, .60)) * vec2(1.5, 1.); float gl = exp(-dot(q, q) * 9.); vec3 inside = vec3(.050, .028, .016) * (.6 + g) + vec3(.66, .25, .055) * (gl * .85 + .10) + vec3(.10, .06, .035) * step(vUV.y, .30) * smoothstep(.12, .16, vUV.x);
    c = mix(inside, skyBase(vec3(R.x, abs(R.y), R.z)), clamp(F + .06, 0., 1.));
  }
  if(vM == 6) c = vec3(5.2, 2.9, 1.15);
  if(vW.y < 0.){ // под водой
    float k = exp(vW.y * .32);
    float cv = .35 + .9 * smoothstep(.3, .7, texture(uNoise, vW.xz * .021 + uTime * .002).r); c *= .60 + caustic((vW.xz - uSun.xz * vW.y) * 1.25) * mix(.2, 1., sh) * k * .62 * cv;
    o = vec4(c, vM == 4 ? -vW.y : max(-vW.y, .8)); return;
  }
  vec3 fd = -V; fd.y = max(fd.y, .0) * .4 + .015;
  float fog = 1. - exp(-pow(dist * .00125, 1.15));
  c = mix(c, skyBase(normalize(fd)) * vec3(.80, .92, 1.0), fog);
  o = vec4(c, -1.);
}`;

  const DEPTH_FS = HEAD + `
in vec3 vW, vN, vC; in vec2 vUV; flat in int vM;
void main(){ if(vM == 3) discard; }`;

  /* ---- полноэкранный треугольник ---- */
  const FULL_VS = HEAD + `
out vec2 vP; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vP = p; gl_Position = vec4(p, .99999, 1.); }`;
  const RAY = `uniform vec3 uF, uR, uU; vec3 ray(vec2 p){ return uF + uR * p.x + uU * p.y; }`;

  const SKY_FS = HEAD + COMMON + RAY + `
in vec2 vP; out vec4 o; void main(){ vec3 d = normalize(ray(vP)); o = vec4(sky(vec3(d.x, max(d.y, 0.), d.z)), 60.); }`;

  /* ---- вода ---- */
  const WATER_VS = HEAD + `
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec3 uCam;
void main(){ gl_Position = uVP * vec4(aP.x * 7000. + uCam.x, 0., aP.y * 7000. + uCam.z, 1.); }`;

  const WATER_FS = n => HEAD + COMMON + RAY + `
#define ND ${n}
uniform sampler2D uScene, uRefl; uniform vec2 uRes; uniform vec4 uDrop[ND]; uniform vec2 uDropA[ND]; uniform mat4 uSVP; uniform highp sampler2DShadow uShadow; uniform float uWind;
out vec4 o;
void waves(vec2 p, float fp, out vec2 g, out float rough){
  g = vec2(0.); rough = .00025; float k = .42, s = .040 * uWind, a = .6; vec2 q = p;
  for(int i = 0; i < 13; i++){
    vec2 d = vec2(sin(a), cos(a)); float x = dot(d, q) * k + uTime * sqrt(9.8 * k) * .62 + float(i) * 1.9;
    float e = exp(sin(x) - 1.), de = e * cos(x), f = exp(-sq(fp * k) * .30);
    g += d * de * s * f * 1.75; rough += s * s * (1. - f * f) * .5;
    q -= d * de * .30 / k; k *= 1.29; s *= .985; a += 2.39996;
  }
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, ndc = uv * 2. - 1.;
  vec3 r = ray(ndc); float t = uCam.y / max(-r.y, 1e-5); vec3 W = uCam + r * t; W.y = 0.;
  float dist = length(r) * t; vec3 V = -normalize(r);
  float fp = dist * length(uU) * 2. / uRes.y; float fpl = fp / max(V.y, .02);
  vec2 g; float rough; waves(W.xz, mix(fp, fpl, .55), g, rough);
  float det = exp(-dist * .035);
  if(det > .01){
    vec2 a = texture(uNoise, W.xz * .19 + vec2(uTime * .021, uTime * .013)).gb, b = texture(uNoise, mat2(.8, .6, -.6, .8) * W.xz * .31 - vec2(uTime * .026, -.008 * uTime)).gb;
    g += (a + b) * .052 * det * uWind;
  }
  // круги от всплесков
  float foam = 0., crest = 0., wv = 0.;
  for(int i = 0; i < ND; i++){
    vec4 d = uDrop[i]; float age = uTime - d.z; if(uDropA[i].x <= 0. || age < 0. || age > 7.) continue;
    vec2 q = W.xz - d.xy; float R = length(q) / d.w, front = .12 + age * 1.75;
    if(R > front + .7) continue;
    vec2 dir = q / (R * d.w + 1e-4);
    float tail = max(front - R, 0.), env = exp(-age * .50) * smoothstep(front + .55, front - .05, R) * exp(-tail * .85) / (1. + R * .28);
    float kk = 8.2 + 2.6 * R / (front + .2);
    float s = cos((R - front) * kk) * env;
    float bowl = exp(-age * 2.4) * cos(age * 7.5) * exp(-R * R * 3.2) * R * 4.6;
    g += dir * (s * .80 + bowl) * uDropA[i].x;
    float sw = sin((R - front) * kk) * env * uDropA[i].x; crest += max(sw, 0.); wv += sw;
    float fo = exp(-sq(R - .42 - age * .34) * (7. - min(age * 1.6, 5.))) * exp(-age * 1.05) + exp(-R * R * 5.) * exp(-age * 1.7);
    foam += fo * uDropA[i].y;
  }
  vec3 N = normalize(vec3(-g.x, 1., -g.y));
  float nv = max(dot(N, V), .0); float F = .02 + .98 * pow(1. - nv, 5.); F *= mix(1., .82, smoothstep(.03, .0, V.y));
  vec2 vn = vec2(dot(N.xz, normalize(uR).xz), dot(N.xz, normalize(vec3(uF.x, 0., uF.z)).xz));
  // отражение
  float near = 1. / (1. + dist * .018);
  vec2 ro = vn * vec2(.16, -.30) * mix(.45, 1., near);
  vec3 refl = textureLod(uRefl, clamp(uv + ro, .002, .998), 0.).rgb;
  if(dist > 60.) refl = mix(refl, (refl + textureLod(uRefl, clamp(uv + ro * 1.7 + vec2(0., .006), .002, .998), 0.).rgb) * .5, .8);
  // преломление
  vec2 fo2 = vn * vec2(.115, .10) * clamp(9. / dist, .02, 1.);
  vec4 b = texture(uScene, clamp(uv + fo2, .001, .999)); if(b.a <= 0.) b = texture(uScene, uv);
  float depth = max(b.a, 0.02), path = depth * (1. + 1. / max(sqrt(1. - (1. - V.y * V.y) * .56), .3));
  vec3 T = exp(-path * vec3(.40, .062, .050));
  float sunl = .78 + .22 * dot(N, uSun);
  vec3 scat = mix(vec3(.02, .46, .50), vec3(.004, .13, .27), smoothstep(3.5, 26., depth)) * sunl;
  scat += vec3(.05, .42, .34) * clamp(crest, 0., 1.) * .7;
  vec3 col = b.rgb * T + scat * (1. - exp(-path * vec3(.30, .17, .15)));
  col = mix(col, refl, F); col *= 1. + clamp(wv, -.7, .8) * .62; col += vec3(.26, .40, .38) * sq(min(crest, 1.));
  // блики солнца
  vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.), rr = rough + .00016;
  float D = 1.15 * exp((nh * nh - 1.) / (nh * nh * rr * 2.)) / (rr * 6.2832 * sq(nh * nh));
  float FH = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.);
  col += SUNC * min(D * FH * .20 / max(V.y + .15, .15), 26.);
  // пена: у берега, на рифе, после всплеска
  float ns = texture(uNoise, W.xz * .23 + uTime * .012).r, nf = texture(uNoise, W.xz * .9 - uTime * .02).a;
  float sd = texture(uScene, uv).a; float shore = sd > 0. ? smoothstep(.62, .0, sd + sin(uTime * .8 + W.x * .12 + ns * 6.) * .13) : 0.;
  float fm = shore * smoothstep(.36, .62, ns + shore * .25);
  fm = max(fm, smoothstep(.22, .75, foam * (.55 + .8 * (1. - smoothstep(.0, .42, nf))) * (.6 + ns * .8)));
  col = mix(col, vec3(1.25, 1.22, 1.14), clamp(fm, 0., 1.) * .88);
  float fog = 1. - exp(-pow(dist * .00085, 1.2));
  col = mix(col, skyBase(normalize(vec3(-V.x, .012, -V.z))) * vec3(.80, .92, 1.), fog * .92);
  o = vec4(col, 1000.);
}`;

  /* ---- брызги ---- */
  const DROP_VS = HEAD + `
layout(location=0) in vec2 aP; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB;
uniform mat4 uVP; uniform vec3 uCam; out vec2 vQ; out float vS; flat out vec3 vX, vY;
void main(){
  vec3 V = normalize(uCam - iA.xyz), v = iB.xyz - V * dot(iB.xyz, V); float sp = length(v);
  vec3 y = sp > .05 ? v / sp : normalize(cross(V, vec3(1., 0., 0.))), x = normalize(cross(y, V));
  float st = 1. + min(sp / (iA.w * 60. + .001) * .09, 2.2);
  vec3 w = iA.xyz + x * aP.x * iA.w + y * aP.y * iA.w * st;
  vQ = aP; vS = iB.w; vX = x; vY = y; gl_Position = uVP * vec4(w, 1.);
}`;
  const DROP_FS = HEAD + COMMON + `
in vec2 vQ; in float vS; flat in vec3 vX, vY; uniform sampler2D uScene; uniform vec2 uRes; out vec4 o;
void main(){
  float r = dot(vQ, vQ); if(r > 1.) discard; float z = sqrt(1. - r);
  vec3 Z = cross(vX, vY), N = normalize(vX * vQ.x + vY * vQ.y + Z * z);
  vec2 uv = gl_FragCoord.xy / uRes; vec3 b = texture(uScene, clamp(uv - vQ * .035, .001, .999)).rgb;
  float F = .06 + .94 * pow(1. - z, 3.);
  vec3 c = mix(b * vec3(.86, 1.02, 1.04) + vec3(.03, .10, .11), skyBase(vec3(N.x, abs(N.y), N.z)) * 1.25, F);
  c += SUNC * pow(max(dot(N, normalize(uSun + Z)), 0.), 60.) * 3.;
  c += vec3(.9, 1., .95) * smoothstep(-.1, -.85, N.y) * .18;
  o = vec4(c, vS * smoothstep(1., .72, r));
}`;

  /* ---- водяная корона ---- */
  const CROWN_VS = HEAD + `
layout(location=0) in vec2 aP; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB;
uniform mat4 uVP; uniform sampler2D uNoise; out vec3 vW, vN; out vec2 vP; out float vA;
void main(){
  float a = aP.x * 6.2831853, v = aP.y, S = iA.w, t = iB.x / iB.y;
  float n = textureLod(uNoise, vec2(aP.x * 1., iB.z), 2.).r, m = textureLod(uNoise, vec2(aP.x * 3., iB.z + .4), 1.).r;
  float R = S * (.22 + .62 * pow(iB.x, .62)), H = S * iB.w * sin(3.14159 * pow(min(t, 1.), .72)) * (.45 + n * .75 + smoothstep(.45, .8, m) * .55);
  float r = R + S * (.40 * v * v + .1 * v) * (.6 + t * .6);
  vec2 d = vec2(cos(a), sin(a));
  vW = vec3(iA.x + d.x * r, max(H * v - .02, -.02), iA.z + d.y * r); vN = normalize(vec3(d.x, -.55 - v, d.y)); vP = aP; vA = t;
  gl_Position = uVP * vec4(vW, 1.);
}`;
  const CROWN_FS = HEAD + COMMON + `
in vec3 vW, vN; in vec2 vP; in float vA; uniform sampler2D uScene; uniform vec2 uRes; uniform vec3 uR; out vec4 o;
void main(){
  vec3 V = normalize(uCam - vW), N = normalize(vN); if(dot(N, V) < 0.) N = -N;
  vec2 q = vec2(vP.x * 5., vP.y * .5 - uTime * .4); vec2 g = texture(uNoise, q).gb; float n = texture(uNoise, q * 1.7).r;
  N = normalize(N + vec3(g.x, g.y, -g.x) * .55);
  vec2 uv = gl_FragCoord.xy / uRes; vec3 b = texture(uScene, clamp(uv + vec2(dot(N, normalize(uR)), N.y) * .05, .001, .999)).rgb;
  float F = .05 + .95 * pow(1. - max(dot(N, V), 0.), 3.5); vec3 L = reflect(-V, N);
  vec3 c = mix(b * vec3(.88, 1.04, 1.04) + vec3(.02, .13, .13), skyBase(vec3(L.x, abs(L.y), L.z)) * 1.2, F);
  c += SUNC * pow(max(dot(N, normalize(uSun + V)), 0.), 70.) * 2.4 + SUNC * pow(max(dot(-V, uSun), 0.), 3.) * .12;
  c = mix(c, vec3(1.3, 1.3, 1.25), smoothstep(.55, 1., vP.y) * smoothstep(.45, .7, n) * .75);
  float hole = smoothstep(vP.y * .60 + vA * .45 - .22, vP.y * .60 + vA * .45 + .02, n + .12);
  o = vec4(c, hole * smoothstep(1., .55, vA) * mix(.55, .92, F) * smoothstep(0., .08, vP.y));
}`;

  /* ---- слой облаков для пролёта ---- */
  const CLOUD_FS = n => HEAD + COMMON + RAY + `
in vec2 vP; out vec4 o; uniform float uCloud, uSeed;
const float Y0 = 236., Y1 = 330.;
float dens(vec3 p){
  vec2 q = p.xz; float h = (p.y - Y0) / (Y1 - Y0); if(h < 0. || h > 1.) return 0.;
  float n = textureLod(uNoise, q * .00085, 0.).r * .55 + textureLod(uNoise, q * .0031 + p.y * .0009, 0.).r * .30 + textureLod(uNoise, q * .0105 + vec2(p.y * .006, -p.y * .004), 0.).r * .15;
  return smoothstep(0., .10, n - mix(.36, .70, h * h) ) * smoothstep(0., .12, h);
}
void main(){
  vec3 d = normalize(ray(vP)); float a = (Y0 - uCam.y) / d.y, b = (Y1 - uCam.y) / d.y; float t0 = max(min(a, b), 0.), t1 = min(max(a, b), 2600.);
  if(t1 <= t0){ o = vec4(0.); return; }
  float j = fract(52.9829 * fract(dot(gl_FragCoord.xy + uSeed, vec2(.06711056, .00583715))));
  float T = 1.; vec3 c = vec3(0.); float t = t0, s = max(dot(d, uSun), 0.);
  float L = t1 - t0; float st = L / float(${n}); t += st * j;
  for(int i = 0; i < ${n}; i++){
    vec3 p = uCam + d * t; float k = dens(p);
    if(k > .003){
      float l = dens(p + uSun * 14.) + dens(p + uSun * 34.) * .8, h = (p.y - Y0) / (Y1 - Y0);
      vec3 lit = mix(vec3(.26, .40, .66), vec3(1.34, 1.02, .76), exp(-l * 1.35) * (.32 + .68 * h)) * (1. + .9 * pow(s, 6.));
      float al = 1. - exp(-k * min(st, 60.) * .075); float fog = 1. - exp(-t * .00075);
      lit = mix(lit, skyBase(vec3(d.x, .03, d.z)), fog); c += T * al * lit; T *= 1. - al; if(T < .02) break;
    }
    t += st;
  }
  o = vec4(c, 1. - T) * uCloud;
}`;

  /* ---- постобработка ---- */
  const DOWN_FS = HEAD + `
in vec2 vP; uniform sampler2D uT; uniform vec2 uPx; uniform float uKnee; out vec4 o;
vec3 s(vec2 p){ vec3 c = min(texture(uT, p).rgb, vec3(24.)); if(uKnee > 0.){ float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee, uKnee * 2.4, l); } return c; }
void main(){ vec2 u = vP * .5 + .5; o = vec4((s(u) * 4. + s(u + uPx * vec2(1., 1.)) + s(u + uPx * vec2(-1., 1.)) + s(u + uPx * vec2(1., -1.)) + s(u - uPx)) / 8., 1.); }`;
  const UP_FS = HEAD + `
in vec2 vP; uniform sampler2D uT; uniform vec2 uPx; out vec4 o;
void main(){ vec2 u = vP * .5 + .5; vec3 c = vec3(0.); vec2 h = uPx;
  c += texture(uT, u + vec2(-2., 0.) * h).rgb + texture(uT, u + vec2(2., 0.) * h).rgb + texture(uT, u + vec2(0., 2.) * h).rgb + texture(uT, u - vec2(0., 2.) * h).rgb;
  c += 2. * (texture(uT, u + h).rgb + texture(uT, u - h).rgb + texture(uT, u + vec2(h.x, -h.y)).rgb + texture(uT, u + vec2(-h.x, h.y)).rgb); o = vec4(c / 12., 1.); }`;

  const POST_FS = HEAD + `
in vec2 vP; uniform sampler2D uT, uB; uniform vec2 uRes; uniform float uTime, uExp, uZoom, uOpen, uLit; out vec4 o;
vec3 aces(vec3 x){ x *= .72; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
float rr(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec2 u = vP * .5 + .5; vec3 c = texture(uT, u).rgb;
  vec3 bl = texture(uB, u).rgb; c += bl * .55;
  float vg = dot(vP * vec2(.62, .72), vP * vec2(.62, .72)); c *= 1. - vg * .28;
  c = aces(c * uExp); float l = dot(c, vec3(.3, .6, .1)); c = mix(vec3(l), c, 1.14);
  c = pow(max(c, 0.), vec3(1. / 2.2));
  if(uZoom < 40.){ // иллюминатор самолёта
    float k = min(1., uRes.x / uRes.y * 1.5);
    vec2 p = vP * vec2(uRes.x / uRes.y, 1.) * .5 / (uZoom * k); vec2 b = vec2(.185, .265); float d = rr(p, b, .165);
    float y = mix(-b.y, b.y + .03, uOpen), sh = smoothstep(-.0015, .0015, p.y - y), px = 1.5 / (uRes.y * uZoom * k);
    vec3 warm = vec3(1., .80, .60), wall = vec3(.050, .110, .125);
    float leak = uOpen * exp(-max(d, 0.) * 5.) ;
    float rel = clamp(p.y * 1.2 + .5, 0., 1.);
    vec3 w = wall * (.75 + .5 * rel) * uLit + warm * leak * vec3(.42, .40, .36) * (.35 + .65 * smoothstep(-.4, .3, -p.y));
    w += warm * .035 * uLit * smoothstep(.55, .0, abs(p.y - .62)) ;
    w -= .02 * uLit * smoothstep(.006, .0, abs(abs(p.x) - .62));
    float r1 = d - .052; // наружный обод
    float bev = smoothstep(.052, .0, d);
    vec3 rim = mix(vec3(.16, .22, .235), vec3(.62, .62, .58), bev) * (.35 * uLit + leak * 1.15);
    float ang = dot(normalize(p + 1e-5), vec2(.0, -1.)); rim *= .72 + .38 * ang * bev; rim += warm * leak * .35 * smoothstep(.02, .0, abs(d - .006));
    vec3 cab = mix(rim, w, smoothstep(-px, px, r1)); cab *= 1. - .35 * smoothstep(.022, .0, abs(r1)) * step(0., r1);
    vec3 pan = vec3(.66, .64, .58) * (.32 * uLit + uOpen * .42) * (1. - .06 * smoothstep(.35, .5, abs(fract((p.y - y) * 26.) - .5)));
    pan *= 1. - .5 * smoothstep(.03, .0, -d); pan *= mix(.72, 1., smoothstep(0., .012, abs(p.y - y - .034) - .004) + smoothstep(.06, .065, abs(p.x)));
    pan += warm * .5 * uOpen * smoothstep(.012, .0, p.y - y);
    vec3 inn = mix(c + warm * .03, pan, sh); inn *= mix(.55, 1., smoothstep(.0, .02, -d));
    float g = smoothstep(.0, -.0015, abs(p.x + p.y * .35 + .06) - .018) * .04 + smoothstep(.0, -.0015, abs(p.x + p.y * .35 + .012) - .006) * .035; inn += g * (1. - sh) * uOpen * smoothstep(2.6, 1.3, uZoom);
    inn += warm * smoothstep(.02, .0, abs(p.y - y)) * (1. - sh) * uLit * .25 * (1. - uOpen);
    c = mix(inn, cab, smoothstep(-px, px, d));
  }
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453); c += (n - .5) * .012;
  o = vec4(c, 1.);
}`;

  window.Shaders = { OBJ_VS, OBJ_FS, DEPTH_FS, FULL_VS, SKY_FS, WATER_VS, WATER_FS, DROP_VS, DROP_FS, CROWN_VS, CROWN_FS, CLOUD_FS, DOWN_FS, UP_FS, POST_FS };
})();

export const VERTEX =
  "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}";

export const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uPx, uLod;
uniform vec4 uOuter, uInner, uText, uFit;
uniform float uOuterR, uInnerR, uRim, uBend, uPlate;
uniform float uKind, uLight, uDrop, uHover, uTime;
uniform vec2 uMouse, uVel, uTilt, uSun;
uniform vec3 uGlow;
uniform sampler2D uPhoto, uSoft;
out vec4 frag;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float box(vec2 p, vec4 r, float rad) {
  vec2 h = r.zw * .5; vec2 q = abs(p - r.xy - h) - h + rad; vec2 m = max(q, 0.);
  return pow(pow(m.x, 2.35) + pow(m.y, 2.35) + 1e-6, 1. / 2.35) + min(max(q.x, q.y), 0.) - rad;
}
vec2 normal(vec2 p, vec4 r, float rad) {
  const float e = .75;
  return normalize(vec2(box(p + vec2(e, 0), r, rad) - box(p - vec2(e, 0), r, rad), box(p + vec2(0, e), r, rad) - box(p - vec2(0, e), r, rad)) + 1e-5);
}
float lum(vec3 c) { return dot(pow(max(c, 0.), vec3(2.2)), vec3(.2126, .7152, .0722)); }
vec2 uvOf(vec2 q) { return (q - uInner.xy) / uInner.zw * uFit.xy + uFit.zw; }
vec3 pic(vec2 q, float lod) { return textureLod(uPhoto, uvOf(q), max(uLod, 0.) + lod).rgb; }
vec3 soft(vec2 q) { return textureLod(uSoft, uvOf(q), 0.).rgb; }
vec3 dimTo(vec3 c, float top) { float l = lum(c); return c * pow(1. / (1. + l / top), 1. / 2.2); }
vec3 liftTo(vec3 c, float gap) {
  c = clamp(c, 0., 1.);
  float top = max(max(c.r, c.g), max(c.b, .12)), dk = 1. - lum(c), want = 1. - dk / (1. + dk / gap);
  vec3 l = pow(max(mix(c, c / top, .55), 0.), vec3(2.2)); float y = dot(l, vec3(.2126, .7152, .0722));
  return pow(y < want ? mix(l, vec3(1), (want - y) / (1. - y)) : l, vec3(1. / 2.2));
}

vec3 glass(vec2 p, float d, vec2 n) {
  float base = uBend * .3;
  vec3 c;
  if (uKind < .5) {
    float t = uTime * .12;
    vec2 a = p * .013;
    vec2 f = vec2(noise(a + vec2(0, t)), noise(a + vec2(5.2, -t)));
    vec2 b = a * 1.5 + (f - .5) * 2.6;
    vec2 g = vec2(noise(b + vec2(1.7, 9.2)), noise(b + vec2(8.3, 2.8)));
    float on = smoothstep(0., 34., d);
    vec2 q = p - n * (d + base + d * .62) + (g - .5) * 120. * on;
    vec2 k = (g - .5) * 13. * on + n * 2.;
    c = vec3(pic(q + k, 2.4).r, pic(q, 2.4).g, pic(q - k, 2.4).b);
    c = mix(c, soft(q), .3 + .3 * on);
    float e = .06;
    vec2 gr = vec2(noise(b + vec2(1.7 + e, 9.2)) - g.x, noise(b + vec2(1.7, 9.2 + e)) - g.x) / e;
    float li = dot(normalize(vec3(-gr * .9, 1.)), normalize(vec3(uSun, .7)));
    c *= 1. + (li - .57) * .9 * on;
    c += uGlow * pow(max(li, 0.), 14.) * .16 * on;
  } else if (uKind < 1.5) {
    float ribs = uPlate > .5 ? smoothstep(8., 18., d) : smoothstep(0., 7., d);
    bool across = abs(n.y) > .7;
    float x = fract((across ? p.x : p.y) / 13.) - .5;
    vec2 q = p - n * (d + base + d * .5) + (across ? vec2(1, 0) : vec2(0, 1)) * x * 41.6 * ribs;
    c = mix(pic(q, 1.6), soft(q), .25 + .45 * smoothstep(10., 90., d));
    float sh = smoothstep(0., .5, abs(x));
    c *= mix(1., 1.14 - .32 * sh * sh, ribs);
    c += .07 * smoothstep(.34, .42, -x) * smoothstep(.5, .44, -x) * ribs;
  } else {
    vec2 q = p - n * (d + base + d * .55);
    c = mix(pic(q, 2.2), soft(q), smoothstep(0., 20., d));
  }
  float w = uPlate > .5 && uLight > .5 ? smoothstep(0., 1.5, d) : smoothstep(0., 14., d);
  c = max(mix(vec3(dot(c, vec3(.299, .587, .114))), c, 1. + .3 * w), 0.);
  if (uPlate > .5) {
    float tz = 1. - smoothstep(0., 34., box(p, uText, 16.));
    c = mix(c, uLight > .5 ? liftTo(c, mix(.5, .26, tz)) : dimTo(c, mix(.26, .075, tz)), w);
  }
  if (uKind > 1.5) c += (hash(floor(p * uPx)) - .5) * .035 * w;
  return c;
}

vec4 photo() { vec4 r = uInner; r.xy -= uTilt * uRim * .62; return r; }

vec3 scene(vec2 p) {
  vec4 r = photo();
  float d = box(p, r, uInnerR);
  vec2 n = normal(p, r, uInnerR);
  if (d > 0.) return glass(p, d, n);
  float k = clamp(1. + d / uBend, 0., 1.); k *= k * k;
  vec2 q = p - n * k * uBend * .3 - (p - r.xy - r.zw * .5) * .045 * length(uTilt) + uTilt * 7.;
  if (k < .01) return pic(q, 0.);
  float lo = k * 2.4;
  return vec3(pic(q - n * k * 1.4, lo).r, pic(q, lo).g, pic(q + n * k * 1.4, lo).b);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uPx - gl_FragCoord.y) / uPx;
  float o = box(p, uOuter, uOuterR);
  float a = clamp(.5 - o * uPx, 0., 1.);
  if (a <= 0.) { frag = vec4(0); return; }
  vec2 nO = normal(p, uOuter, uOuterR);
  float eo = clamp(1. + o / 9., 0., 1.);
  vec2 s = p - nO * eo * eo * eo * min(9., uRim * .6);
  vec3 c = scene(s);
  float rim = 0.;
  if (uDrop > .5 && uHover > .01) {
    vec2 v = p - uMouse; float sp = length(uVel);
    if (sp > .01) { vec2 u = uVel / sp; float al = dot(v, u); v = u * al / (1. + min(sp, .5)) + (v - u * al) * (1. + min(sp, .5) * .6); }
    float free = uPlate > .5 ? smoothstep(-10., 46., box(uMouse, uText, 10.)) : 1.;
    float R = 58. * uHover * free, r = length(v) / max(R, 1.), aa = 1.2 / max(R * uPx, 1.);
    c *= 1. - .22 * exp(-max(r - 1., 0.) * 7.) * uHover * free;
    if (r < 1. + aa) {
      vec2 m = uMouse + v * mix(.7, 1.22, pow(r, 4.)), k = v * .05 * r * r, nl = v / max(length(v), 1e-3);
      vec3 b = vec3(scene(m + k).r, scene(m).g, scene(m - k).b);
      float in1 = 1. - smoothstep(1. - aa, 1. + aa, r), li = dot(nl, uSun);
      rim = in1 * smoothstep(.94, .985, r) * (.16 + .75 * pow(max(li, 0.), 1.6) + .35 * pow(max(-li, 0.), 2.5));
      c = mix(c, b + .06 * smoothstep(.5, 1., r) * max(li, 0.), in1);
    }
  }
  float line = clamp(1. - abs(o + .9) / 1.05, 0., 1.), wide = exp(o / 5.), to = dot(nO, uSun);
  vec2 mv = uMouse - p; float near = exp(-dot(mv, mv) / 16000.) * uHover;
  float shine = line * (.1 + .62 * pow(max(to, 0.), 1.7) + .26 * pow(max(-to, 0.), 2.5) + .85 * near) + wide * (.12 * max(to, 0.) + .05 * max(-to, 0.) + .16 * near);
  vec4 r = photo();
  float d = box(p, r, uInnerR);
  shine += exp(-abs(d - 1.) / .9) * (.05 + .22 * pow(max(dot(-normal(p, r, uInnerR), uSun), 0.), 2.) + .3 * near);
  c = mix(c, mix(vec3(1), uGlow, .45), clamp(shine + rim, 0., 1.));
  if (uLight > .5) c *= 1. - line * .16;
  frag = vec4(clamp(c, 0., 1.) * a, a);
}`;

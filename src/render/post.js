import * as THREE from 'three';
import { state } from '../core/state.js';
import { T } from '../core/settings.js';

/* Finishing pass for the cel-shaded look.

   The scene is drawn into an off-screen image (anti-aliased, with its depth kept), then one
   full-screen shader draws it to the canvas. That shader:
   - inks outlines where depth jumps: silhouettes against the sky and ground, limbs crossing bodies.
     It uses the second difference of distance, so a slope seen at a grazing angle (the ground) does
     not light up, and fades lines out with distance as the fog does
   - tone-maps and converts to screen colour, as three.js would
   - grades the colour: a little more saturation, warmer lights and cooler shadows
   - adds a faint paper grain and a soft vignette
   - on High only, first paints the image: a Kuwahara filter, which replaces each pixel by the
     average of whichever of the four small squares around it is most even in colour. Flat areas merge
     into brush-like patches while edges stay sharp

   One pass costs the same however many fighters are on screen, unlike outlining each mesh, which
   would double the draw calls that already dominate the frame. With quality 'low' the pass is
   skipped and the scene draws straight to the canvas. */

export const QUALITY = [
  ['auto', 'Auto', 'High, lowering resolution and then effects if needed to hold 60 frames a second'],
  ['high', 'High', 'Painted look: brush filter, ink outlines, colour grading'],
  ['medium', 'Medium', 'Ink outlines and colour grading, lighter on the graphics card'],
  ['low', 'Low', 'No outlines. Fastest, for older computers'],
];

const vert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const frag = /* glsl */ `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 px;        // one pixel, in uv units
uniform float near;
uniform float far;
uniform float thick;    // line width in pixels
uniform float grade;    // 0 = no colour grading, 1 = full
uniform float paint;    // 1 = brush filter on
uniform float brush;    // brush size in pixels per filter step
varying vec2 vUv;

// Kuwahara filter: mean of the most uniform of the four squares meeting at this pixel.
// Each square is 6x6 pixels, read as 3x3 taps placed between pixels so the GPU averages each 2x2
// block for free: 36 reads in all instead of 144
vec3 painted(vec2 uv) {
  vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
  vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
  vec2 st = px * brush;
  for (int j = 0; j < 3; j++) {
    for (int i = 0; i < 3; i++) {
      vec2 o = (vec2(float(i), float(j)) * 2.0 + 0.5) * st;
      vec3 a = texture2D(tColor, uv + vec2(-o.x, -o.y)).rgb;
      vec3 b = texture2D(tColor, uv + vec2( o.x, -o.y)).rgb;
      vec3 c = texture2D(tColor, uv + vec2(-o.x,  o.y)).rgb;
      vec3 d = texture2D(tColor, uv + vec2( o.x,  o.y)).rgb;
      m0 += a; s0 += a * a; m1 += b; s1 += b * b; m2 += c; s2 += c * c; m3 += d; s3 += d * d;
    }
  }
  float n = 9.0;
  m0 /= n; m1 /= n; m2 /= n; m3 /= n;
  vec3 v0 = s0 / n - m0 * m0, v1 = s1 / n - m1 * m1, v2 = s2 / n - m2 * m2, v3 = s3 / n - m3 * m3;
  float e0 = v0.r + v0.g + v0.b, e1 = v1.r + v1.g + v1.b, e2 = v2.r + v2.g + v2.b, e3 = v3.r + v3.g + v3.b;
  vec3 m = m0; float e = e0;
  if (e1 < e) { m = m1; e = e1; }
  if (e2 < e) { m = m2; e = e2; }
  if (e3 < e) { m = m3; }
  return m;
}

// fixed paper grain, in screen space
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}

float dist(vec2 uv) {
  return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far);
}

void main() {
  vec3 c = paint > 0.5 ? painted(vUv) : texture2D(tColor, vUv).rgb;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 col = gl_FragColor.rgb;

  // colour grade, in screen colour
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 g = mix(vec3(l), col, 1.12);                                   // saturation
  g += mix(vec3(-0.012, 0.0, 0.03), vec3(0.03, 0.012, -0.02), smoothstep(0.15, 0.85, l)); // cool shadows, warm lights
  g = mix(g, g * g * (3.0 - 2.0 * g), 0.18);                          // gentle S-curve
  col = mix(col, clamp(g, 0.0, 1.0), grade);

  // ink outlines from depth
  vec2 o = px * thick;
  float d = dist(vUv);
  float dl = dist(vUv - vec2(o.x, 0.0)), dr = dist(vUv + vec2(o.x, 0.0));
  float dd = dist(vUv - vec2(0.0, o.y)), du = dist(vUv + vec2(0.0, o.y));
  float lap = max(abs(dl + dr - 2.0 * d), abs(du + dd - 2.0 * d));
  float edge = smoothstep(0.03, 0.07, lap / max(d, 0.05));
  edge *= 1.0 - smoothstep(28.0, 70.0, d);                             // fade with distance, like the fog
  col = mix(col, vec3(0.11, 0.07, 0.05), edge * 0.92);

  // paper grain and vignette
  vec2 fc = gl_FragCoord.xy / max(brush, 1.0);
  col *= 1.0 + (grain(fc * 0.7) * 0.6 + grain(fc * 0.18) * 0.4 - 0.5) * 0.07 * grade;
  col *= mix(1.0, smoothstep(1.15, 0.3, length((vUv - 0.5) * vec2(1.2, 1.0))), 0.22 * grade);

  gl_FragColor = vec4(col, 1.0);
}`;

/* Auto quality aims for 60 frames a second. It starts on High at full resolution. While you fight,
   if more than one frame in eight misses 60 fps across two seconds, it steps down one rung of
   LADDER: first the resolution (85%, then 70%; the painted look hides the softness), and only then
   the effects. It ignores the first seconds of a fight (shaders are still compiling) and single
   stalls, and it does not step back up during the session, so it cannot flip between levels. */
const LADDER = [
  ['high', 1],
  ['high', 0.85],
  ['high', 0.7],
  ['medium', 0.7],
  ['low', 0.7],
];
const BUDGET = 1 / 55; // a frame longer than this missed 60 fps
let rung = 0,
  settle = 0,
  frames = [];
/* the level actually drawn, and the share of full resolution to draw at */
export const level = () => (T.gfx === 'auto' ? LADDER[rung][0] : T.gfx);
export const renderScale = () => (T.gfx === 'auto' ? LADDER[rung][1] : 1);
/* call every frame with its real duration; returns a short description when Auto steps down */
export function watchFrame(dt, fighting) {
  if (T.gfx !== 'auto' || !fighting || rung === LADDER.length - 1) {
    settle = 0;
    frames = [];
    return null;
  }
  if ((settle += dt) < 3) return null;
  frames.push(dt);
  let span = frames.reduce((a, b) => a + b, 0);
  while (span - frames[0] >= 2) span -= frames.shift();
  if (span < 2) return null;
  const missed = frames.filter((d) => d > BUDGET).length;
  if (missed * 8 <= frames.length) return null;
  rung++;
  settle = 0;
  frames = [];
  const [q, sc] = LADDER[rung];
  return q === LADDER[rung - 1][0]
    ? `resolution ${Math.round(sc * 100)}%`
    : q === 'medium'
      ? 'Medium'
      : 'Low';
}

/* the off-screen image the scene is drawn into. No multisampling: in a test it took 2.8 ms of a 12 ms frame,
   and the ink outlines already smooth the edges that matter */
const rts = {};
let quad, post;
const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function target(q, w, h) {
  let rt = rts[q];
  if (!rt) {
    rt = rts[q] = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
    });
    rt.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
  } else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
  return rt;
}

function setup() {
  post = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      px: { value: new THREE.Vector2() },
      near: { value: 0.1 },
      far: { value: 100 },
      thick: { value: 1 },
      grade: { value: 1 },
      paint: { value: 0 },
      brush: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  });
  quad = new THREE.Scene();
  quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
}

/* draw scene through cam to the canvas, with the finishing pass unless quality is low */
export function present(scene, cam) {
  const R = state.R;
  const q = level();
  if (q === 'low') {
    R.render(scene, cam);
    return;
  }
  const w = R.domElement.width,
    h = R.domElement.height;
  if (!post) setup();
  const rt = target('main', w, h);
  const u = post.uniforms;
  u.tColor.value = rt.texture;
  u.tDepth.value = rt.depthTexture;
  u.px.value.set(1 / w, 1 / h);
  u.near.value = cam.near;
  u.far.value = cam.far;
  u.thick.value = Math.max(1.5, h / 560);
  u.grade.value = q === 'high' ? 1 : 0.6;
  u.paint.value = q === 'high' ? 1 : 0;
  u.brush.value = Math.max(1, h / 1000);
  R.setRenderTarget(rt);
  R.render(scene, cam);
  R.setRenderTarget(null);
  R.render(quad, qcam);
}

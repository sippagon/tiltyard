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

   One pass costs the same however many fighters are on screen, unlike outlining each mesh, which
   would double the draw calls that already dominate the frame. With quality 'low' the pass is
   skipped and the scene draws straight to the canvas. */

export const QUALITY = [
  ['high', 'High', 'Ink outlines and colour grading'],
  ['medium', 'Medium', 'Ink outlines, lighter on the graphics card'],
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
varying vec2 vUv;

float dist(vec2 uv) {
  return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far);
}

void main() {
  vec4 c = texture2D(tColor, vUv);
  gl_FragColor = vec4(c.rgb, 1.0);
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

  gl_FragColor = vec4(col, 1.0);
}`;

let rt, quad, post;
const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function setup(w, h) {
  rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
  rt.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
  post = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      tColor: { value: rt.texture },
      tDepth: { value: rt.depthTexture },
      px: { value: new THREE.Vector2() },
      near: { value: 0.1 },
      far: { value: 100 },
      thick: { value: 1 },
      grade: { value: 1 },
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
  if (T.gfx === 'low') {
    R.render(scene, cam);
    return;
  }
  const w = R.domElement.width,
    h = R.domElement.height;
  if (!rt) setup(w, h);
  else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
  const u = post.uniforms;
  u.px.value.set(1 / w, 1 / h);
  u.near.value = cam.near;
  u.far.value = cam.far;
  u.thick.value = Math.max(1.5, h / 560);
  u.grade.value = T.gfx === 'high' ? 1 : 0.6;
  R.setRenderTarget(rt);
  R.render(scene, cam);
  R.setRenderTarget(null);
  R.render(quad, qcam);
}

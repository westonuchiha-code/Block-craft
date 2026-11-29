// Creature models: a group of coloured boxes from a kind's model list (kinds.js). Each box face is made of 1/16-block pixels
// with a little variation in colour and a fixed shade per side, so creatures look like the world's pixel art. Legs hang from
// their top (so they swing like legs) and the head turns from the back of it. Geometry is shared by every creature of a kind
// and colouring; each creature gets its own material, so it can be lit for where it stands and flash red when hit.
import * as THREE from 'three';

const PX = 1 / 16;

// Creatures are drawn with the world's fog (so a fish fades into murky water like the blocks do): vertex colours times a tint
// (how lit the creature is, red while hurt), then fogged with the block shaders' own fog settings.
const VERTEX = /* glsl */`
in vec3 color;
out vec3 vColour;
out float vFogDepth;
void main() {
  vColour = color;
  vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
  vFogDepth = length(viewPos.xyz);
  gl_Position = projectionMatrix * viewPos;
}`;
const FRAGMENT = /* glsl */`
precision highp float;
uniform vec3 tint;
uniform vec3 fogColour;
uniform float fogNear;
uniform float fogFar;
in vec3 vColour;
in float vFogDepth;
out vec4 outColour;
void main() {
  outColour = vec4(mix(vColour * tint, fogColour, smoothstep(fogNear, fogFar, vFogDepth)), 1.0);
}`;
let fogUniforms = null;
/** Share the block shaders' fog (call once, with their uniforms). */
export function useFog(uniforms) { fogUniforms = uniforms; }
const SHADE = { top: 1, bottom: 0.6, side: 0.85, front: 0.92, back: 0.78 };
const cache = new Map();

/** Build (or reuse) the parts of a model. colours: for fish, { body, belly, fin } filling the named colours. */
function parts(kind, key, colours) {
  const id = `${key}:${JSON.stringify(colours ?? null)}`;
  if (cache.has(id)) return cache.get(id);
  const out = kind.model.map(([name, centre, size, colour]) => {
    const c = typeof colour === 'string' ? colours[colour] : colours?.[name] ?? colour;
    const hangs = name.startsWith('leg') || name.startsWith('arm');            // swings from its top
    const pivot = hangs && size[0] > size[1] ? [centre[0] - Math.sign(centre[0]) * size[0] / 2, centre[1], centre[2]]   // a sideways leg (spider): from its inner end
      : hangs ? [centre[0], centre[1] + size[1] / 2, centre[2]]
      : name.startsWith('wing') ? [centre[0] - Math.sign(centre[0]) * size[0] / 2, centre[1], centre[2]]
      : name === 'head' ? [centre[0], centre[1], centre[2] + size[2] / 2] : centre;
    return { name, pivot, geometry: boxGeometry(size, [centre[0] - pivot[0], centre[1] - pivot[1], centre[2] - pivot[2]], c, name.length * 7) };
  });
  cache.set(id, out);
  return out;
}

/** A box w x h x d pixels centred at `at` (pixels), each face in pixel squares. */
function boxGeometry([w, h, d], at, colour, seed) {
  const pos = [], col = [], index = [];
  const quad = (corners, shade, i, j) => {
    const v = pos.length / 3, n = 0.92 + 0.16 * (((i * 31 + j * 17 + seed) * 2654435761 >>> 0) % 100) / 100;
    for (const p of corners) { pos.push(p[0] * PX, p[1] * PX, p[2] * PX); col.push(...colour.map(k => Math.min(1, (k / 255) * shade * n))); }
    index.push(v, v + 1, v + 2, v, v + 2, v + 3);
  };
  const x0 = at[0] - w / 2, y0 = at[1] - h / 2, z0 = at[2] - d / 2;
  const cells = n => Math.max(1, Math.round(n));
  const step = (n, k) => n / cells(n) * k;
  // every face split into roughly 1-pixel squares
  for (let i = 0; i < cells(w); i++) for (let j = 0; j < cells(d); j++) {
    const a = x0 + step(w, i), b = x0 + step(w, i + 1), c = z0 + step(d, j), e = z0 + step(d, j + 1);
    quad([[a, y0 + h, e], [b, y0 + h, e], [b, y0 + h, c], [a, y0 + h, c]], SHADE.top, i, j);
    quad([[a, y0, c], [b, y0, c], [b, y0, e], [a, y0, e]], SHADE.bottom, i, j + 50);
  }
  for (let i = 0; i < cells(w); i++) for (let j = 0; j < cells(h); j++) {
    const a = x0 + step(w, i), b = x0 + step(w, i + 1), c = y0 + step(h, j), e = y0 + step(h, j + 1);
    quad([[b, c, z0], [a, c, z0], [a, e, z0], [b, e, z0]], SHADE.front, i, j + 100);
    quad([[a, c, z0 + d], [b, c, z0 + d], [b, e, z0 + d], [a, e, z0 + d]], SHADE.back, i, j + 150);
  }
  for (let i = 0; i < cells(d); i++) for (let j = 0; j < cells(h); j++) {
    const a = z0 + step(d, i), b = z0 + step(d, i + 1), c = y0 + step(h, j), e = y0 + step(h, j + 1);
    quad([[x0, c, a], [x0, c, b], [x0, e, b], [x0, e, a]], SHADE.side, i, j + 200);
    quad([[x0 + w, c, b], [x0 + w, c, a], [x0 + w, e, a], [x0 + w, e, b]], SHADE.side * 0.9, i, j + 250);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}

/**
 * A creature's model: a group (its origin at the feet, facing -z) with named parts to animate.
 * @returns {{ group: THREE.Group, material: THREE.ShaderMaterial, part: Object<string, THREE.Object3D> }}
 */
export function buildModel(kind, key, colours) {
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    uniforms: { tint: { value: new THREE.Color(1, 1, 1) }, fogColour: fogUniforms.fogColour, fogNear: fogUniforms.fogNear, fogFar: fogUniforms.fogFar },
  });
  material.color = material.uniforms.tint.value;                  // (so callers can set the tint as material.color)
  // eyes keep their own colour whatever the light, so a spider's red eyes and a bat's yellow ones glow in the dark
  const eyes = material.clone();
  eyes.uniforms.fogColour = material.uniforms.fogColour; eyes.uniforms.fogNear = material.uniforms.fogNear; eyes.uniforms.fogFar = material.uniforms.fogFar;
  const group = new THREE.Group(), part = {};
  for (const p of parts(kind, key, colours)) {
    const pivot = new THREE.Group();
    pivot.position.set(p.pivot[0] * PX, p.pivot[1] * PX, p.pivot[2] * PX);
    pivot.add(new THREE.Mesh(p.geometry, p.name.startsWith('eye') ? eyes : material));
    group.add(pivot);
    part[p.name] = pivot;
  }
  return { group, material, part };
}

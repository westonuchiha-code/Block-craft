// Sun shadows. Each frame the solid blocks round the player are drawn once more, from the sun, into a depth map (a shadow map):
// for each texel, how far the first solid thing is along the sun's rays. The block shader then asks, for every pixel it draws,
// whether something nearer the sun is in the way (see materials.js: sunShadow). Leaves and plants cut their holes in the depth
// map too, so they cast dappled shadows. At night the moon casts faint shadows the same way.
//
// The map covers a square round the player (`range` blocks each way), centred on a point that moves in steps of RECENTRE blocks
// (whole texels), so shadow edges stay put instead of crawling. Drawing it costs a second pass over the nearby world, so it is
// redrawn only when needed: when its centre moves, when a block changes nearby, and once a second as the sun moves on.
// Only meshes on SHADOW_LAYER are drawn into it (the solid parts of chunk sections).
import * as THREE from 'three';
import { smooth01 } from '../core/math.js';

export const SHADOW_LAYER = 1;
export const SHADOW_QUALITY = {                 // the 'shadows' setting
  off: null,
  high: { size: 2048, range: 80 },
  ultra: { size: 4096, range: 128 },
};
const DEPTH_EXTRA = 160;
const RECENTRE = 4;                              // blocks the player moves before the map is moved after them
const REDRAW_SECONDS = 1;                        // the sun moves slowly: redraw for it this often                         // how far beyond the square the map reaches towards the sun (mountains casting in)

const DEPTH_VERTEX = /* glsl */`
in float layer;
out vec3 vUv;
void main() {
  vUv = vec3(uv, layer);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const DEPTH_FRAGMENT = /* glsl */`
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray colourMap;
in vec3 vUv;
out vec4 outColour;
void main() {
  if (texture(colourMap, vUv).a < 0.5) discard;   // holes in leaves and plants let the light through
  outColour = vec4(1.0);
}`;

export class Shadows {
  constructor(gl, colourMap) {
    this.gl = gl;
    this.depthMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: DEPTH_VERTEX, fragmentShader: DEPTH_FRAGMENT,
      uniforms: { colourMap: { value: colourMap } }, side: THREE.DoubleSide,
    });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2);
    this.camera.layers.set(SHADOW_LAYER);
    this.target = null;
    this.quality = null;
    this.redrawSeconds = REDRAW_SECONDS;
    this.drawnAt = null;                         // when and where the map was last drawn: [seconds, centre key]
    this.stale = true;
    /** Uniforms for the block shaders. */
    this.uniforms = {
      shadowMap: { value: null },
      shadowMatrix: { value: new THREE.Matrix4() },
      shadowStrength: { value: 0 },             // 0 = no shadows (off, or the sun and moon both near the horizon)
      shadowBias: { value: 0.0005 },
      shadowTexel: { value: 1 / 2048 },
      shadowCentre: { value: new THREE.Vector3() },
      shadowRange: { value: 80 },
      lightDir: { value: new THREE.Vector3(0, 1, 0) },
    };
    // while shadows are off the shader still needs a shadow map: a 1 x 1 one, cleared to "nothing in the way"
    this.blankTarget = makeTarget(1);
    this.blank = this.blankTarget.depthTexture;
    this.clearBlank = true;
    this.uniforms.shadowMap.value = this.blank;
  }

  /** Something nearby changed (a block placed or broken, new land meshed): redraw the map next frame. */
  invalidate() { this.stale = true; }

  /** Switch quality: 'off', 'high' or 'ultra'. */
  setQuality(name) {
    const q = SHADOW_QUALITY[name] ?? null;
    if (q === this.quality) return;
    this.target?.dispose();
    this.target = null;
    this.quality = q;
    if (!q) { this.uniforms.shadowMap.value = this.blank; this.uniforms.shadowStrength.value = 0; return; }
    this.target = makeTarget(q.size);
    this.stale = true;
    this.uniforms.shadowMap.value = this.target.depthTexture;
    this.uniforms.shadowTexel.value = 1 / q.size;
    this.uniforms.shadowRange.value = q.range;
  }

  /**
   * Draw the shadow map for this frame.
   * @param {THREE.Scene} scene
   * @param {THREE.Vector3} eye
   * @param {THREE.Vector3} sunDir  towards the sun (below the horizon at night: then the moon, opposite, casts)
   * @param {number} seconds  a steady clock
   */
  update(scene, eye, sunDir, seconds) {
    const q = this.quality, u = this.uniforms;
    if (this.clearBlank) {
      const old = this.gl.getRenderTarget();
      this.gl.setRenderTarget(this.blankTarget); this.gl.clear(); this.gl.setRenderTarget(old);
      this.clearBlank = false;
    }
    if (!q) return;
    // the sun by day, the moon (weaker) by night; nothing while either is near the horizon (shadows would be endless)
    const light = sunDir.y >= 0 ? sunDir.clone() : sunDir.clone().negate();
    const strength = smooth01((light.y - 0.06) / 0.2) * (sunDir.y >= 0 ? 1 : 0.45);
    u.shadowStrength.value = strength;
    if (strength <= 0) return;
    u.lightDir.value.copy(light);

    // the centre: the eye, in steps of RECENTRE blocks; redraw only if it moved, a block changed, or a second has passed
    const snapped = [Math.round(eye.x / RECENTRE), Math.round(eye.y / RECENTRE), Math.round(eye.z / RECENTRE)];
    const key = snapped.join(',');
    if (!this.stale && this.drawnAt && this.drawnAt[1] === key && seconds - this.drawnAt[0] < this.redrawSeconds) return;
    this.drawnAt = [seconds, key];
    this.stale = false;

    // an orthographic camera looking down the light's rays at the square round the centre, moved in whole texels
    const R = q.range, texel = (2 * R) / q.size, cam = this.camera;
    const look = new THREE.Matrix4().lookAt(light, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    const toLight = look.clone().invert();
    const centre = new THREE.Vector3(snapped[0] * RECENTRE, snapped[1] * RECENTRE, snapped[2] * RECENTRE).applyMatrix4(toLight);
    centre.x = Math.round(centre.x / texel) * texel;
    centre.y = Math.round(centre.y / texel) * texel;
    centre.applyMatrix4(look);
    const distance = R + DEPTH_EXTRA;
    cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R;
    cam.near = 0.5; cam.far = distance + R * 1.5;
    cam.position.copy(centre).addScaledVector(light, distance);
    cam.quaternion.setFromRotationMatrix(look);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    u.shadowBias.value = 0.06 / (cam.far - cam.near);          // about 6 hundredths of a block
    u.shadowCentre.value.set(snapped[0] * RECENTRE, snapped[1] * RECENTRE, snapped[2] * RECENTRE);
    // world position -> shadow map texture coordinates (0..1) and depth (0..1)
    u.shadowMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    const gl = this.gl, oldTarget = gl.getRenderTarget(), oldOverride = scene.overrideMaterial;
    scene.overrideMaterial = this.depthMaterial;
    gl.setRenderTarget(this.target);
    gl.clear();
    gl.render(scene, cam);
    gl.setRenderTarget(oldTarget);
    scene.overrideMaterial = oldOverride;
  }

  dispose() { this.target?.dispose(); this.blankTarget.dispose(); }
}

/** A square render target whose depth can be read as a shadow sampler (the card compares and filters it). */
function makeTarget(size) {
  const depth = new THREE.DepthTexture(size, size);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat, type: THREE.UnsignedByteType });
}


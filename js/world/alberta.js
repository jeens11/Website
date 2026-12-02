// Alberta scenery: the Rockies as real terrain (ridged noise with limestone
// banding, forest below the treeline, snow that only sticks to gentler slopes),
// a glacier-fed lake that mirrors the peaks, a timber lodge on its shore,
// a small elk herd grazing in the meadow, and a pair of red chairs by the dock.

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- Gradient noise (seeded, deterministic) ---------------------------------
const perm = new Uint8Array(512);
(() => {
  const p = Array.from({ length: 256 }, (_, i) => i);
  let seed = 1905; // the year Alberta became a province
  for (let i = 255; i > 0; i -= 1) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i += 1) perm[i] = p[i & 255];
})();
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
function grad(hash, x, y) {
  const h = hash & 7;
  const u = h < 4 ? x : y;
  const v = h < 4 ? y : x;
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
/** Perlin noise in roughly [-1, 1]. */
export function perlin(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const X = xi & 255;
  const Y = yi & 255;
  const xf = x - xi;
  const yf = y - yi;
  const u = fade(xf);
  const v = fade(yf);
  const a = perm[X] + Y;
  const b = perm[X + 1] + Y;
  return lerp(
    lerp(grad(perm[a], xf, yf), grad(perm[b], xf - 1, yf), u),
    lerp(grad(perm[a + 1], xf, yf - 1), grad(perm[b + 1], xf - 1, yf - 1), u),
    v,
  );
}
function fbm(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += perlin(x, y) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / norm;
}
/** Ridged multifractal: sharp crests and arêtes, the look of glaciated peaks. */
function ridged(x, y) {
  let sum = 0;
  let amp = 0.5;
  let weight = 1;
  let norm = 0;
  for (let o = 0; o < 6; o += 1) {
    let n = 1 - Math.abs(perlin(x, y));
    n *= n;
    n *= weight;
    weight = Math.min(1, n * 1.8);
    sum += n * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.07;
    y *= 2.07;
  }
  return sum / norm;
}

/**
 * Height the Rockies add to the ground. The range fills the western half of the
 * horizon, rises right behind the lake (a steep valley wall, like Moraine Lake),
 * and fades out toward the prairie in the east.
 */
export function mountainHeight(x, z, lakeFactor = 1) {
  const r = Math.hypot(x, z);
  if (r < 100) return 0;
  const westness = -x / r;
  const sector = smooth(-0.45, 0.2, westness + perlin(z * 0.004, 3.1) * 0.15);
  if (sector <= 0) return 0;
  const radial = smooth(104, 160, r);
  const crest = ridged(x * 0.0072 + 11.3, z * 0.0072 - 4.7);
  const massif = 0.55 + 0.45 * (fbm(x * 0.0024 + 2.2, z * 0.0024 + 8.1, 3) * 0.5 + 0.5);
  // Foothill ridges first, then the main range rising behind them.
  const distance = 0.2 + 0.8 * smooth(170, 420, r);
  return sector * radial * lakeFactor * (4 + 135 * Math.pow(crest, 1.4) * massif * distance);
}

/** Colour a terrain vertex: meadow → montane forest → banded limestone → snow and ice. */
export function terrainColour(THREE, out, { x, z, h, mountain, ny, lowland }) {
  out.copy(lowland);
  if (mountain < 1.5) return out;
  const r = Math.hypot(x, z);
  const n = perlin(x * 0.05, z * 0.05);
  // Grey-buff limestone with darker strata, like the Front Ranges.
  const band = 0.5 + 0.5 * Math.sin(h * 0.42 + n * 2.2 + perlin(x * 0.01, z * 0.01) * 3);
  const rock = ROCK_LIGHT.clone().lerp(ROCK_DARK, band * 0.55 + (1 - ny) * 0.35);
  // Spruce and fir up to a ragged treeline, only where the ground is not too steep.
  const treeline = 30 + n * 7;
  const forest = smooth(0.62, 0.78, ny) * (1 - smooth(treeline - 10, treeline, h));
  // Snow above a ragged snowline, sliding off steep faces.
  const snowline = 52 + perlin(x * 0.02, z * 0.02) * 10;
  const snow = smooth(snowline - 6, snowline + 8, h) * smooth(0.5, 0.74, ny);
  const blend = smooth(1.5, 12, mountain);
  out.lerp(rock, blend);
  out.lerp(FOREST.clone().lerp(FOREST_LIGHT, 0.5 + 0.5 * n), forest * blend);
  out.lerp(h > snowline + 14 ? ICE : SNOW, snow);
  // Distant ranges cool off toward blue-grey before the warm haze takes over.
  out.lerp(DISTANCE_BLUE, smooth(150, 470, r) * 0.48);
  return out;
}
let ROCK_LIGHT; let ROCK_DARK; let FOREST; let FOREST_LIGHT; let SNOW; let ICE; let DISTANCE_BLUE;
export function initPalette(THREE) {
  ROCK_LIGHT = new THREE.Color(0x857f76);
  ROCK_DARK = new THREE.Color(0x4a4643);
  FOREST = new THREE.Color(0x26392a);
  FOREST_LIGHT = new THREE.Color(0x3b5236);
  SNOW = new THREE.Color(0xffffff);
  ICE = new THREE.Color(0xdbe8f0);
  DISTANCE_BLUE = new THREE.Color(0x8a9cb4);
}

// ---- A lake that mirrors the mountains --------------------------------------
/**
 * A planar reflection (the same technique as three.js's Reflector, written
 * inline because the site loads three without an import map), tinted with the
 * milky turquoise of glacial rock flour and broken up by slow ripples.
 */
export function createLakeWater(THREE, lake) {
  const size = 1024;
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
  const virtualCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      tReflect: { value: null },
      textureMatrix: { value: textureMatrix },
      time: { value: 0 },
      useReflect: { value: 1 },
      deep: { value: new THREE.Color(0x1f8f9e) },
      shallow: { value: new THREE.Color(0x63c2bd) },
      skyTint: { value: new THREE.Color(0xc7d6e2) },
      lakeCentre: { value: new THREE.Vector2(lake.x, lake.z) },
      lakeRadii: { value: new THREE.Vector2(lake.rx, lake.rz) },
    },
  ]);
  uniforms.tReflect.value = target.texture;
  uniforms.textureMatrix.value = textureMatrix;
  const material = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */`
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorld = worldPosition.xyz;
        vUv = textureMatrix * vec4(position, 1.0);
        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tReflect;
      uniform float time;
      uniform float useReflect;
      uniform vec3 deep;
      uniform vec3 shallow;
      uniform vec3 skyTint;
      uniform vec2 lakeCentre;
      uniform vec2 lakeRadii;
      varying vec4 vUv;
      varying vec3 vWorld;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vWorld.xz;
        vec2 ripple = vec2(
          sin(p.x * 0.8 + time * 0.9) + sin(p.y * 1.4 - time * 0.7) + 0.5 * sin((p.x + p.y) * 2.3 + time * 1.6),
          cos(p.y * 0.7 + time * 0.8) + sin(p.x * 1.2 + p.y * 0.6 - time * 1.1) + 0.5 * cos((p.x - p.y) * 2.1 - time * 1.4)
        ) * 0.0035;
        vec3 view = normalize(cameraPosition - vWorld);
        float grazing = 1.0 - clamp(view.y, 0.0, 1.0);
        float fresnel = (0.22 + 0.55 * pow(grazing, 3.0)) * (useReflect > 0.5 ? 1.0 : 0.45);
        float d = length((p - lakeCentre) / lakeRadii);
        vec3 body = mix(deep, shallow, smoothstep(0.55, 1.0, d));
        vec3 reflection = skyTint;
        if (useReflect > 0.5) {
          vec4 uv = vUv;
          uv.xy += ripple * uv.w;
          reflection = texture2DProj(tReflect, uv).rgb;
        }
        // Glacial water is opaque and bright, so the reflection is tinted by it.
        vec3 colour = mix(body, reflection * mix(vec3(1.0), shallow * 1.6, 0.25), fresnel);
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });

  const geometry = new THREE.CircleGeometry(1, 96);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(lake.rx * 1.06, lake.rz * 1.06, 1);
  mesh.position.set(lake.x, lake.level, lake.z);

  const plane = new THREE.Plane();
  const normal = new THREE.Vector3();
  const reflectorPosition = new THREE.Vector3();
  const cameraPosition = new THREE.Vector3();
  const rotation = new THREE.Matrix4();
  const lookAt = new THREE.Vector3(0, 0, -1);
  const clipPlane = new THREE.Vector4();
  const view = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const q = new THREE.Vector4();
  let reflect = true;

  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (!reflect) return;
    reflectorPosition.setFromMatrixPosition(mesh.matrixWorld);
    cameraPosition.setFromMatrixPosition(camera.matrixWorld);
    rotation.extractRotation(mesh.matrixWorld);
    normal.set(0, 0, 1).applyMatrix4(rotation);
    view.subVectors(reflectorPosition, cameraPosition);
    if (view.dot(normal) > 0) return;
    view.reflect(normal).negate().add(reflectorPosition);
    rotation.extractRotation(camera.matrixWorld);
    lookAt.set(0, 0, -1).applyMatrix4(rotation).add(cameraPosition);
    aim.subVectors(reflectorPosition, lookAt).reflect(normal).negate().add(reflectorPosition);
    virtualCamera.position.copy(view);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotation).reflect(normal);
    virtualCamera.lookAt(aim);
    virtualCamera.far = camera.far;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix);
    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    textureMatrix.multiply(virtualCamera.projectionMatrix).multiply(virtualCamera.matrixWorldInverse).multiply(mesh.matrixWorld);
    // Oblique near plane so nothing below the water shows in the reflection.
    plane.setFromNormalAndCoplanarPoint(normal, reflectorPosition).applyMatrix4(virtualCamera.matrixWorldInverse);
    clipPlane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = virtualCamera.projectionMatrix.elements;
    q.x = (Math.sign(clipPlane.x) + e[8]) / e[0];
    q.y = (Math.sign(clipPlane.y) + e[9]) / e[5];
    q.z = -1;
    q.w = (1 + e[10]) / e[14];
    clipPlane.multiplyScalar(2 / clipPlane.dot(q));
    e[2] = clipPlane.x;
    e[6] = clipPlane.y;
    e[10] = clipPlane.z + 1 - 0.003;
    e[14] = clipPlane.w;

    mesh.visible = false;
    const previousTarget = renderer.getRenderTarget();
    const previousShadowUpdate = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.shadowMap.autoUpdate = previousShadowUpdate;
    renderer.setRenderTarget(previousTarget);
    const viewport = camera.viewport;
    if (viewport !== undefined) renderer.state.viewport(viewport);
    mesh.visible = true;
  };

  return {
    mesh,
    setReflect(on) {
      reflect = on;
      uniforms.useReflect.value = on ? 1 : 0;
    },
    update(seconds) { uniforms.time.value = seconds; },
  };
}

// ---- Small merged models -----------------------------------------------------
function merge(THREE, parts) {
  const position = [];
  const normal = [];
  const color = [];
  const tint = new THREE.Color();
  for (const { geometry, color: hex } of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    tint.set(hex);
    for (let i = 0; i < g.attributes.position.count; i += 1) color.push(tint.r, tint.g, tint.b);
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return merged;
}
const part = (geometry, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) => {
  geometry.scale(sx, sy, sz);
  geometry.rotateX(rx);
  geometry.rotateZ(rz);
  geometry.rotateY(ry);
  geometry.translate(x, y, z);
  return { geometry, color };
};

/** A bull or cow elk, about 2.4 m long. `grazing` lowers the head to the grass. Faces +X. */
export function elkGeometry(THREE, { bull = false, grazing = false } = {}) {
  const coat = 0x9a7650;
  const mane = 0x4a3525;
  const rump = 0xdcc9a2;
  const leg = 0x3b2a1e;
  const parts = [
    part(new THREE.CapsuleGeometry(0.42, 1.25, 4, 10), coat, { rz: Math.PI / 2, y: 1.42, sy: 1, sz: 0.9 }),
    part(new THREE.SphereGeometry(0.4, 10, 8), rump, { x: -0.78, y: 1.46, sx: 0.6, sz: 0.95 }),
    part(new THREE.SphereGeometry(0.43, 10, 8), mane, { x: 0.62, y: 1.52, sx: 0.9, sz: 0.92 }),
  ];
  for (const [lx, lz] of [[0.62, 0.2], [0.62, -0.2], [-0.66, 0.2], [-0.66, -0.2]]) {
    parts.push(part(new THREE.CylinderGeometry(0.075, 0.055, 1.12, 6), leg, { x: lx, y: 0.56, z: lz }));
  }
  parts.push(part(new THREE.ConeGeometry(0.1, 0.22, 6), mane, { x: -1.05, y: 1.5, rz: Math.PI / 2 + 0.6 }));
  if (grazing) {
    parts.push(part(new THREE.CylinderGeometry(0.2, 0.28, 1.05, 8), mane, { x: 1.05, y: 1.05, rz: 0.75 }));
    parts.push(part(new THREE.BoxGeometry(0.56, 0.26, 0.24), 0x5d4331, { x: 1.42, y: 0.5, rz: 1.15 }));
  } else {
    parts.push(part(new THREE.CylinderGeometry(0.19, 0.28, 0.95, 8), mane, { x: 0.98, y: 1.92, rz: -0.55 }));
    parts.push(part(new THREE.BoxGeometry(0.58, 0.27, 0.25), 0x5d4331, { x: 1.38, y: 2.28, rz: -0.35 }));
    parts.push(part(new THREE.ConeGeometry(0.07, 0.22, 5), mane, { x: 1.16, y: 2.52, z: 0.12, rx: 0.5 }));
    parts.push(part(new THREE.ConeGeometry(0.07, 0.22, 5), mane, { x: 1.16, y: 2.52, z: -0.12, rx: -0.5 }));
    if (bull) {
      const antler = 0xd9ccb0;
      for (const side of [1, -1]) {
        parts.push(part(new THREE.CylinderGeometry(0.03, 0.05, 1.25, 5), antler, { x: 0.95, y: 2.95, z: side * 0.32, rz: 0.55, rx: side * -0.35 }));
        for (const [t, len] of [[0.0, 0.42], [0.3, 0.5], [0.6, 0.45], [0.85, 0.32]]) {
          parts.push(part(new THREE.CylinderGeometry(0.018, 0.03, len, 4), antler, {
            x: 1.22 - t * 0.6, y: 2.55 + t * 0.85, z: side * (0.2 + t * 0.24), rz: -0.7, rx: side * -0.2,
          }));
        }
      }
    }
  }
  return merge(THREE, parts);
}

/** A red slatted lakeside chair. Faces +Z. */
export function redChairGeometry(THREE) {
  const red = 0xc2372c;
  const parts = [];
  for (let i = 0; i < 4; i += 1) parts.push(part(new THREE.BoxGeometry(0.62, 0.04, 0.12), red, { y: 0.42, z: 0.2 - i * 0.14 }));
  for (let i = 0; i < 5; i += 1) {
    parts.push(part(new THREE.BoxGeometry(0.11, 0.85, 0.035), red, { x: -0.26 + i * 0.13, y: 0.82, z: -0.32, rx: -0.38 }));
  }
  for (const side of [1, -1]) {
    parts.push(part(new THREE.BoxGeometry(0.11, 0.035, 0.72), red, { x: side * 0.4, y: 0.62, z: 0.02 }));
    parts.push(part(new THREE.BoxGeometry(0.05, 0.62, 0.05), red, { x: side * 0.4, y: 0.31, z: 0.3 }));
    parts.push(part(new THREE.BoxGeometry(0.05, 0.42, 0.05), red, { x: side * 0.32, y: 0.21, z: -0.2 }));
  }
  return merge(THREE, parts);
}

/** A timber-and-stone mountain lodge with a steep copper-green roof. Front faces +Z. */
export function buildLodge(THREE) {
  const group = new THREE.Group();
  const std = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  const stone = std(0x8d877c, 0.95);
  const timber = std(0x7b5134);
  const trim = std(0xe6dccb, 0.7);
  const roof = std(0x46695c, 0.6);
  const glass = new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xffb760, emissiveIntensity: 0.55, roughness: 0.3 });
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };

  const w = 16;
  const d = 8;
  add(new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), stone), 0, 1, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 4.2, d - 0.3), timber), 0, 4.1, 0);
  // Steep gable roof from two slabs plus gable ends.
  const pitch = 0.82;
  const slab = Math.hypot(d / 2 + 0.6, (d / 2 + 0.6) * Math.tan(pitch)) + 0.2;
  for (const side of [1, -1]) {
    const s = add(new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.25, slab), roof), 0, 6.2 + Math.sin(pitch) * slab / 2, side * Math.cos(pitch) * slab / 2);
    s.rotation.x = side * pitch;
  }
  const gable = new THREE.Shape();
  gable.moveTo(-d / 2, 0);
  gable.lineTo(d / 2, 0);
  gable.lineTo(0, (d / 2) * Math.tan(pitch));
  gable.closePath();
  for (const side of [1, -1]) {
    const g = add(new THREE.Mesh(new THREE.ShapeGeometry(gable), timber), side * (w / 2 - 0.15), 6.2, 0);
    g.rotation.y = side * Math.PI / 2;
  }
  // Dormers and windows on the lake side, warm light inside.
  for (let i = -3; i <= 3; i += 1) {
    add(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), glass), i * 2.1, 4.3, d / 2 - 0.13);
    add(new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.2), trim), i * 2.1, 3.48, d / 2 - 0.08);
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), glass), i * 2.1, 1.1, d / 2 + 0.01);
  }
  for (const x of [-4.2, 0, 4.2]) {
    add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.6), timber), x, 7.6, 2.3);
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), glass), x, 7.6, 3.11);
    const cap = add(new THREE.Mesh(new THREE.ConeGeometry(1.45, 1, 4), roof), x, 8.9, 2.3);
    cap.rotation.y = Math.PI / 4;
  }
  // Fieldstone chimneys.
  add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 6, 1.2), stone), -5.5, 8, -1.2);
  add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 6, 1.2), stone), 5.5, 8, -1.2);
  // A covered veranda along the front.
  add(new THREE.Mesh(new THREE.BoxGeometry(w - 2, 0.2, 2.4), timber), 0, 0.5, d / 2 + 1.2);
  const veranda = add(new THREE.Mesh(new THREE.BoxGeometry(w - 1.4, 0.18, 2.8), roof), 0, 2.85, d / 2 + 1.25);
  veranda.rotation.x = 0.2;
  for (let i = -3; i <= 3; i += 1) add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.3, 8), timber), i * 2.25, 1.65, d / 2 + 2.3);
  return group;
}

// The landscape the destinations sit in: prairie ground that rises into
// foothills, the Rockies on the western horizon, a road network (roundabout,
// ring road, six gently curving avenues), kerbs, markings, direction signs,
// a dry-stone boundary wall, and instanced pines, aspens and rocks. West of the
// wall a glacier-fed turquoise lake sits under a jagged valley of peaks, with a
// canoe dock and a rockpile on its near shore (a nod to Moraine Lake and Lake Louise).
import { materials } from './architecture.js';
import { mountainHeight, terrainColour, initPalette, createLakeWater, buildLodge, elkGeometry, redChairGeometry } from './alberta.js';

export const LAYOUT = {
  roundabout: 8.6,      // centre-line radius of the roundabout
  ring: 24,             // centre-line radius of the ring road
  gate: 32.5,           // destination radius
  spokeStart: 11.4,
  spokeEnd: 28.8,
  roadHalf: 2.8,
  wall: 48.5,
};

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function noise(x, z) {
  return Math.sin(x * 0.061 + 1.3) * Math.cos(z * 0.047 - 0.7) * 0.6
    + Math.sin(x * 0.13 + z * 0.09) * 0.25
    + Math.cos(x * 0.021 - z * 0.033) * 0.9;
}

// The glacial lake, an ellipse just beyond the western wall.
export const LAKE = { x: -92, z: 14, rx: 19, rz: 33, level: -0.35 };

/** 0 at the lake centre, 1 on its shore, growing outward. */
export function lakeDistance(x, z) {
  return Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
}

/** Ground height: flat where you drive, rising into foothills outside the wall (higher to the west). */
export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  if (r < 50) return 0;
  const west = Math.max(0, -x / r);
  const hills = smooth(50, 115, r) * (2.6 + noise(x, z) * 2.2 + west * 5) + Math.max(0, r - 120) * 0.03;
  // The land falls gently to the lake (so you can see it over the wall), the basin
  // drops below the water line, and the far shore climbs steeply toward the peaks.
  const d = lakeDistance(x, z);
  const nearSide = x > LAKE.x ? 1 : 0;
  const approach = smooth(1, nearSide ? 1.9 : 1.35, d);
  const basin = (1 - smooth(0.55, 1.02, d)) * -2.2 + smooth(0.92, 1.04, d) * 0.15;
  if (d < 1.02) return Math.min(basin, LAKE.level - 0.15 + smooth(0.9, 1.02, d) * 0.5);
  return hills * approach + 0.15 * (1 - approach) + mountainHeight(x, z, smooth(1.05, 1.7, d));
}

/** Polyline points (x, z) for the avenue from the roundabout to a destination. */
export function spokePoints(THREE, angle, index) {
  const bend = (index % 2 ? 1 : -1) * 0.075;
  const polar = [
    [LAYOUT.spokeStart, angle],
    [15, angle],
    [19.5, angle + bend],
    [LAYOUT.ring, angle + bend * 0.4],
    [LAYOUT.spokeEnd, angle],
  ];
  const curve = new THREE.CatmullRomCurve3(polar.map(([r, a]) => new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)));
  return curve.getPoints(48).map((p) => [p.x, p.z]);
}

/** A flat strip following a polyline, `halfWidth` either side of an offset line. */
function ribbon(THREE, points, halfWidth, { offset = 0, closed = false, y = 0.02 } = {}) {
  const positions = [];
  const indices = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const prev = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const length = Math.hypot(tx, tz) || 1;
    tx /= length; tz /= length;
    const nx = -tz;
    const nz = tx;
    const [px, pz] = points[i];
    positions.push(px + nx * (offset + halfWidth), y, pz + nz * (offset + halfWidth));
    positions.push(px + nx * (offset - halfWidth), y, pz + nz * (offset - halfWidth));
  }
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Force normals up (winding can vary with direction).
  const normals = geometry.attributes.normal;
  for (let i = 0; i < normals.count; i += 1) normals.setXYZ(i, 0, 1, 0);
  return geometry;
}

/** Merge many simple geometries (position + normal + optional colour) into one. */
function merge(THREE, parts) {
  const position = [];
  const normal = [];
  const color = [];
  const tint = new THREE.Color();
  for (const { geometry, color: hex } of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    tint.set(hex ?? 0xffffff);
    for (let i = 0; i < g.attributes.position.count; i += 1) color.push(tint.r, tint.g, tint.b);
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return merged;
}

/** Split a polyline into dash quads, skipping places where `keep(x, z)` is false. */
function dashes(points, dash, gap, keep) {
  const out = [];
  let carry = 0;
  let on = true;
  let current = [];
  for (let i = 1; i < points.length; i += 1) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const length = Math.hypot(bx - ax, bz - az);
    let t = 0;
    while (t < length) {
      const step = Math.min(length - t, (on ? dash : gap) - carry);
      const x = ax + ((bx - ax) * (t + step)) / length;
      const z = az + ((bz - az) * (t + step)) / length;
      if (on) {
        if (!current.length) current.push([ax + ((bx - ax) * t) / length, az + ((bz - az) * t) / length]);
        current.push([x, z]);
      }
      t += step;
      carry += step;
      if (carry >= (on ? dash : gap) - 1e-6) {
        if (on && current.length > 1 && current.every(([px, pz]) => keep(px, pz))) out.push(current);
        current = [];
        carry = 0;
        on = !on;
      }
    }
  }
  return out;
}

function ringPoints(radius, count = 160) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
}

function makeSignTexture(THREE, section) {
  // Brown park sign with routed cream lettering, the number in the section colour.
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 200;
  const context = canvas.getContext('2d');
  context.fillStyle = '#5a3f2a';
  context.fillRect(0, 0, 800, 200);
  context.strokeStyle = '#e9dcc0';
  context.lineWidth = 6;
  context.strokeRect(14, 14, 772, 172);
  context.fillStyle = section.color;
  context.beginPath();
  context.arc(96, 100, 50, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#18211d';
  context.font = '600 46px "IBM Plex Sans", Arial, sans-serif';
  context.textAlign = 'center';
  context.fillText(section.number, 96, 116);
  context.textAlign = 'left';
  context.fillStyle = '#f6efdf';
  context.font = '700 92px Alegreya, Georgia, serif';
  context.fillText(section.label, 176, 130);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeEntranceTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 300;
  const context = canvas.getContext('2d');
  context.fillStyle = '#d8c19a';
  context.fillRect(0, 0, 1600, 300);
  context.fillStyle = '#2a2622';
  context.font = '600 104px "IBM Plex Sans", Arial, sans-serif';
  context.textAlign = 'center';
  context.fillText('Jawad Naheen Shamim', 800, 150);
  context.fillStyle = '#4a4238';
  context.font = '500 46px "IBM Plex Sans", Arial, sans-serif';
  context.fillText('CPSC 581 · Design portfolio · Fall 2026', 800, 234);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createEnvironment(THREE, scene, { sections, anisotropy = 1 }) {
  const m = materials(THREE);
  const colliders = [];
  const angles = sections.map((_, index) => -Math.PI / 2 + index * ((Math.PI * 2) / sections.length));
  const spokes = angles.map((angle, index) => spokePoints(THREE, angle, index));

  // ---- Ground and foothills -----------------------------------------------
  const groundGeometry = new THREE.CircleGeometry(LAYOUT.wall + 2, 96);
  groundGeometry.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeometry, new THREE.MeshStandardMaterial({ color: 0x8c9a5c, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // A polar grid, dense near the town and coarser toward the horizon, that rises
  // from foothills into the Rockies (see alberta.js for the mountains themselves).
  initPalette(THREE);
  const RINGS = 150;
  const SPOKES = 320;
  const INNER = LAYOUT.wall + 1.5;
  const OUTER = 520;
  const tPositions = [];
  const tIndex = [];
  for (let i = 0; i <= RINGS; i += 1) {
    const r = INNER + (OUTER - INNER) * Math.pow(i / RINGS, 1.55);
    for (let j = 0; j <= SPOKES; j += 1) {
      const a = (j / SPOKES) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      tPositions.push(x, terrainHeight(x, z), z);
    }
  }
  for (let i = 0; i < RINGS; i += 1) {
    for (let j = 0; j < SPOKES; j += 1) {
      const v = i * (SPOKES + 1) + j;
      const w = v + SPOKES + 1;
      tIndex.push(v, v + 1, w, v + 1, w + 1, w);
    }
  }
  const terrainGeometry = new THREE.BufferGeometry();
  terrainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(tPositions, 3));
  terrainGeometry.setIndex(tIndex);
  terrainGeometry.computeVertexNormals();
  const tp = terrainGeometry.attributes.position;
  const tn = terrainGeometry.attributes.normal;
  const tc = [];
  const grass = new THREE.Color(0x8c9a5c);
  const dry = new THREE.Color(0xb7a36f);
  const rock = new THREE.Color(0x8a8576);
  const gravel = new THREE.Color(0x9a968c);
  const lowland = new THREE.Color();
  const shade = new THREE.Color();
  for (let i = 0; i < tp.count; i += 1) {
    const x = tp.getX(i);
    const z = tp.getZ(i);
    const h = tp.getY(i);
    const r = Math.hypot(x, z);
    lowland.copy(grass).lerp(dry, smooth(55, 140, r) * (0.6 + 0.4 * noise(z, x))).lerp(rock, smooth(10, 22, h) * 0.4);
    const d = lakeDistance(x, z);
    if (d < 1.14) lowland.lerp(gravel, 1 - smooth(1.02, 1.14, d));
    const mountain = mountainHeight(x, z, smooth(1.05, 1.7, d));
    terrainColour(THREE, shade, { x, z, h, mountain, ny: tn.getY(i), lowland });
    tc.push(shade.r, shade.g, shade.b);
  }
  terrainGeometry.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  const terrain = new THREE.Mesh(terrainGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  // ---- The glacial lake ---------------------------------------------------
  // Rock flour from the glaciers turns these lakes that milky turquoise; the
  // water mirrors the peaks behind it.
  const lakeWater = createLakeWater(THREE, LAKE);
  scene.add(lakeWater.mesh);

  // A timber lodge at the north end of the lake, facing the water.
  const lodge = buildLodge(THREE);
  const lodgeX = LAKE.x + 6;
  const lodgeZ = LAKE.z - LAKE.rz - 9;
  lodge.position.set(lodgeX, terrainHeight(lodgeX, lodgeZ) - 0.4, lodgeZ);
  lodge.rotation.y = Math.atan2(LAKE.x - lodgeX, LAKE.z - lodgeZ);
  scene.add(lodge);

  // Elk grazing in the meadow between the wall and the lake.
  const elkMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const elkHerd = [
    [-58, -16, 0.4, { bull: true }], [-62, -10, 2.2, { grazing: true }], [-55, -6, -0.6, { grazing: true }],
    [-64, -21, 1.1, {}], [-60, -27, 2.8, { grazing: true }],
  ];
  const elkCache = new Map();
  elkHerd.forEach(([x, z, heading, kind]) => {
    const key = JSON.stringify(kind);
    if (!elkCache.has(key)) elkCache.set(key, elkGeometry(THREE, kind));
    const elk = new THREE.Mesh(elkCache.get(key), elkMaterial);
    elk.position.set(x, terrainHeight(x, z), z);
    elk.rotation.y = heading;
    elk.scale.setScalar(kind.bull ? 1.08 : 0.95);
    elk.castShadow = true;
    scene.add(elk);
  });

  // Two red chairs on the near shore, looking out over the water.
  const chair = redChairGeometry(THREE);
  const chairMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  [[LAKE.x + LAKE.rx + 1.6, LAKE.z + 6.4, -1.45], [LAKE.x + LAKE.rx + 1.8, LAKE.z + 8.2, -1.75]].forEach(([x, z, yaw]) => {
    const mesh = new THREE.Mesh(chair, chairMaterial);
    mesh.position.set(x, terrainHeight(x, z), z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    scene.add(mesh);
  });

  // A small timber canoe dock on the near (east) shore, with three red canoes.
  const dockX = LAKE.x + LAKE.rx * 0.93;
  const dock = new THREE.Group();
  dock.position.set(dockX, LAKE.level, LAKE.z - 4);
  dock.rotation.y = -Math.PI / 2;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 7), m.timber);
  deck.position.set(0, 0.55, 2.6);
  deck.castShadow = deck.receiveShadow = true;
  dock.add(deck);
  for (const [px, pz] of [[-1, 0], [1, 0], [-1, 2.6], [1, 2.6], [-1, 5.6], [1, 5.6]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.6, 6), m.timberDark);
    post.position.set(px, 0, pz);
    dock.add(post);
  }
  const canoeMaterial = new THREE.MeshStandardMaterial({ color: 0xb8382e, roughness: 0.6 });
  const canoeInside = new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.8 });
  [[-2.1, 1.6, 0.05], [-2.4, 4.4, -0.08], [2.2, 3.4, 0.1]].forEach(([cx, cz, yaw]) => {
    const canoe = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), canoeMaterial);
    hull.scale.set(0.42, 0.32, 2.3);
    hull.position.y = 0.22;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 3.6), canoeInside);
    seat.position.y = 0.2;
    canoe.add(hull, seat);
    canoe.position.set(cx, 0.02, cz);
    canoe.rotation.y = yaw;
    hull.castShadow = true;
    dock.add(canoe);
  });
  scene.add(dock);

  // ---- Roads -----------------------------------------------------------------
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.92, side: THREE.DoubleSide });
  const kerb = new THREE.MeshStandardMaterial({ color: 0xc9c3b6, roughness: 0.95, side: THREE.DoubleSide });
  const paint = new THREE.MeshBasicMaterial({ color: 0xf1ede2, side: THREE.DoubleSide });
  const roadParts = [];
  const kerbParts = [];
  const paintParts = [];
  const half = LAYOUT.roadHalf;

  const roundabout = ringPoints(LAYOUT.roundabout, 96);
  const ring = ringPoints(LAYOUT.ring, 200);
  roadParts.push(ribbon(THREE, roundabout, half, { closed: true, y: 0.02 }));
  roadParts.push(ribbon(THREE, ring, half, { closed: true, y: 0.02 }));
  spokes.forEach((points) => roadParts.push(ribbon(THREE, points, half, { y: 0.024 })));

  // Pavements on the outside of the ring and both sides of each avenue, with gaps at junctions.
  const nearSpoke = (x, z, margin) => angles.some((angle) => {
    const a = Math.atan2(z, x);
    const diff = Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle)));
    return diff * Math.hypot(x, z) < margin;
  });
  const splitRuns = (points, keep, closed) => {
    const runs = [];
    let run = [];
    const list = closed ? [...points, points[0]] : points;
    list.forEach((p) => {
      if (keep(p[0], p[1])) run.push(p);
      else { if (run.length > 1) runs.push(run); run = []; }
    });
    if (run.length > 1) runs.push(run);
    return runs;
  };
  splitRuns(ring, (x, z) => !nearSpoke(x, z, half + 2.2), true)
    .forEach((run) => kerbParts.push(ribbon(THREE, run, 0.7, { offset: -(half + 0.7), y: 0.05 })));
  splitRuns(ring, (x, z) => !nearSpoke(x, z, half + 2.2), true)
    .forEach((run) => kerbParts.push(ribbon(THREE, run, 0.25, { offset: half + 0.25, y: 0.05 })));
  splitRuns(roundabout, (x, z) => !nearSpoke(x, z, half + 1.6), true)
    .forEach((run) => kerbParts.push(ribbon(THREE, run, 0.3, { offset: -(half + 0.3), y: 0.05 })));
  spokes.forEach((points) => {
    const keep = (x, z) => {
      const r = Math.hypot(x, z);
      return r > LAYOUT.roundabout + half + 1.2 && Math.abs(r - LAYOUT.ring) > half + 1.4 && r < LAYOUT.spokeEnd - 0.5;
    };
    splitRuns(points, keep, false).forEach((run) => {
      kerbParts.push(ribbon(THREE, run, 0.65, { offset: half + 0.65, y: 0.05 }));
      kerbParts.push(ribbon(THREE, run, 0.65, { offset: -(half + 0.65), y: 0.05 }));
    });
  });

  // Centre-line dashes, kept out of the junctions.
  const ringClear = (x, z) => !nearSpoke(x, z, half + 1.5);
  [...dashes([...ring, ring[0]], 2.2, 2.2, ringClear), ...dashes([...roundabout, roundabout[0]], 1.4, 1.6, (x, z) => !nearSpoke(x, z, half + 1))]
    .forEach((d) => paintParts.push(ribbon(THREE, d, 0.07, { y: 0.032 })));
  spokes.forEach((points) => {
    dashes(points, 2.2, 2.2, (x, z) => {
      const r = Math.hypot(x, z);
      return Math.abs(r - LAYOUT.ring) > half + 1 && r > LAYOUT.roundabout + half + 0.8;
    }).forEach((d) => paintParts.push(ribbon(THREE, d, 0.07, { y: 0.034 })));
  });
  // Give-way lines where the avenues meet the roundabout.
  angles.forEach((angle) => {
    const r = LAYOUT.roundabout + half + 0.6;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const tx = -Math.sin(angle);
    const tz = Math.cos(angle);
    paintParts.push(ribbon(THREE, [[cx - tx * half, cz - tz * half], [cx + tx * half, cz + tz * half]], 0.12, { y: 0.036 }));
  });

  const toMesh = (parts, material, receive = true) => {
    const geometry = merge(THREE, parts.map((geometry) => ({ geometry })));
    geometry.deleteAttribute('color');
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = receive;
    scene.add(mesh);
    return mesh;
  };
  toMesh(roadParts, asphalt);
  toMesh(kerbParts, kerb);
  toMesh(paintParts, paint, false);

  // Painted chevrons on each avenue: they still give a short speed boost.
  const boostPads = [];
  const chevron = new THREE.MeshBasicMaterial({ color: 0xf1ede2, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  spokes.forEach((points) => {
    let best = points[0];
    let bestIndex = 0;
    points.forEach((p, i) => {
      if (Math.abs(Math.hypot(p[0], p[1]) - 15.5) < Math.abs(Math.hypot(best[0], best[1]) - 15.5)) { best = p; bestIndex = i; }
    });
    const next = points[Math.min(points.length - 1, bestIndex + 1)];
    const heading = Math.atan2(next[0] - best[0], next[1] - best[1]);
    const group = new THREE.Group();
    group.position.set(best[0], 0.038, best[1]);
    group.rotation.y = heading;
    for (const step of [-0.8, 0.4]) {
      for (const side of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.3), chevron);
        bar.rotation.x = -Math.PI / 2;
        bar.rotation.z = side * 0.75;
        bar.position.set(side * 0.42, 0, step);
        group.add(bar);
      }
    }
    scene.add(group);
    boostPads.push({ position: new THREE.Vector3(best[0], 0, best[1]), cooldownUntil: 0, arrowMaterial: chevron });
  });

  // ---- Roundabout island ---------------------------------------------------
  const islandRadius = LAYOUT.roundabout - half - 0.2;
  const island = new THREE.Mesh(new THREE.CylinderGeometry(islandRadius, islandRadius + 0.15, 0.3, 48), m.grass);
  island.position.y = 0.15;
  island.receiveShadow = true;
  scene.add(island);
  const islandKerb = new THREE.Mesh(new THREE.TorusGeometry(islandRadius + 0.05, 0.16, 6, 64), kerb);
  islandKerb.rotation.x = Math.PI / 2;
  islandKerb.position.y = 0.2;
  scene.add(islandKerb);
  colliders.push({ type: 'circle', x: 0, z: 0, r: islandRadius + 0.2 });
  // A small grove of aspens and a boulder on the island.
  const barkMat = new THREE.MeshStandardMaterial({ color: 0xe7e1d2, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xd6a93c, roughness: 0.9, flatShading: true });
  [[-1.4, -0.6, 1], [1.2, -1.1, 0.85], [0.2, 1.4, 1.15]].forEach(([x, z, k]) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * k, 0.15 * k, 3.2 * k, 6), barkMat);
    trunk.position.set(x, 0.3 + 1.6 * k, z);
    trunk.castShadow = true;
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 * k, 0), leafMat);
    crown.position.set(x, 0.3 + 3.6 * k, z);
    crown.castShadow = true;
    scene.add(crown);
  });
  const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95, flatShading: true }));
  boulder.position.set(1.6, 0.55, 1.4);
  boulder.scale.set(1.3, 0.8, 1);
  boulder.castShadow = true;
  scene.add(boulder);

  // ---- Entrance sign beside the start -------------------------------------
  const entrance = new THREE.Group();
  // On the grass between the roundabout and the ring road, facing the start.
  entrance.position.set(-7.6, 0, 15.6);
  entrance.rotation.y = 0.3;
  const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.3, 0.6), m.sandstoneDark);
  wallMesh.position.y = 0.65;
  wallMesh.castShadow = wallMesh.receiveShadow = true;
  entrance.add(wallMesh);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.09), new THREE.MeshStandardMaterial({ map: makeEntranceTexture(THREE), roughness: 0.9 }));
  plaque.position.set(0, 0.68, 0.31);
  entrance.add(plaque);
  scene.add(entrance);
  colliders.push({ type: 'box', x: entrance.position.x, z: entrance.position.z, hw: 3.3, hd: 0.4, rot: entrance.rotation.y });

  // ---- Direction signs at each roundabout exit ----------------------------
  const signs = [];
  angles.forEach((angle, index) => {
    const r = LAYOUT.roundabout + half + 2.6;
    const side = angle - 0.42;
    const x = Math.cos(side) * r;
    const z = Math.sin(side) * r;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    // Face traffic arriving round the roundabout.
    group.rotation.y = Math.atan2(-x, -z) + Math.PI / 2;
    // Two timber posts and a wide board, high enough to read over the kerb.
    for (const postX of [-1.5, 1.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 3.2, 8), m.bark);
      post.position.set(postX, 1.6, -0.06);
      post.castShadow = true;
      group.add(post);
    }
    // Two single-sided faces so the text reads correctly from both directions.
    const signMaterial = new THREE.MeshBasicMaterial({ map: makeSignTexture(THREE, sections[index]) });
    const signGeometry = new THREE.PlaneGeometry(3.6, 0.9);
    const board = new THREE.Mesh(signGeometry, signMaterial);
    board.position.set(0, 2.55, 0.05);
    const back = new THREE.Mesh(signGeometry, signMaterial);
    back.position.set(0, 2.55, -0.05);
    back.rotation.y = Math.PI;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.98, 0.08), m.timberDark);
    plate.position.y = 2.55;
    plate.castShadow = true;
    group.add(plate, board, back);
    scene.add(group);
    signs.push(board);
  });

  // ---- Dry-stone boundary wall --------------------------------------------
  const stoneGeometry = new THREE.BoxGeometry(2.3, 0.75, 0.7);
  const stoneCount = 128;
  const stones = new THREE.InstancedMesh(stoneGeometry, m.sandstoneDark, stoneCount);
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < stoneCount; i += 1) {
    const a = (i / stoneCount) * Math.PI * 2;
    p.set(Math.cos(a) * LAYOUT.wall, 0.33 + (i % 3) * 0.02, Math.sin(a) * LAYOUT.wall);
    q.setFromAxisAngle(up, -a + Math.PI / 2 + (i % 2 ? 0.03 : -0.03));
    s.set(1, 0.9 + (i % 4) * 0.06, 1);
    stones.setMatrixAt(i, matrix.compose(p, q, s));
  }
  stones.castShadow = stones.receiveShadow = true;
  scene.add(stones);

  // ---- Trees and rocks (instanced) ----------------------------------------
  const pine = merge(THREE, [
    { geometry: new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6).translate(0, 0.8, 0), color: 0x6a4c35 },
    { geometry: new THREE.ConeGeometry(1.5, 2.6, 7).translate(0, 2.4, 0), color: 0x3e5a3c },
    { geometry: new THREE.ConeGeometry(1.15, 2.2, 7).translate(0, 3.6, 0), color: 0x46653f },
    { geometry: new THREE.ConeGeometry(0.75, 1.8, 7).translate(0, 4.7, 0), color: 0x4d6e44 },
  ]);
  const aspen = merge(THREE, [
    { geometry: new THREE.CylinderGeometry(0.11, 0.16, 3.2, 6).translate(0, 1.6, 0), color: 0xe7e1d2 },
    { geometry: new THREE.IcosahedronGeometry(1.25, 0).translate(0, 3.6, 0), color: 0xd6a93c },
    { geometry: new THREE.IcosahedronGeometry(0.9, 0).translate(0.5, 4.5, 0.2), color: 0xe2b84a },
  ]);
  const rockGeometry = new THREE.DodecahedronGeometry(0.8, 0);
  const foliage = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95, flatShading: true });

  let pines = null;
  let aspens = null;
  let rocks = null;
  const lowCounts = { pine: 0, aspen: 0, rock: 0 };

  /** Plant vegetation once the destinations are placed, keeping clear of roads and buildings. */
  function plant(exclusions, { rng = mulberry(581) } = {}) {
    const spokeSamples = spokes.flat();
    const roadDistance = (x, z) => {
      const r = Math.hypot(x, z);
      let d = Math.min(Math.abs(r - LAYOUT.ring), Math.abs(r - LAYOUT.roundabout));
      for (const [sx, sz] of spokeSamples) d = Math.min(d, Math.hypot(x - sx, z - sz));
      return d;
    };
    const clear = (x, z, margin) => exclusions.every(([ex, ez, er]) => Math.hypot(x - ex, z - ez) > er + margin);

    const pineList = [];
    const aspenList = [];
    const rockList = [];
    // Inside the wall: a few small groves between the avenues (they collide).
    let attempts = 0;
    let groves = 0;
    while (groves < 11 && attempts < 600) {
      attempts += 1;
      const a = rng() * Math.PI * 2;
      const r = 13 + rng() * 31;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (roadDistance(x, z) < 7 || !clear(x, z, 4)) continue;
      groves += 1;
      const size = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < size; k += 1) {
        const gx = x + (rng() - 0.5) * 5;
        const gz = z + (rng() - 0.5) * 5;
        if (Math.hypot(gx, gz) > LAYOUT.wall - 2.5 || roadDistance(gx, gz) < LAYOUT.roadHalf + 2.6 || !clear(gx, gz, 1.5)) continue;
        const kind = rng() < 0.55 ? aspenList : pineList;
        const scale = 0.75 + rng() * 0.45;
        kind.push([gx, 0, gz, scale, rng() * Math.PI * 2]);
        colliders.push({ type: 'circle', x: gx, z: gz, r: 0.45 * scale + 0.2 });
      }
      if (rng() < 0.6) {
        const rx = x + (rng() - 0.5) * 6;
        const rz = z + (rng() - 0.5) * 6;
        if (roadDistance(rx, rz) > LAYOUT.roadHalf + 2.4 && clear(rx, rz, 1)) {
          const scale = 0.6 + rng() * 0.6;
          rockList.push([rx, 0.1, rz, scale, rng() * 6]);
          colliders.push({ type: 'circle', x: rx, z: rz, r: 0.75 * scale });
        }
      }
    }
    // Outside the wall: forest that thickens toward the foothills.
    for (let i = 0; i < 900 && pineList.length + aspenList.length < 380; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = LAYOUT.wall + 3 + Math.pow(rng(), 0.8) * 70;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (rng() > 0.35 + smooth(50, 90, r) * 0.6) continue;
      if (lakeDistance(x, z) < 1.25 || (x < 0 && Math.abs(z - LAKE.z) < LAKE.rz * 0.8 && x > LAKE.x)) continue;
      // Keep the western meadow open so the Rockies stay in view from town.
      if (-x / r > 0.45 && rng() > 0.12) continue;
      const kind = rng() < 0.72 ? pineList : aspenList;
      kind.push([x, terrainHeight(x, z), z, 0.9 + rng() * 0.8, rng() * Math.PI * 2]);
    }
    for (let i = 0; i < 70; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = LAYOUT.wall + 2 + rng() * 60;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (lakeDistance(x, z) < 1.1) continue;
      rockList.push([x, terrainHeight(x, z) + 0.1, z, 0.6 + rng() * 1.4, rng() * 6]);
    }
    let mountainPines = 0;
    // Spruce and fir climbing the lower slopes of the Rockies, up to the treeline.
    for (let i = 0; i < 9000 && mountainPines < 750; i += 1) {
      const a = Math.PI * (0.55 + rng() * 0.9);
      const r = 116 + Math.pow(rng(), 1.1) * 180;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (lakeDistance(x, z) < 1.2) continue;
      const h = terrainHeight(x, z);
      const slope = Math.hypot(terrainHeight(x + 2, z) - h, terrainHeight(x, z + 2) - h) / 2;
      const treeline = 28 + Math.sin(x * 0.05) * Math.cos(z * 0.04) * 6;
      if (h > treeline || slope > 0.75 || mountainHeight(x, z) < 2) continue;
      pineList.push([x, h - 0.2, z, 1.2 + rng() * 0.8, rng() * Math.PI * 2]);
      mountainPines += 1;
    }
    // A heap of boulders at the near end of the lake, like the rockpile at Moraine Lake.
    for (let i = 0; i < 26; i += 1) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * 4.5;
      const x = LAKE.x + LAKE.rx * 0.9 + Math.cos(a) * rr * 0.8;
      const z = LAKE.z + LAKE.rz * 0.55 + Math.sin(a) * rr;
      const height = (4.5 - rr) * 0.45;
      rockList.push([x, Math.max(terrainHeight(x, z), LAKE.level) + height, z, 1.1 + rng() * 1.3, rng() * 6]);
    }

    const instanced = (geometry, material, list, tilt = 0) => {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach(([x, y, z, scale, rot], i) => {
        p.set(x, y, z);
        q.setFromEuler(new THREE.Euler(tilt * Math.sin(rot), rot, tilt * Math.cos(rot)));
        s.setScalar(scale);
        mesh.setMatrixAt(i, matrix.compose(p, q, s));
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    // Order: trees inside the wall first so "low" quality can drop the distant ones.
    const byDistance = (list) => list.sort((u, v) => Math.hypot(u[0], u[2]) - Math.hypot(v[0], v[2]));
    pines = instanced(pine, foliage, byDistance(pineList));
    aspens = instanced(aspen, foliage, byDistance(aspenList));
    rocks = instanced(rockGeometry, rockMat, byDistance(rockList), 0.3);
    lowCounts.pine = Math.ceil(pineList.length * 0.45);
    lowCounts.aspen = Math.ceil(aspenList.length * 0.45);
    lowCounts.rock = Math.ceil(rockList.length * 0.5);
  }

  function setQuality(level) {
    const low = level === 'low';
    lakeWater.setReflect(!low);
    if (pines) pines.count = low ? lowCounts.pine : pines.instanceMatrix.count;
    if (aspens) aspens.count = low ? lowCounts.aspen : aspens.instanceMatrix.count;
    if (rocks) rocks.count = low ? lowCounts.rock : rocks.instanceMatrix.count;
    [pines, aspens, rocks, stones].forEach((mesh) => { if (mesh) mesh.castShadow = !low; });
  }

  // Waypoints for the autopilot: around the ring road or the roundabout.
  function ringRoute(fromAngle, toAngle, radius = LAYOUT.ring) {
    let diff = Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle));
    const steps = Math.max(1, Math.ceil(Math.abs(diff) / 0.35));
    const route = [];
    for (let i = 1; i <= steps; i += 1) {
      const a = fromAngle + (diff * i) / steps;
      route.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
    }
    return route;
  }

  return { colliders, boostPads, plant, setQuality, ringRoute, signs, angles, spokes, update: (seconds) => lakeWater.update(seconds) };
}

/** Small deterministic random generator so the world is the same on every visit. */
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

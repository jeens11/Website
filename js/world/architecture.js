// Architectural landmarks for each destination. Every building is built from a
// small shared palette of materials so the whole world reads as one place:
// Alberta sandstone and red tile for the campus, timber and brass for music,
// white render for the gallery, brick for the café.
//
// Local coordinates: +Z faces the centre of the world (the visitor's approach),
// -Z is away from it. Each builder returns { group, colliders } where colliders
// are local boxes/circles that are converted to world space by `placeColliders`.

let palette = null;

export function materials(THREE) {
  if (palette) return palette;
  const std = (color, roughness = 0.85, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  palette = {
    sandstone: std(0xd8c19a),
    sandstoneDark: std(0xb99d74),
    concrete: std(0xcdc8bd),
    plaster: std(0xf0ebe2, 0.8),
    timber: std(0x9c6c45, 0.8),
    timberDark: std(0x6b4a30, 0.85),
    steel: std(0x34383f, 0.55, 0.45),
    roof: std(0x4b4e54, 0.75),
    roofTile: std(0x8f4c36, 0.8),
    terracotta: std(0xb9704b, 0.78),
    brick: std(0x9a5139, 0.9),
    glass: std(0x8ea6b6, 0.2, 0.35),
    glassWarm: std(0xffdcaa, 0.45, 0, { emissive: 0xffb15c, emissiveIntensity: 0.45 }),
    brass: std(0xb38f58, 0.35, 0.75),
    clay: std(0xd39b6c, 0.65),
    pavers: std(0xcfc8ba, 0.95),
    paversDark: std(0xa9a194, 0.95),
    grass: std(0x7d9653, 1),
    bark: std(0x6a4c35, 0.9),
    canvasA: std(0xf2ece1, 0.9),
    canvasB: std(0x2f4f8f, 0.9),
    ink: std(0x1d2026, 0.7),
    clockFace: std(0xf5f2ea, 0.6),
  };
  return palette;
}

function shade(mesh, cast = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

function box(THREE, parent, material, w, h, d, x, y, z, ry = 0) {
  const mesh = shade(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material));
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  parent.add(mesh);
  return mesh;
}

function cyl(THREE, parent, material, rTop, rBottom, h, x, y, z, segments = 16) {
  const mesh = shade(new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A gable roof: a triangular prism spanning `w` (x) with its ridge along z. */
function gable(THREE, parent, material, w, h, d, x, y, z) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geometry.translate(0, 0, -d / 2);
  const mesh = shade(new THREE.Mesh(geometry, material));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A four-sided hipped/pyramid roof. */
function pyramid(THREE, parent, material, w, h, d, x, y, z) {
  const mesh = shade(new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1), material));
  mesh.rotation.y = Math.PI / 4;
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y + h / 2, z);
  parent.add(mesh);
  return mesh;
}

const boxCollider = (x, z, w, d, rot = 0) => ({ type: 'box', x, z, hw: w / 2, hd: d / 2, rot });
const circleCollider = (x, z, r) => ({ type: 'circle', x, z, r });

// ---------------------------------------------------------------------------
// Section landmarks

/** 02 Skills: a maker workshop with a north-light sawtooth roof. */
function workshop(THREE, m) {
  const group = new THREE.Group();
  const w = 11;
  const d = 6;
  box(THREE, group, m.concrete, w, 3.4, d, 0, 1.7, 0);
  // Sawtooth roof: four teeth, glazing on the steep face.
  for (let i = 0; i < 4; i += 1) {
    const x = -w / 2 + w / 8 + i * (w / 4);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 8, 0);
    shape.lineTo(w / 8, 0);
    shape.lineTo(w / 8, 1.5);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    geometry.translate(0, 0, -d / 2);
    const tooth = shade(new THREE.Mesh(geometry, m.timber));
    tooth.position.set(x, 3.4, 0);
    group.add(tooth);
    box(THREE, group, m.glass, 0.06, 1.45, d - 0.2, x + w / 8 - 0.02, 4.12, 0);
  }
  // Glazed front with timber mullions and a wide door.
  box(THREE, group, m.glass, w - 1.2, 2.3, 0.08, 0, 1.45, d / 2 + 0.02);
  for (let i = -5; i <= 5; i += 2) box(THREE, group, m.timberDark, 0.12, 2.4, 0.14, i, 1.45, d / 2 + 0.06);
  box(THREE, group, m.steel, 2.2, 0.16, 1.2, 0, 2.75, d / 2 + 0.6);
  return { group, colliders: [boxCollider(0, 0, w + 0.2, d + 0.2)] };
}

/** 03 Philosophy: a sandstone colonnade around a small campus courtyard. */
function colonnade(THREE, m) {
  const group = new THREE.Group();
  const colliders = [];
  // Back range and two short wings form a U open toward the visitor.
  box(THREE, group, m.sandstone, 13, 4.4, 3, 0, 2.2, -3.6);
  gable(THREE, group, m.roofTile, 3.6, 1.4, 13.6, 0, 4.4, -3.6).rotation.y = Math.PI / 2;
  colliders.push(boxCollider(0, -3.6, 13.2, 3.2));
  for (const side of [-1, 1]) {
    box(THREE, group, m.sandstone, 3, 4, 5.5, side * 5, 2, 0.6);
    const roof = gable(THREE, group, m.roofTile, 3.6, 1.1, 5.9, side * 5, 4, 0.6);
    roof.rotation.y = 0;
    colliders.push(boxCollider(side * 5, 0.6, 3.2, 5.7));
  }
  // Arcade along the back range.
  for (let i = -3; i <= 3; i += 1) {
    cyl(THREE, group, m.sandstoneDark, 0.22, 0.26, 3.2, i * 1.15, 1.6, -1.7, 12);
  }
  box(THREE, group, m.sandstone, 8.6, 0.5, 0.7, 0, 3.4, -1.7);
  // Courtyard: lawn, a tree and a bench.
  const lawn = shade(new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 3.2), m.grass), false);
  lawn.position.set(0, 0.05, 0.6);
  group.add(lawn);
  cyl(THREE, group, m.bark, 0.14, 0.2, 2.2, 0, 1.1, 0.6, 8);
  const crown = shade(new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 0), new THREE.MeshStandardMaterial({ color: 0xc9a13d, roughness: 0.9, flatShading: true })));
  crown.position.set(0, 2.9, 0.6);
  group.add(crown);
  colliders.push(circleCollider(0, 0.6, 1.2));
  return { group, colliders };
}

/** 04 Experience: two curved terracotta towers joined by a glass bridge, after Calgary's music venues. */
function eventHall(THREE, m) {
  const group = new THREE.Group();
  const colliders = [];
  const towers = [[-2.6, 0, 3.2, 8.5], [2.9, -0.6, 2.7, 6.5]];
  towers.forEach(([x, z, r, h], index) => {
    const shell = shade(new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.92, r, h, 28, 1, false, index ? 0.4 : -0.9, Math.PI * 1.55),
      m.terracotta,
    ));
    shell.material.side = THREE.DoubleSide;
    shell.position.set(x, h / 2, z);
    group.add(shell);
    // The open side is glazed.
    const glass = shade(new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.9, r * 0.98, h - 0.2, 20, 1, true, (index ? 0.4 : -0.9) + Math.PI * 1.55, Math.PI * 0.45),
      m.glass,
    ));
    glass.material.side = THREE.DoubleSide;
    glass.position.set(x, h / 2, z);
    group.add(glass);
    cyl(THREE, group, m.roof, r * 0.94, r * 0.94, 0.3, x, h + 0.15, z, 28);
    colliders.push(circleCollider(x, z, r + 0.1));
  });
  box(THREE, group, m.glass, 2.6, 1.6, 2.2, 0.2, 4.4, -0.3);
  box(THREE, group, m.steel, 2.7, 0.2, 2.3, 0.2, 3.5, -0.3);
  return { group, colliders };
}

/** 05 About: a sandstone campus hall with a clock tower. */
function campusHall(THREE, m) {
  const group = new THREE.Group();
  box(THREE, group, m.sandstone, 10, 4.6, 6, -1.2, 2.3, -0.5);
  pyramid(THREE, group, m.roofTile, 10.6, 2.2, 6.6, -1.2, 4.6, -0.5);
  // Regular windows.
  for (let i = -3; i <= 3; i += 1) {
    if (i === 0) continue;
    box(THREE, group, m.glass, 0.8, 1.4, 0.06, -1.2 + i * 1.3, 2.6, 2.52);
  }
  box(THREE, group, m.timberDark, 1.4, 2.4, 0.1, -1.2, 1.2, 2.54);
  box(THREE, group, m.sandstoneDark, 2.6, 0.3, 1, -1.2, 2.6, 2.9);
  // Clock tower.
  box(THREE, group, m.sandstone, 2.6, 11, 2.6, 4.4, 5.5, 0.4);
  box(THREE, group, m.sandstoneDark, 3, 0.4, 3, 4.4, 9.2, 0.4);
  pyramid(THREE, group, m.roofTile, 3, 2.6, 3, 4.4, 11, 0.4);
  for (const [dx, dz, ry] of [[0, 1.32, 0], [1.32, 0, Math.PI / 2], [-1.32, 0, Math.PI / 2], [0, -1.32, 0]]) {
    const face = shade(new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), m.clockFace), false);
    face.position.set(4.4 + dx, 8.2, 0.4 + dz);
    face.rotation.y = ry + (dz < 0 || dx < 0 ? Math.PI : 0);
    group.add(face);
    const hand = box(THREE, group, m.ink, 0.06, 0.55, 0.02, 4.4 + dx * 1.02, 8.38, 0.4 + dz * 1.02, ry);
    hand.rotation.z = 0.6;
  }
  return { group, colliders: [boxCollider(-1.2, -0.5, 10.2, 6.2), boxCollider(4.4, 0.4, 2.8, 2.8)] };
}

/** 06 Contact: a small post office pavilion with a mailbox and a bench. */
function postOffice(THREE, m) {
  const group = new THREE.Group();
  box(THREE, group, m.plaster, 6.5, 3.4, 4.2, 0, 1.7, 0);
  box(THREE, group, m.roof, 7.6, 0.25, 5.4, 0, 3.52, 0.3);
  box(THREE, group, m.glass, 3.6, 1.8, 0.06, -0.6, 1.6, 2.12);
  box(THREE, group, m.timberDark, 1.1, 2.3, 0.08, 2.1, 1.15, 2.13);
  // Mailbox.
  box(THREE, group, m.canvasB, 0.7, 1.1, 0.6, 3.6, 0.75, 3.1);
  const top = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 16, 1, false, 0, Math.PI), m.canvasB));
  top.rotation.z = Math.PI / 2;
  top.rotation.y = Math.PI / 2;
  top.position.set(3.6, 1.3, 3.1);
  group.add(top);
  // Bench.
  box(THREE, group, m.timber, 2, 0.1, 0.5, -2.2, 0.5, 3);
  box(THREE, group, m.steel, 0.1, 0.5, 0.45, -3.1, 0.25, 3);
  box(THREE, group, m.steel, 0.1, 0.5, 0.45, -1.3, 0.25, 3);
  return { group, colliders: [boxCollider(0, 0, 6.7, 4.4), circleCollider(3.6, 3.1, 0.6), boxCollider(-2.2, 3, 2.2, 0.7)] };
}

/** 01 Work: the gateway to the exhibition: two sandstone piers carrying a steel lintel. */
function exhibitionGate(THREE, m) {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    box(THREE, group, m.sandstone, 1.4, 5.6, 1.4, side * 4.6, 2.8, -2);
    box(THREE, group, m.sandstoneDark, 1.6, 0.3, 1.6, side * 4.6, 5.75, -2);
  }
  box(THREE, group, m.steel, 11, 0.5, 0.7, 0, 5.4, -2);
  return { group, colliders: [boxCollider(-4.6, -2, 1.6, 1.6), boxCollider(4.6, -2, 1.6, 1.6)] };
}

const LANDMARKS = {
  // The three project buildings form the Work exhibition, so its forecourt stays open.
  projects: (THREE) => ({ group: new THREE.Group(), colliders: [] }),
  skills: workshop,
  philosophy: colonnade,
  people: eventHall,
  education: campusHall,
  contact: postOffice,
};

export function buildLandmark(THREE, kind) {
  const builder = LANDMARKS[kind] || postOffice;
  return builder(THREE, materials(THREE));
}

// ---------------------------------------------------------------------------
// Project buildings around the Work exhibition

/** Four-Part Harmony: an open music pavilion. A barrel-vault timber roof over a
 * round stage, and four brass pipes of different heights, one per teammate. */
function musicPavilion(THREE, m) {
  const group = new THREE.Group();
  cyl(THREE, group, m.timberDark, 4.2, 4.4, 0.35, 0, 0.175, 0, 32);
  for (let i = 0; i < 6; i += 1) {
    const angle = Math.PI + (i / 5) * Math.PI;
    cyl(THREE, group, m.steel, 0.09, 0.11, 3.6, Math.cos(angle) * 3.7, 2.15, Math.sin(angle) * 3.2, 8);
  }
  const vault = shade(new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.3, 7.6, 32, 1, true, -Math.PI / 2, Math.PI), m.timber));
  vault.material.side = THREE.DoubleSide;
  vault.rotation.z = Math.PI / 2;
  vault.scale.set(1, 1, 0.42);
  vault.position.set(0, 3.9, -0.4);
  group.add(vault);
  [2.6, 3.6, 4.6, 3.1].forEach((h, i) => {
    cyl(THREE, group, m.brass, 0.26, 0.26, h, -1.65 + i * 1.1, 0.35 + h / 2, -2.6, 18);
  });
  return { group, colliders: [circleCollider(0, -0.6, 4.1)] };
}

/** AirSculpt: a white gallery whose canopy is a single sweeping stroke, like a
 * gesture drawn in the air, with a clay sculpture on a plinth outside. */
function sculptureGallery(THREE, m) {
  const group = new THREE.Group();
  box(THREE, group, m.plaster, 7.4, 4.4, 5.4, 0, 2.2, -0.8);
  box(THREE, group, m.glass, 4.6, 2.9, 0.08, -0.6, 1.5, 1.92);
  box(THREE, group, m.steel, 7.6, 0.18, 5.6, 0, 4.48, -0.8);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.6, 0.1, 2.6),
    new THREE.Vector3(-3, 3.6, 3.2),
    new THREE.Vector3(0, 4.3, 3.6),
    new THREE.Vector3(3.2, 3.2, 3.0),
    new THREE.Vector3(4.4, 0.8, 2.2),
  ]);
  const stroke = shade(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.16, 8, false), m.plaster));
  group.add(stroke);
  box(THREE, group, m.concrete, 1, 1, 1, 3.6, 0.5, 3.8);
  const clay = shade(new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), m.clay));
  clay.scale.set(1, 0.85, 1);
  clay.position.set(3.6, 1.5, 3.8);
  group.add(clay);
  return { group, colliders: [boxCollider(0, -0.8, 7.6, 5.6), boxCollider(3.6, 3.8, 1.2, 1.2), circleCollider(-4.6, 2.6, 0.4), circleCollider(4.4, 2.2, 0.4)] };
}

/** Toast Conductor: a warm brick café with lit windows, an awning and tables outside. */
function cafe(THREE, m) {
  const group = new THREE.Group();
  box(THREE, group, m.brick, 7.2, 3.6, 5.2, 0, 1.8, -0.6);
  gable(THREE, group, m.roof, 5.8, 2, 7.8, 0, 3.6, -0.6).rotation.y = Math.PI / 2;
  box(THREE, group, m.brick, 0.8, 1.8, 0.8, 2.2, 5, -1.8);
  for (const x of [-2.2, 0.2]) box(THREE, group, m.glassWarm, 1.9, 1.7, 0.06, x, 1.55, 2.02);
  box(THREE, group, m.timberDark, 1, 2.3, 0.08, 2.4, 1.15, 2.03);
  // Striped awning.
  for (let i = 0; i < 8; i += 1) {
    const stripe = box(THREE, group, i % 2 ? m.canvasA : m.terracotta, 0.9, 0.06, 1.5, -3.15 + i * 0.9, 2.75, 2.65);
    stripe.rotation.x = 0.35;
  }
  // Two tables with stools.
  for (const x of [-2.2, 1.2]) {
    cyl(THREE, group, m.timber, 0.55, 0.55, 0.06, x, 0.78, 4.4, 18);
    cyl(THREE, group, m.steel, 0.05, 0.05, 0.75, x, 0.38, 4.4, 8);
    for (const dx of [-0.85, 0.85]) cyl(THREE, group, m.timberDark, 0.2, 0.2, 0.46, x + dx, 0.23, 4.4, 10);
  }
  return { group, colliders: [boxCollider(0, -0.6, 7.4, 5.4), circleCollider(-2.2, 4.4, 1.3), circleCollider(1.2, 4.4, 1.3)] };
}

const PROJECTS = {
  'four-part-harmony': musicPavilion,
  airsculpt: sculptureGallery,
  'toast-conductor': cafe,
};

export function buildProjectBuilding(THREE, id) {
  const builder = PROJECTS[id];
  return builder ? builder(THREE, materials(THREE)) : null;
}

/** Convert local colliders to world space once the group is placed. */
export function placeColliders(group, colliders) {
  group.updateMatrixWorld(true);
  const rotation = group.rotation.y;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return colliders.map((c) => {
    const x = group.position.x + c.x * cos + c.z * sin;
    const z = group.position.z - c.x * sin + c.z * cos;
    return c.type === 'box' ? { ...c, x, z, rot: rotation + (c.rot || 0) } : { ...c, x, z };
  });
}

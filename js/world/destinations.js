// The six destinations. Each one is a paved forecourt at the end of its
// avenue, a stone sign with its number and name, a tall flag in its section
// colour (visible across the world), and an architectural landmark behind it.
import { buildLandmark, materials, placeColliders } from './architecture.js';
import { LAYOUT } from './environment.js';

/** The sign face. Re-drawn with a tick once the section has been visited. */
export function makeLabelTexture(THREE, section, visited = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  // Routed brown park sign, matching the direction signs on the roundabout.
  context.fillStyle = '#5a3f2a';
  context.fillRect(0, 0, 1024, 256);
  context.strokeStyle = '#e9dcc0';
  context.lineWidth = 8;
  context.strokeRect(18, 18, 988, 220);
  context.fillStyle = section.color;
  context.beginPath();
  context.arc(124, 128, 64, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#18211d';
  context.font = '600 58px "IBM Plex Sans", Arial, sans-serif';
  context.textAlign = 'center';
  context.fillText(section.number, 124, 149);
  context.textAlign = 'left';
  context.fillStyle = '#f6efdf';
  context.font = '700 118px Alegreya, Georgia, serif';
  context.fillText(section.label, 226, 166);
  if (visited) {
    context.fillStyle = section.color;
    context.font = '600 80px "IBM Plex Sans", Arial, sans-serif';
    context.textAlign = 'right';
    context.fillText('✓', 970, 158);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The floating place name above a destination: a coloured pin with the number,
 * the name in large type, and a tick once visited. Drawn as a sprite so it
 * always faces the camera and stays a readable size from anywhere in the world.
 */
export function makeMarkerTexture(THREE, section, visited = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 200;
  const context = canvas.getContext('2d');
  context.font = '700 76px Alegreya, Georgia, serif';
  const nameWidth = context.measureText(section.label).width;
  const width = Math.min(620, 150 + nameWidth + (visited ? 70 : 34));
  const left = (640 - width) / 2;
  // Plate with a little pointer underneath.
  context.fillStyle = 'rgba(28, 38, 32, .9)';
  context.beginPath();
  context.moveTo(left + 24, 10);
  context.arcTo(left + width, 10, left + width, 150, 24);
  context.arcTo(left + width, 150, left, 150, 24);
  context.lineTo(336, 150);
  context.lineTo(320, 178);
  context.lineTo(304, 150);
  context.arcTo(left, 150, left, 10, 24);
  context.arcTo(left, 10, left + width, 10, 24);
  context.closePath();
  context.fill();
  context.fillStyle = section.color;
  context.beginPath();
  context.arc(left + 72, 80, 46, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#18211d';
  context.font = '600 44px "IBM Plex Sans", Arial, sans-serif';
  context.textAlign = 'center';
  context.fillText(section.number, left + 72, 96);
  context.textAlign = 'left';
  context.fillStyle = '#fbf6ea';
  context.font = '700 76px Alegreya, Georgia, serif';
  context.fillText(section.label, left + 136, 106);
  if (visited) {
    context.fillStyle = section.color;
    context.font = '600 56px "IBM Plex Sans", Arial, sans-serif';
    context.fillText('✓', left + 136 + nameWidth + 18, 102);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createDestinations(THREE, scene, sections) {
  const m = materials(THREE);
  const radius = LAYOUT.gate;
  const gates = [];
  const colliders = [];
  const exclusions = [];
  const flagPole = new THREE.MeshStandardMaterial({ color: 0x34383f, roughness: 0.5, metalness: 0.5 });

  sections.forEach((section, index) => {
    const tint = new THREE.Color(section.color);
    const angle = -Math.PI / 2 + index * ((Math.PI * 2) / sections.length);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    // Local +Z faces the centre of the world.
    group.rotation.y = Math.atan2(-x, -z);
    scene.add(group);

    // Forecourt: pale pavers with a darker border.
    const forecourt = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.06, 48), m.pavers);
    forecourt.position.y = 0.03;
    forecourt.receiveShadow = true;
    group.add(forecourt);
    const border = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.12, 4, 64), m.paversDark);
    border.rotation.x = Math.PI / 2;
    border.position.y = 0.06;
    group.add(border);
    // A thin inlay in the section colour that brightens as you arrive.
    const nearRing = new THREE.Mesh(
      new THREE.RingGeometry(3.3, 3.45, 64),
      new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    nearRing.rotation.x = -Math.PI / 2;
    nearRing.position.y = 0.07;
    group.add(nearRing);

    // Stone sign on the left of the forecourt, readable on approach.
    const sign = new THREE.Group();
    sign.position.set(-3.4, 0, 1.2);
    sign.rotation.y = 0.35;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.5), m.sandstoneDark);
    plinth.position.y = 0.52;
    plinth.castShadow = plinth.receiveShadow = true;
    sign.add(plinth);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.775), new THREE.MeshBasicMaterial({ map: makeLabelTexture(THREE, section) }));
    label.position.set(0, 0.55, 0.26);
    sign.add(label);
    group.add(sign);

    // Flag in the section colour: the landmark you steer by from far away.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 9, 8), flagPole);
    pole.position.set(3.6, 4.5, -1.2);
    pole.castShadow = true;
    group.add(pole);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.1, 8, 1),
      new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9, side: THREE.DoubleSide }),
    );
    flag.position.set(4.52, 8.35, -1.2);
    group.add(flag);

    // Floating name above the landmark, readable from anywhere in the world.
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeMarkerTexture(THREE, section),
      depthTest: false,
      depthWrite: false,
      transparent: true,
      sizeAttenuation: false,
    }));
    marker.center.set(0.5, 0.05);
    marker.renderOrder = 10;
    marker.position.set(x, 12.5, z);
    scene.add(marker);

    // The landmark sits behind the forecourt.
    const landmark = buildLandmark(THREE, section.landmark);
    landmark.group.position.set(0, 0, -8.2);
    group.add(landmark.group);

    // Invisible click target over the sign and forecourt.
    const hitbox = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    hitbox.position.set(0, 3, -4);
    group.add(hitbox);

    // World-space colliders: the building, sign and flag pole.
    const holder = new THREE.Group();
    holder.position.copy(group.position);
    holder.rotation.y = group.rotation.y;
    const local = landmark.colliders.map((c) => ({ ...c, z: c.z - 8.2 }));
    local.push({ type: 'box', x: -3.4, z: 1.2, hw: 1.8, hd: 0.4, rot: 0.35 });
    local.push({ type: 'circle', x: 3.6, z: -1.2, r: 0.25 });
    colliders.push(...placeColliders(holder, local));

    const back = new THREE.Vector3(0, 0, -8.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), group.rotation.y).add(group.position);
    exclusions.push([x, z, 6.5], [back.x, back.z, 8]);

    gates.push({
      section,
      group,
      pos: new THREE.Vector3(x, 0, z),
      hitbox,
      angle,
      phase: index * 0.8,
      label,
      marker,
      flag,
      nearRing,
      visited: false,
      color: tint,
    });
  });

  return { gates, radius, colliders, exclusions };
}

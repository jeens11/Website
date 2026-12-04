// Exhibition panels beside the destinations. Around the Work exhibition each
// project has its own building (music pavilion, sculpture gallery, café) with a
// low panel in front showing a screenshot; Skills and Philosophy get text panels
// that preview what is inside. Every panel opens the matching part of its page.
import { buildProjectBuilding, materials, placeColliders } from './architecture.js';

// `side` is left (-1) / right (1) as you face the destination; `radial` is the
// distance of the panel from the world centre; `tangent` how far it sits to the side.
const BOARDS = [
  { id: 'four-part-harmony', gate: 'projects', anchor: 'four-part-harmony', kind: 'case study', title: 'Four-Part Harmony', subtitle: 'Project 01 · Music pavilion', image: 'assets/cover-000.webp', side: -1, tangent: 11.5, radial: 33.5, building: true },
  { id: 'airsculpt', gate: 'projects', anchor: 'airsculpt', kind: 'case study', title: 'AirSculpt', subtitle: 'Project 02 · Sculpture gallery', image: 'assets/airsculpt/studio.webp', side: 1, tangent: 11.5, radial: 33.5, building: true },
  { id: 'toast-conductor', gate: 'projects', anchor: 'toast-conductor', kind: 'case study', title: 'Toast Conductor', subtitle: 'Project 03 · Café', image: 'assets/toast-conductor/cover-clink.webp', side: 0, tangent: 0, radial: 38.6, building: true },
  {
    id: 'skills-course', gate: 'skills', kind: 'course concepts', title: 'What I learned', subtitle: '02 · Skills', side: -1, tangent: 8.6, radial: 33.5,
    heading: '9 CPSC 581 concepts, used in 3 projects',
    lines: ['Sketching · Buxton', 'Prototyping · Houde & Hill', 'Ideation & fixation', 'Proxemics & F-formations', 'Storyboarding · Truong et al.', 'Physical computing', 'Critique'],
  },
  {
    id: 'skills-beyond', gate: 'skills', anchor: 'beyond', kind: 'my own reading', title: 'Beyond the course', subtitle: '02 · Skills', side: 1, tangent: 8.6, radial: 33.5,
    heading: 'Reading I looked up myself',
    lines: ['Heuristics · Nielsen', 'Feedforward · Djajadiningrat et al.', 'Calm technology · Weiser & Brown', 'Human-food interaction', 'Midas touch · Jacob', 'Reflective practice · Schön'],
  },
  {
    id: 'philosophy-values', gate: 'philosophy', anchor: 'values', kind: 'design values', title: 'Design for discovery', subtitle: '03 · Philosophy', side: -1, tangent: 8.6, radial: 33.5,
    heading: 'Five values',
    lines: ['01  Make the invisible visible', '02  Feedback with context', '03  Let people experiment', '04  Reduce before adding', '05  Know when to stay quiet'],
  },
  {
    id: 'philosophy-references', gate: 'philosophy', anchor: 'references', kind: 'references', title: 'Keep & drop', subtitle: '03 · Philosophy', side: 1, tangent: 8.6, radial: 33.5,
    heading: 'Tools I adopted, and set aside',
    lines: ['Kept: sketching, criteria tables', 'Kept: scenario walkthroughs', 'Kept: Wizard-of-Oz, peer critique', 'Dropped: global scores', 'Dropped: sensors that guess', 'Dropped: alarms and blame'],
  },
];
const WIDTH = 3.6;
const HEIGHT = 2.7;
const TEX_W = 1024;
const TEX_H = 768;
const HEADER = 150;
const FOOTER = 88;

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

/**
 * One painted board in the style of a park interpretive sign: a dark timber
 * header with the title, the picture or text in the middle, and a footer that
 * says how to open it. `image` is drawn once it has loaded.
 */
function paintBoard(context, board, color, image = null) {
  context.fillStyle = '#efe6d2';
  context.fillRect(0, 0, TEX_W, TEX_H);
  // Header.
  context.fillStyle = '#2f3d33';
  context.fillRect(0, 0, TEX_W, HEADER);
  context.fillStyle = color;
  context.fillRect(0, HEADER - 10, TEX_W, 10);
  context.fillStyle = '#e9dcc0';
  context.font = '500 30px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(`${board.subtitle}  ·  ${board.kind}`.toUpperCase(), 48, 52);
  context.fillStyle = '#fbf6ea';
  context.font = '700 66px Alegreya, Georgia, serif';
  context.fillText(board.title, 46, 118);

  const top = HEADER + 26;
  const bottom = TEX_H - FOOTER - 22;
  if (board.image) {
    const boxW = TEX_W - 80;
    const boxH = bottom - top;
    context.fillStyle = '#d9cdb4';
    context.fillRect(40, top, boxW, boxH);
    if (image) {
      // Cover-fit inside the frame.
      const scale = Math.max(boxW / image.width, boxH / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      context.save();
      context.beginPath();
      context.rect(40, top, boxW, boxH);
      context.clip();
      context.drawImage(image, 40 + (boxW - w) / 2, top + (boxH - h) / 2, w, h);
      context.restore();
    }
    context.strokeStyle = '#5b4632';
    context.lineWidth = 4;
    context.strokeRect(40, top, boxW, boxH);
  } else {
    context.fillStyle = '#2f3d33';
    context.font = '600 44px Alegreya, Georgia, serif';
    context.fillText(board.heading, 56, top + 50);
    const lineHeight = Math.min(58, (bottom - top - 90) / board.lines.length);
    context.font = '500 34px "IBM Plex Sans", Arial, sans-serif';
    board.lines.forEach((line, index) => {
      const y = top + 112 + index * lineHeight;
      context.fillStyle = color;
      context.beginPath();
      context.arc(68, y - 11, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2c2a26';
      context.fillText(line, 92, y);
    });
  }

  // Footer: how to open it.
  context.fillStyle = '#ddd0b5';
  context.fillRect(0, TEX_H - FOOTER, TEX_W, FOOTER);
  context.fillStyle = '#2f3d33';
  roundRect(context, 46, TEX_H - FOOTER + 20, 48, 48, 8);
  context.fill();
  context.fillStyle = '#fbf6ea';
  context.font = '600 30px "IBM Plex Sans", Arial, sans-serif';
  context.textAlign = 'center';
  context.fillText('E', 70, TEX_H - FOOTER + 55);
  context.textAlign = 'left';
  context.fillStyle = '#2f3d33';
  context.font = '500 32px "IBM Plex Sans", Arial, sans-serif';
  context.fillText('Press E or click to open', 112, TEX_H - FOOTER + 55);
  // A thin border, like the routed edge of a timber sign.
  context.strokeStyle = '#3a2d20';
  context.lineWidth = 10;
  context.strokeRect(5, 5, TEX_W - 10, TEX_H - 10);
}

function makeBoardTexture(THREE, board, color, anisotropy, loader) {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const context = canvas.getContext('2d');
  paintBoard(context, board, color);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  if (board.image) {
    loader.load(board.image, (loaded) => {
      paintBoard(context, board, color, loaded.image);
      texture.needsUpdate = true;
      loaded.dispose();
    });
  }
  return texture;
}

/** Panels (and project buildings) beside destinations; each opens its section at an anchor. */
export function createBillboards(THREE, scene, gates, { anisotropy = 1 } = {}) {
  const m = materials(THREE);
  const loader = new THREE.TextureLoader();
  const colliders = [];
  const exclusions = [];

  const boards = BOARDS.flatMap((board) => {
    const gate = gates.find((item) => item.section.id === board.gate);
    if (!gate) return [];
    const color = `#${gate.color.getHexString()}`;
    const radialX = Math.cos(gate.angle);
    const radialZ = Math.sin(gate.angle);
    const tangentX = -radialZ;
    const tangentZ = radialX;
    const x = radialX * board.radial + tangentX * board.side * board.tangent;
    const z = radialZ * board.radial + tangentZ * board.side * board.tangent;

    // Panels and buildings face a point between the world centre and the destination.
    const faceX = gate.pos.x * 0.45;
    const faceZ = gate.pos.z * 0.45;
    const facing = Math.atan2(faceX - x, faceZ - z);

    if (board.building) {
      const project = buildProjectBuilding(THREE, board.id);
      if (project) {
        // The building stands 5.6 m behind its panel.
        const bx = x - Math.sin(facing) * 5.6;
        const bz = z - Math.cos(facing) * 5.6;
        project.group.position.set(bx, 0, bz);
        project.group.rotation.y = facing;
        scene.add(project.group);
        colliders.push(...placeColliders(project.group, project.colliders));
        exclusions.push([bx, bz, 7.5]);
      }
    }
    exclusions.push([x, z, 3]);

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = facing;
    scene.add(group);

    // A timber trail kiosk: two log posts, a framed board and a small shingled roof.
    const boardY = 1.9;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, HEIGHT),
      new THREE.MeshBasicMaterial({ map: makeBoardTexture(THREE, board, color, anisotropy, loader) }),
    );
    screen.position.set(0, boardY, 0.09);
    group.add(screen);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 0.34, HEIGHT + 0.34, 0.14), m.timberDark);
    backing.position.set(0, boardY, 0);
    backing.castShadow = true;
    group.add(backing);
    const postGeometry = new THREE.CylinderGeometry(0.13, 0.15, boardY + HEIGHT / 2 + 0.75, 10);
    for (const postX of [-WIDTH / 2 - 0.3, WIDTH / 2 + 0.3]) {
      const post = new THREE.Mesh(postGeometry, m.bark);
      post.position.set(postX, (boardY + HEIGHT / 2 + 0.75) / 2, 0);
      post.castShadow = true;
      group.add(post);
    }
    const roofY = boardY + HEIGHT / 2 + 0.78;
    for (const tilt of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 1.1, 0.08, 0.72), m.roofTile);
      slab.position.set(0, roofY + 0.14, tilt * 0.3);
      slab.rotation.x = tilt * 0.42;
      slab.castShadow = true;
      group.add(slab);
    }
    // A ridge cap in the section colour that lifts when you are close enough to open the board.
    const edge = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 1.14, 0.08, 0.1), new THREE.MeshBasicMaterial({ color: gate.color }));
    edge.position.y = roofY + 0.3;
    group.add(edge);
    const caption = backing;
    colliders.push({ type: 'box', x, z, hw: WIDTH / 2 + 0.45, hd: 0.35, rot: facing });

    return [{ ...board, section: board.gate, group, hitboxes: [screen, caption], pos: new THREE.Vector3(x, 0, z), spot: null, edge }];
  });

  return { boards, colliders, exclusions };
}

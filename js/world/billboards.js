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
const WIDTH = 3.4;
const HEIGHT = 2.125;

function makeCaptionTexture(THREE, board, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 200;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fbfbf9';
  context.fillRect(0, 0, 1024, 200);
  context.fillStyle = color;
  context.fillRect(0, 0, 16, 200);
  context.fillStyle = '#161616';
  context.font = '600 72px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(board.title, 52, 104);
  context.fillStyle = '#575757';
  context.font = '500 38px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(`${board.subtitle}  ·  Press E to open`, 54, 164);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeTextTexture(THREE, board) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fbfbf9';
  context.fillRect(0, 0, 1024, 640);
  context.fillStyle = '#1e40af';
  context.font = '600 30px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(board.kind.charAt(0).toUpperCase() + board.kind.slice(1), 64, 84);
  context.fillStyle = '#161616';
  context.font = '600 50px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(board.heading, 64, 150);
  const lineHeight = Math.min(62, 400 / board.lines.length);
  context.font = '500 36px "IBM Plex Sans", Arial, sans-serif';
  context.fillStyle = '#363636';
  board.lines.forEach((line, index) => context.fillText(line, 64, 246 + index * lineHeight));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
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

    const screenMaterial = new THREE.MeshBasicMaterial({ color: 0xe9e7e1 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT), screenMaterial);
    if (board.image) {
      loader.load(board.image, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = anisotropy;
        const aspect = texture.image.width / texture.image.height;
        if (aspect > WIDTH / HEIGHT) screen.scale.y = WIDTH / aspect / HEIGHT;
        else screen.scale.x = HEIGHT * aspect / WIDTH;
        screenMaterial.map = texture;
        screenMaterial.color.set(0xffffff);
        screenMaterial.needsUpdate = true;
      });
    } else {
      const texture = makeTextTexture(THREE, board);
      texture.anisotropy = anisotropy;
      screenMaterial.map = texture;
      screenMaterial.color.set(0xffffff);
    }

    // A low, slightly tilted exhibition panel on a steel frame.
    const panelY = 1.75;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 0.2, HEIGHT + 0.2, 0.1), m.steel);
    frame.position.y = panelY;
    frame.rotation.x = -0.12;
    frame.castShadow = true;
    group.add(frame);
    screen.position.set(0, panelY, 0.06);
    screen.rotation.x = -0.12;
    group.add(screen);
    for (const postX of [-WIDTH / 2 + 0.3, WIDTH / 2 - 0.3]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, panelY, 0.08), m.steel);
      post.position.set(postX, panelY / 2, -0.06);
      post.castShadow = true;
      group.add(post);
    }
    const caption = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, WIDTH * 200 / 1024),
      new THREE.MeshBasicMaterial({ map: makeCaptionTexture(THREE, board, color) }),
    );
    caption.position.set(0, 0.38, 0.05);
    group.add(caption);
    // A thin strip in the section colour that lifts when you are close enough to open the panel.
    const edge = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 0.2, 0.05, 0.12), new THREE.MeshBasicMaterial({ color: gate.color }));
    edge.position.y = panelY + HEIGHT / 2 + 0.16;
    group.add(edge);
    colliders.push({ type: 'box', x, z, hw: WIDTH / 2 + 0.1, hd: 0.3, rot: facing });

    return [{ ...board, section: board.gate, group, hitboxes: [screen, caption], pos: new THREE.Vector3(x, 0, z), spot: null, edge }];
  });

  return { boards, colliders, exclusions };
}

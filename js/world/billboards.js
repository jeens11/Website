// Boards stand beside a destination platform and open a specific part of its page.
// Image boards show a project screenshot; text boards preview a section's content
// (check-in 1 feedback: show the sub-page content inside the 3D world).
// `side` is left (-1) / right (1) as you face the platform; `radial` pushes a board further out.
const BOARDS = [
  { id: 'four-part-harmony', gate: 'projects', anchor: 'four-part-harmony', kind: 'case study', title: 'Four-Part Harmony', subtitle: 'Project 01 · Group Project 1', image: 'assets/cover-000.webp', side: -1 },
  { id: 'airsculpt', gate: 'projects', anchor: 'airsculpt', kind: 'case study', title: 'AirSculpt', subtitle: 'Project 02 · Group Project 2', image: 'assets/airsculpt/studio.webp', side: 1 },
  { id: 'toast-conductor', gate: 'projects', anchor: 'toast-conductor', kind: 'case study', title: 'Toast Conductor', subtitle: 'Project 03 · Group Project 3', image: 'assets/toast-conductor/cover-clink.webp', side: 0, radial: 46 },
  {
    id: 'skills-course', gate: 'skills', kind: 'course concepts', title: 'What I learned', subtitle: '02 · Skills', side: -1,
    heading: '9 CPSC 581 concepts, used in 3 projects',
    lines: ['Sketching · Buxton', 'Prototyping · Houde & Hill', 'Ideation & fixation · 10+10', 'Proxemics & F-formations', 'Storyboarding · Truong et al.', 'Physical computing · sensors', 'Critique · I like / I wish / what if'],
  },
  {
    id: 'skills-beyond', gate: 'skills', anchor: 'beyond', kind: 'beyond lecture', title: 'Beyond the course', subtitle: '02 · Skills', side: 1,
    heading: 'Reading I looked up myself',
    lines: ['Heuristics · Nielsen', 'Feedforward · Djajadiningrat et al.', 'Calm technology · Weiser & Brown', 'Human-food interaction · CHI 2019', 'Midas touch · Jacob', 'Reflective practice · Schön'],
  },
  {
    id: 'philosophy-values', gate: 'philosophy', anchor: 'values', kind: 'design values', title: 'Design for discovery', subtitle: '03 · Philosophy', side: -1,
    heading: 'Five values',
    lines: ['01  Make the invisible visible', '02  Feedback with context', '03  Let people experiment', '04  Reduce before adding', '05  Know when to stay quiet'],
  },
  {
    id: 'philosophy-references', gate: 'philosophy', anchor: 'references', kind: 'reading list', title: 'Keep & drop', subtitle: '03 · Philosophy', side: 1,
    heading: 'Tools I adopted, and set aside',
    lines: ['+  Sketching, criteria tables', '+  Scenario walkthroughs', '+  Wizard-of-Oz, peer critique', '−  Global scores, extra hardware', '−  Sensors that guess', '−  Alarms and blame'],
  },
];
const WIDTH = 6.4;
const HEIGHT = 4;

function makeCaptionTexture(THREE, board, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 200;
  const context = canvas.getContext('2d');
  context.fillStyle = 'rgba(251, 251, 249, .97)';
  context.beginPath();
  context.roundRect(0, 0, 1024, 200, 22);
  context.fill();
  context.fillStyle = color;
  context.fillRect(40, 48, 8, 104);
  context.fillStyle = '#161616';
  context.font = '600 72px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(board.title, 78, 110);
  context.fillStyle = '#575757';
  context.font = '500 34px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(`${board.subtitle.toUpperCase()}  ·  PRESS E TO OPEN`, 80, 164);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The screen of a text board: a short list drawn at the same 1.6 aspect as the frame.
function makeTextTexture(THREE, board, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 1024, 640);
  gradient.addColorStop(0, '#fbfbf9');
  gradient.addColorStop(1, '#f1f1ec');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1024, 640);
  context.fillStyle = color;
  context.font = '500 30px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(board.kind.toUpperCase(), 64, 82);
  context.fillStyle = '#161616';
  context.font = '600 50px "IBM Plex Sans", Arial, sans-serif';
  context.fillText(board.heading, 64, 150);
  context.fillRect(64, 178, 120, 4);
  const lineHeight = Math.min(62, 400 / board.lines.length);
  context.font = '500 36px "IBM Plex Sans", Arial, sans-serif';
  board.lines.forEach((line, index) => {
    const y = 246 + index * lineHeight;
    context.fillStyle = color;
    context.beginPath();
    context.arc(78, y - 12, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#363636';
    context.fillText(line, 104, y);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Boards beside destination platforms; each opens its section at the matching anchor. */
export function createBillboards(THREE, scene, gates, { anisotropy = 1 } = {}) {
  const loader = new THREE.TextureLoader();
  const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x15102a, metalness: 0.5, roughness: 0.4 });

  return BOARDS.flatMap((board) => {
    const gate = gates.find((item) => item.section.id === board.gate);
    if (!gate) return [];
    const color = `#${gate.color.getHexString()}`;
    const glowMaterial = new THREE.MeshBasicMaterial({ color: gate.color });
    const tangentX = Math.cos(gate.angle + Math.PI / 2);
    const tangentZ = Math.sin(gate.angle + Math.PI / 2);
    const group = new THREE.Group();
    const radial = board.radial ?? 35;
    const x = Math.cos(gate.angle) * radial + tangentX * board.side * 10;
    const z = Math.sin(gate.angle) * radial + tangentZ * board.side * 10;
    group.position.set(x, 0, z);
    // Face a point between the arena centre and the platform.
    group.rotation.y = Math.atan2(gate.pos.x * 0.55 - x, gate.pos.z * 0.55 - z);
    scene.add(group);

    const screenMaterial = new THREE.MeshBasicMaterial({ color: 0x222034 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT), screenMaterial);
    if (board.image) {
      loader.load(board.image, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = anisotropy;
        // Fit the screenshot inside the frame at its own aspect ratio (no stretching).
        const aspect = texture.image.width / texture.image.height;
        if (aspect > WIDTH / HEIGHT) screen.scale.y = WIDTH / aspect / HEIGHT;
        else screen.scale.x = HEIGHT * aspect / WIDTH;
        screenMaterial.map = texture;
        screenMaterial.color.set(0xffffff);
        screenMaterial.needsUpdate = true;
      });
    } else {
      const texture = makeTextTexture(THREE, board, color);
      texture.anisotropy = anisotropy;
      screenMaterial.map = texture;
      screenMaterial.color.set(0xffffff);
    }

    const frame = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 0.36, HEIGHT + 0.36, 0.24), frameMaterial);
    frame.position.y = 2.6 + HEIGHT / 2;
    frame.castShadow = true;
    group.add(frame);
    screen.position.set(0, frame.position.y, 0.13);
    group.add(screen);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 0.5, 0.07, 0.3), glowMaterial);
    edge.position.y = 2.6 + HEIGHT + 0.22;
    group.add(edge);

    const caption = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, WIDTH * 200 / 1024),
      new THREE.MeshBasicMaterial({ map: makeCaptionTexture(THREE, board, color), transparent: true }),
    );
    caption.position.set(0, 1.85, 0.13);
    group.add(caption);

    for (const postX of [-WIDTH / 2 + 0.4, WIDTH / 2 - 0.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.6, 8), frameMaterial);
      post.position.set(postX, 1.3, 0);
      post.castShadow = true;
      group.add(post);
    }

    // Text boards are self-lit; only screenshot boards get a light (keeps the light count low).
    let spot = null;
    if (board.image) {
      spot = new THREE.PointLight(gate.color, 6, 10, 2);
      spot.position.set(0, 5, 2.5);
      group.add(spot);
    }

    return [{ ...board, section: board.gate, group, hitboxes: [screen, caption], pos: new THREE.Vector3(x, 0, z), spot, edge }];
  });
}

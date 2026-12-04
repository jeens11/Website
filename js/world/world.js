import { createDestinations, makeLabelTexture, makeMarkerTexture } from './destinations.js';
import { createMiniMap } from './minimap.js';
import { createCameraRig } from './camera-rig.js';
import { createPlayer } from './player.js';
import { createBillboards } from './billboards.js';
import { createAutopilot } from './autopilot.js';
import { createSky, HAZE } from './sky.js';
import { createTips } from './tips.js';
import { createEnvironment, LAYOUT } from './environment.js';
import { ARENA_RADIUS, setColliders } from './drive-physics.js';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const INTERACTION_RANGE = 12;
// The preview card appears from this far away; the section opens within INTERACTION_RANGE.
const PREVIEW_RANGE = 26;
const QUALITY_KEY = 'portfolio-graphics';
const BILLBOARD_RANGE = 7.5;

// Phones and low-core machines get fewer pixels and no shadow pass.
const LOW_POWER = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
const MAX_PIXEL_RATIO = LOW_POWER ? 1.25 : 1.75;
const MIN_PIXEL_RATIO = 0.75;
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = matchMedia('(pointer: coarse)').matches;
// How long the camera takes to glide from the home-screen orbit to the chase view.
const ORBIT_BLEND_MS = 1400;

export async function startWorld({ sections, controls, driveState, openArea, audio, onProgress }) {
  onProgress?.('Loading the 3D engine…');
  const [THREE] = await Promise.all([
    import(THREE_URL),
    // Canvas labels draw with the site fonts, so wait for them first.
    Promise.all([
      document.fonts?.load('600 62px "IBM Plex Sans"'),
      document.fonts?.load('500 34px "IBM Plex Sans"'),
      document.fonts?.load('700 76px Alegreya'),
    ]).catch(() => {}),
  ]);
  onProgress?.('Building the world…');
  return buildWorld(THREE, { sections, controls, driveState, openArea, audio });
}

function readQuality() {
  try {
    const saved = localStorage.getItem(QUALITY_KEY);
    if (saved === 'low' || saved === 'high') return saved;
  } catch { /* storage unavailable */ }
  return LOW_POWER ? 'low' : 'high';
}

function buildWorld(THREE, { sections, controls, driveState, openArea, audio }) {
  const canvas = document.getElementById('world');
  const scene = new THREE.Scene();
  // Linear haze: crisp nearby, while the Rockies fade into the warm horizon.
  scene.fog = new THREE.Fog(HAZE, 60, 1500);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1200);
  const cameraRig = createCameraRig(THREE, camera);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_POWER, alpha: false, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  let quality = readQuality();
  let maxRatio = quality === 'low' ? 1 : MAX_PIXEL_RATIO;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Golden hour: cool sky fill, warm ground bounce, and a low sun from the east
  // that lights the Rockies to the west (alpenglow) and throws long, soft shadows.
  const hemiLight = new THREE.HemisphereLight(0xc9d8ec, 0x8c7a57, 0.75);
  scene.add(hemiLight);
  const keyLight = new THREE.DirectionalLight(0xffcf98, 2.4);
  keyLight.position.set(52, 30, 38);
  keyLight.castShadow = quality !== 'low';
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.03;
  Object.assign(keyLight.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 200 });
  keyLight.shadow.camera.updateProjectionMatrix();
  scene.add(keyLight);
  createSky(THREE, scene);

  const environment = createEnvironment(THREE, scene, { sections });
  const { gates, colliders: gateColliders, exclusions: gateExclusions } = createDestinations(THREE, scene, sections);
  const boostPads = environment.boostPads;
  const player = createPlayer(THREE, scene, driveState);
  const exhibits = createBillboards(THREE, scene, gates, { anisotropy: renderer.capabilities.getMaxAnisotropy() });
  const billboards = exhibits.boards;
  // The roundabout exit signs and the map replace the old multi-board signpost.
  const signpost = { boards: [], hitboxes: [], position: { x: 999, z: 999 }, colliders: [] };
  environment.plant([
    ...gateExclusions,
    ...exhibits.exclusions,
    [driveState.start.x, driveState.start.z, 6],
    [-7.6, 15.6, 5],
    [signpost.position.x, signpost.position.z, 3],
  ]);
  environment.setQuality(quality);
  setColliders([...environment.colliders, ...gateColliders, ...exhibits.colliders, ...signpost.colliders]);
  const autopilot = createAutopilot(driveState);
  const tips = createTips(document.getElementById('worldTip'));
  const contentView = document.getElementById('contentView');
  const mapCanvas = document.getElementById('miniMap');
  const mapMarkers = document.getElementById('mapMarkers');
  const drawMiniMap = createMiniMap(mapCanvas, mapMarkers, gates, player, LAYOUT.gate + 7);
  const prompt = document.getElementById('proximityPrompt');
  const promptTitle = document.getElementById('promptTitle');
  const promptDistance = document.getElementById('promptDistance');
  const promptPreview = document.getElementById('promptPreview');
  const homeButton = document.getElementById('worldHome');
  const reward = document.getElementById('worldReward');
  const openNearButton = document.getElementById('openNear');
  const worldCoordinate = document.getElementById('worldCoordinate');
  const worldProgress = document.getElementById('worldProgress');
  const worldProgressCount = document.getElementById('worldProgressCount');
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickableGates = [
    ...gates.map((gate) => gate.hitbox),
    ...billboards.flatMap((board) => board.hitboxes),
    ...signpost.hitboxes,
  ];
  let nearestIndex = 0;
  let nearEnough = false;
  let nearBillboard = null;
  let frameTimes = 0;
  let frameCount = 0;
  let lastTime = performance.now();
  let messageUntil = 0;
  let message = '';
  let animationFrame = 0;
  let lastPromptKey = '';
  let celebratePending = false;
  let fastSince = 0;
  let visitedCount = 0;
  const startedAt = performance.now();
  // Home-screen orbit: the camera circles the arena until the visitor starts driving.
  let orbiting = !REDUCED_MOTION;
  let orbitEndedAt = 0;
  const orbitPosition = new THREE.Vector3();
  const orbitQuaternion = new THREE.Quaternion();

  function markVisited(id) {
    const gate = gates.find((item) => item.section.id === id);
    if (!gate || gate.visited) return;
    gate.visited = true;
    gate.label.material.map.dispose();
    gate.label.material.map = makeLabelTexture(THREE, gate.section, true);
    gate.label.material.needsUpdate = true;
    gate.marker.material.map.dispose();
    gate.marker.material.map = makeMarkerTexture(THREE, gate.section, true);
    gate.marker.material.needsUpdate = true;
    mapMarkers.querySelector(`[data-area="${CSS.escape(id)}"]`)?.classList.add('visited');
    const count = gates.filter((item) => item.visited).length;
    worldProgressCount.textContent = `${count}/${gates.length}`;
    worldProgress.hidden = false;
    worldProgress.classList.toggle('complete', count === gates.length);
    visitedCount = count;
    if (count === gates.length) celebratePending = true;
  }
  const onSectionOpened = (event) => {
    // Opening a section any other way (keys 1-6, the menu) ends an auto-drive.
    autopilot.cancel();
    markVisited(event.detail.id);
  };

  /** Auto-drive to a platform, then open it. Any drive input takes back control. */
  function driveTo(gate) {
    reward.hidden = true;
    autopilot.start({
      x: gate.pos.x,
      z: gate.pos.z,
      // Park on the forecourt.
      stopRadius: 3.5,
      gate,
      route: roadRoute(gate.angle, LAYOUT.spokeEnd),
      onArrive: () => openArea(gate.section.id),
    });
    const takeOver = TOUCH ? 'Touch the joystick' : 'Press any drive key';
    tips.flash(`Driving to <b>${gate.section.number} · ${gate.section.label}</b>. ${takeOver} to take over.`);
  }

  /** Waypoints that follow the roads: out to the ring road, around it, then up the avenue. */
  function roadRoute(toAngle, approachRadius) {
    const { x, z } = driveState.car;
    const fromAngle = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const gap = Math.abs(Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle)));
    const route = [];
    const at = (angle, radius) => ({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius });
    if (gap * Math.max(r, 10) <= 5) {
      // Already on the right avenue.
    } else if (r < 18.5) {
      // Inner area: in to the roundabout, round it, and out along the target avenue.
      route.push(at(fromAngle, LAYOUT.spokeStart + 1));
      route.push(...environment.ringRoute(fromAngle, toAngle, LAYOUT.roundabout + 0.6));
      route.push(at(toAngle, LAYOUT.spokeStart + 2));
    } else {
      route.push(at(fromAngle, LAYOUT.ring));
      route.push(...environment.ringRoute(fromAngle, toAngle));
    }
    route.push({ x: Math.cos(toAngle) * approachRadius, z: Math.sin(toAngle) * approachRadius });
    return route;
  }

  function driveHome() {
    const startAngle = Math.atan2(driveState.start.z, driveState.start.x);
    autopilot.start({ x: driveState.start.x, z: driveState.start.z, stopRadius: 1.5, route: roadRoute(startAngle, LAYOUT.ring - 2) });
    tips.flash('Heading back to the start.');
  }

  function handleMarkerClick(event) {
    const marker = event.target.closest('[data-area]');
    const gate = marker && gates.find((item) => item.section.id === marker.dataset.area);
    if (!gate) return;
    // Handled here instead of by the navigation's direct open.
    event.preventDefault();
    event.stopPropagation();
    audio?.play('click');
    driveTo(gate);
  }

  function celebrate() {
    celebratePending = false;
    reward.hidden = false;
    audio?.play('open');
  }

  function closeReward() {
    reward.hidden = true;
  }

  function cancelOnEscape(event) {
    if (event.code === 'Escape' && autopilot.target) autopilot.cancel();
  }

  function goHome() {
    resetWorld();
    orbiting = !REDUCED_MOTION;
  }

  function openNearest() {
    if (nearBillboard) {
      openArea(nearBillboard.section, nearBillboard.anchor);
      return;
    }
    if (nearEnough) {
      openArea(gates[nearestIndex].section.id);
      return;
    }
    message = `DRIVE CLOSER TO ${gates[nearestIndex].section.mapLabel}`;
    messageUntil = performance.now() + 1500;
  }

  function showNearest(index, distance, now) {
    nearestIndex = index;
    nearEnough = distance <= INTERACTION_RANGE;
    const gate = gates[index];
    const canOpen = nearEnough || Boolean(nearBillboard);
    // Previews start once the visitor drives, and wait while auto-driving.
    const visible = canOpen || (distance <= PREVIEW_RANGE && driveState.moved && !autopilot.target);
    const away = Math.max(1, Math.round(distance - INTERACTION_RANGE));
    const promptKey = `${visible}|${driveState.moved}|${nearBillboard?.id || index}|${canOpen || away}|${Boolean(autopilot.target)}`;
    if (promptKey !== lastPromptKey) {
      lastPromptKey = promptKey;
      prompt.classList.toggle('visible', visible);
      prompt.classList.toggle('is-far', !canOpen);
      prompt.setAttribute('aria-hidden', String(!visible));
      prompt.inert = !visible;
      openNearButton.disabled = !canOpen;
      openNearButton.textContent = canOpen ? 'Open' : `${away}M`;
      if (nearBillboard) {
        promptTitle.textContent = nearBillboard.title;
        promptDistance.textContent = `${nearBillboard.subtitle} · ${nearBillboard.kind}`;
        promptPreview.textContent = '';
        prompt.style.removeProperty('--accent');
      } else {
        promptTitle.textContent = `${gate.section.number} · ${gate.section.label}`;
        promptDistance.textContent = gate.section.summary;
        promptPreview.textContent = gate.section.preview || '';
        prompt.style.setProperty('--accent', gate.section.color);
      }
    }
    const heading = autopilot.target;
    if (heading) {
      const left = Math.hypot(heading.x - player.car.position.x, heading.z - player.car.position.z);
      const name = heading.gate ? `${heading.gate.section.number} ${heading.gate.section.mapLabel}` : 'START';
      worldCoordinate.textContent = `AUTO-DRIVING / ${name} · ${Math.round(left)}M`;
    }
    else if (now < messageUntil) worldCoordinate.textContent = message;
    else worldCoordinate.textContent = `WORLD 00 / ${gate.section.number} ${gate.section.mapLabel} · ${Math.round(distance)}M`;
  }

  function handleWorldClick(event) {
    if (event.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(clickableGates, false);
    if (!hits.length) return;
    const sign = signpost.boards.find((item) => item.meshes.includes(hits[0].object));
    if (sign) {
      driveTo(sign.gate);
      return;
    }
    const board = billboards.find((item) => item.hitboxes.includes(hits[0].object));
    if (board) {
      openArea(board.section, board.anchor);
      return;
    }
    const gate = gates.find((item) => item.hitbox === hits[0].object);
    if (gate) openArea(gate.section.id);
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function resetWorld() {
    player.reset();
    cameraRig.reset(player.car, driveState.start.heading);
    boostPads.forEach((pad) => { pad.cooldownUntil = 0; });
    autopilot.cancel();
    controls.reset();
    messageUntil = 0;
  }

  const speedValue = document.getElementById('speedValue');
  const speedFill = document.getElementById('speedFill');
  const hudColor = new THREE.Color();
  let wasBoosting = false;
  let wasNear = false;
  let lastSpeedText = '';

  function animate(now) {
    animationFrame = window.requestAnimationFrame(animate);
    // rAF timestamps can precede the build time on the first frame, so clamp both ways.
    const delta = Math.max(0, Math.min((now - lastTime) / 1000, 0.045));
    lastTime = now;
    // The section overlay is nearly opaque, so the world pauses behind it too.
    if (document.hidden || document.body.classList.contains('portfolio-mode') || contentView.classList.contains('open')) return;
    if (driveState.resetRequested) {
      resetWorld();
      audio?.play('reset');
    }
    const userDriving = driveState.input.keys.size > 0
      || Math.abs(driveState.input.joyX) > 0.08 || Math.abs(driveState.input.joyY) > 0.08;
    if (autopilot.target && userDriving) {
      autopilot.cancel();
      tips.flash('You’re driving.', 1800);
    }
    autopilot.update(now);
    const movement = player.update({ delta, now, boostPads });
    const state = driveState.car;

    let nearestDistance = Infinity;
    let nearest = 0;
    gates.forEach((gate, index) => {
      const distance = player.car.position.distanceTo(gate.pos);
      if (distance < nearestDistance) {
        nearest = index;
        nearestDistance = distance;
      }
    });
    cameraRig.update({
      car: player.car,
      heading: state.heading,
      speed: state.speed,
      steer: state.steer,
      slip: state.slip,
      boosting: movement.boosting,
      drifting: movement.drifting && Math.abs(state.slip) > 0.4,
      destination: gates[nearest]?.pos,
      destinationDistance: nearestDistance,
      now,
      delta,
    });
    // While orbiting, circle the arena; once driving starts, glide into the chase view.
    const inputActive = driveState.moved || driveState.input.keys.size > 0
      || Math.abs(driveState.input.joyX) > 0.08 || Math.abs(driveState.input.joyY) > 0.08;
    if (orbiting && inputActive) {
      orbiting = false;
      orbitEndedAt = now;
    }
    if (orbiting) {
      const angle = now * 0.00005;
      camera.position.set(Math.sin(angle) * 44, 19, Math.cos(angle) * 44);
      camera.fov = 55;
      camera.updateProjectionMatrix();
      camera.lookAt(0, 2, 0);
      orbitPosition.copy(camera.position);
      orbitQuaternion.copy(camera.quaternion);
    } else if (orbitEndedAt && now - orbitEndedAt < ORBIT_BLEND_MS) {
      const t = (now - orbitEndedAt) / ORBIT_BLEND_MS;
      const ease = t * t * (3 - 2 * t);
      camera.position.lerpVectors(orbitPosition, camera.position, ease);
      camera.quaternion.slerpQuaternions(orbitQuaternion, camera.quaternion, ease);
    }
    // Destinations: the forecourt inlay brightens as you arrive; flags move a little.
    gates.forEach((gate) => {
      const near = gate.pos.distanceTo(player.car.position) < INTERACTION_RANGE;
      gate.nearRing.material.opacity += ((near ? 0.95 : gate.visited ? 0.2 : 0.35) - gate.nearRing.material.opacity) * Math.min(1, delta * 6);
      if (!REDUCED_MOTION) gate.flag.rotation.y = Math.sin(now * 0.0012 + gate.phase) * 0.12;
      // Floating names: a steady screen size, fading out once you have arrived
      // so they never cover the building you came to see.
      const distance = gate.pos.distanceTo(camera.position);
      const height = (TOUCH ? 0.085 : 0.07) * Math.max(0.85, Math.min(1, 50 / distance));
      gate.marker.scale.set(height * 3.2, height, 1);
      const fade = Math.min(1, Math.max(0, (gate.pos.distanceTo(player.car.position) - 7) / 8));
      gate.marker.material.opacity = orbiting ? 1 : fade;
      gate.marker.visible = gate.marker.material.opacity > 0.02;
    });

    nearBillboard = null;
    let billboardDistance = BILLBOARD_RANGE;
    billboards.forEach((board) => {
      const distance = player.car.position.distanceTo(board.pos);
      if (distance < billboardDistance) {
        billboardDistance = distance;
        nearBillboard = board;
      }
      if (board.spot) board.spot.intensity = 6 + (board === nearBillboard ? 8 : 0);
      else board.edge.scale.y = board === nearBillboard ? 2.5 : 1;
    });

    showNearest(nearest, nearestDistance, now);
    drawMiniMap({ nearestIndex: nearest, near: nearEnough, target: autopilot.target });

    // Audio cues
    if (movement.boosting && !wasBoosting) audio?.play('boost');
    wasBoosting = movement.boosting;
    if (nearEnough && !wasNear) audio?.play('near');
    wasNear = nearEnough;
    audio?.update({ speed: state.speed, slip: state.slip, boosting: movement.boosting, drifting: movement.drifting });

    // Speed HUD
    const kmh = Math.round(Math.abs(state.speed) * 8);
    const text = String(kmh);
    if (text !== lastSpeedText && speedValue) {
      speedValue.textContent = text;
      lastSpeedText = text;
    }
    if (speedFill) {
      const fraction = Math.min(1, Math.abs(state.speed) / 23);
      hudColor.setHSL(0.74, 0.7, 0.62 + fraction * 0.2);
      speedFill.style.transform = `scaleX(${fraction.toFixed(3)})`;
      speedFill.style.background = `#${hudColor.getHexString()}`;
    }

    if (driveState.moved) document.body.classList.add('has-driven');
    const farFromStart = Math.hypot(state.x - driveState.start.x, state.z - driveState.start.z) > 18;
    homeButton.hidden = !farFromStart || Boolean(autopilot.target);

    if (celebratePending) celebrate();

    offerTips(now, state, movement, nearestDistance);
    tips.update(now);
    environment.update(REDUCED_MOTION ? 0 : now / 1000);

    renderer.render(scene, camera);
    adaptResolution(delta);
  }

  /** Tips respond to what the visitor is doing; each shows once per browser. */
  function offerTips(now, state, movement, nearestDistance) {
    if (autopilot.target) return;
    if (!driveState.moved && now - startedAt > 9000) {
      tips.offer('autodrive', `Not sure where to go? ${TOUCH ? 'Tap' : 'Click'} a stop on the map and the car drives itself there.`);
    }
    const speed = Math.abs(state.speed);
    if (speed > 9 && !movement.drifting && !movement.boosting) {
      fastSince ||= now;
      if (now - fastSince > 1500) {
        tips.offer('drift', TOUCH ? 'Hold <b>Drift</b> while steering to slide round corners.' : 'Hold <kbd>Space</kbd> while turning to drift.');
      }
    } else {
      fastSince = 0;
    }
    if (speed > 2 && boostPads.some((pad) => Math.hypot(state.x - pad.position.x, state.z - pad.position.z) < 9)) {
      tips.offer('boost', 'The painted chevrons on each avenue give a short speed boost.');
    }
    if (driveState.moved && nearestDistance <= PREVIEW_RANGE && !nearEnough) {
      tips.offer('preview', 'Each building tells you what’s inside as you drive up. Get closer to open it.');
    }
    if (nearEnough) {
      tips.offer('open', TOUCH ? 'Tap <b>Open</b> to see this section.' : 'Press <kbd>E</kbd> or <kbd>Enter</kbd> to open this section.');
    }
    if (Math.hypot(state.x, state.z) > ARENA_RADIUS - 0.5) {
      tips.offer('edge', TOUCH ? 'That’s the edge. Tap <b>Back to start</b> to return.' : 'That’s the edge. Press <kbd>R</kbd> to reset the car, or use <b>Back to start</b>.');
    }
    if (visitedCount >= 2 && !TOUCH) {
      tips.offer('numbers', 'Press <kbd>1</kbd> to <kbd>6</kbd> to jump straight to a section.');
    }
    if (visitedCount >= 1) {
      tips.offer('autodrive', `${TOUCH ? 'Tap' : 'Click'} a stop on the map and the car drives you there.`);
    }
  }

  // Lower the pixel ratio when frames run long, and raise it again when there is headroom.
  function adaptResolution(delta) {
    frameTimes += delta;
    frameCount += 1;
    if (frameCount < 90) return;
    const average = frameTimes / frameCount;
    frameTimes = 0;
    frameCount = 0;
    const ceiling = Math.min(window.devicePixelRatio || 1, maxRatio);
    let next = pixelRatio;
    if (average > 1 / 45) next = Math.max(MIN_PIXEL_RATIO, pixelRatio - 0.15);
    else if (average < 1 / 58) next = Math.min(ceiling, pixelRatio + 0.1);
    if (Math.abs(next - pixelRatio) > 0.01) {
      pixelRatio = next;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  /** Graphics: High keeps shadows and the full forest; Low drops both and caps resolution. */
  const graphicsToggle = document.getElementById('graphicsToggle');
  function applyQuality() {
    const low = quality === 'low';
    renderer.shadowMap.enabled = !low;
    keyLight.castShadow = !low;
    environment.setQuality(quality);
    maxRatio = low ? 1 : MAX_PIXEL_RATIO;
    pixelRatio = Math.min(Math.max(MIN_PIXEL_RATIO, pixelRatio), Math.min(window.devicePixelRatio || 1, maxRatio));
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    scene.traverse((object) => {
      const list = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
      list.forEach((material) => { material.needsUpdate = true; });
    });
    if (graphicsToggle) {
      graphicsToggle.textContent = `Graphics: ${low ? 'Low' : 'High'}`;
      graphicsToggle.setAttribute('aria-pressed', String(!low));
    }
  }
  function toggleQuality() {
    quality = quality === 'low' ? 'high' : 'low';
    try { localStorage.setItem(QUALITY_KEY, quality); } catch { /* storage unavailable */ }
    applyQuality();
  }
  graphicsToggle?.addEventListener('click', toggleQuality);
  applyQuality();

  // ?debug in the URL exposes a teleport for testing camera angles.
  if (new URLSearchParams(location.search).has('debug')) {
    window.__world = {
      place(x, z, heading) {
        Object.assign(driveState.car, { x, z, heading, speed: 0 });
        player.car.position.set(x, 0, z);
        player.car.rotation.y = heading;
        driveState.moved = true;
        orbiting = false;
        orbitEndedAt = 0;
        cameraRig.reset(player.car, heading);
      },
      driveTo: (id) => driveTo(gates.find((gate) => gate.section.id === id)),
      state: driveState,
      info: () => ({ ...renderer.info.render, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
    };
  }

  canvas.addEventListener('pointerdown', handleWorldClick);
  window.addEventListener('resize', resize);
  document.addEventListener('portfolio:open-nearest', openNearest);
  document.addEventListener('portfolio:section-opened', onSectionOpened);
  document.addEventListener('portfolio:world-home', goHome);
  document.addEventListener('keydown', cancelOnEscape);
  mapMarkers.addEventListener('click', handleMarkerClick);
  homeButton.addEventListener('click', driveHome);
  document.getElementById('worldRewardClose').addEventListener('click', closeReward);
  controls.setOpenNearest(openNearest);
  player.reset();
  cameraRig.reset(player.car, driveState.start.heading);
  resize();
  animationFrame = window.requestAnimationFrame(animate);

  return {
    reset: resetWorld,
    dispose() {
      window.cancelAnimationFrame(animationFrame);
      canvas.removeEventListener('pointerdown', handleWorldClick);
      window.removeEventListener('resize', resize);
      document.removeEventListener('portfolio:open-nearest', openNearest);
      document.removeEventListener('portfolio:section-opened', onSectionOpened);
      document.removeEventListener('portfolio:world-home', goHome);
      document.removeEventListener('keydown', cancelOnEscape);
      mapMarkers.removeEventListener('click', handleMarkerClick);
      homeButton.removeEventListener('click', driveHome);
      document.getElementById('worldRewardClose').removeEventListener('click', closeReward);
      controls.dispose();
      renderer.dispose();
    },
  };
}

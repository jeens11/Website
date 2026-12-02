import { stepDrive } from './drive-physics.js';

const WHEEL_RADIUS = 0.38;
const MAX_STEER_ANGLE = 0.5; // radians the front wheels can turn

/**
 * A compact hatchback in the site's deep blue. Forward is local -Z.
 * The body (`chassis`) leans and pitches; the wheels stay planted, steer at
 * the front and roll with the ground speed.
 */
export function createPlayer(THREE, scene, driveState) {
  const car = new THREE.Group();
  car.name = 'portfolio-car';
  scene.add(car);
  const chassis = new THREE.Group();
  car.add(chassis);

  const paint = new THREE.MeshStandardMaterial({ color: 0x24408e, metalness: 0.35, roughness: 0.38 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1f2a36, metalness: 0.5, roughness: 0.12 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x151618, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8c9cc, metalness: 0.75, roughness: 0.3 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff0c8, emissiveIntensity: 0.55 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x8e1d1d, emissive: 0xc22a22, emissiveIntensity: 0.25 });
  const reverseMat = new THREE.MeshStandardMaterial({ color: 0xdedcd5, emissive: 0xffffff, emissiveIntensity: 0 });

  function box(w, h, d, material, x, y, z, parent = chassis) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Body: lower shell, shoulder, bonnet and tailgate.
  box(1.86, 0.5, 3.9, paint, 0, 0.62, 0);
  box(1.8, 0.16, 1.1, paint, 0, 0.94, -1.35).rotation.x = 0.08;      // bonnet
  // Cabin with glazing and pillars.
  box(1.6, 0.62, 1.95, glass, 0, 1.18, 0.22);
  box(1.66, 0.08, 2.02, paint, 0, 1.52, 0.25);                       // roof
  for (const x of [-0.8, 0.8]) {
    box(0.07, 0.62, 0.1, paint, x, 1.18, -0.72);                     // A pillars
    box(0.07, 0.62, 0.12, paint, x, 1.18, 1.17);                     // C pillars
    box(0.12, 0.1, 0.22, trim, x * 1.13, 1.05, -0.62);               // mirrors
  }
  // Bumpers and sills.
  box(1.9, 0.26, 0.22, trim, 0, 0.44, -1.98);
  box(1.9, 0.26, 0.22, trim, 0, 0.44, 1.98);
  for (const x of [-0.94, 0.94]) box(0.06, 0.14, 2.2, trim, x, 0.42, 0);
  // Wheel arches (dark, so the wheels read clearly).
  for (const x of [-0.92, 0.92]) for (const z of [-1.28, 1.28]) box(0.08, 0.5, 1.05, trim, x, 0.62, z);
  // Lights.
  box(0.46, 0.13, 0.06, headMat, -0.6, 0.76, -1.96);
  box(0.46, 0.13, 0.06, headMat, 0.6, 0.76, -1.96);
  const tailL = box(0.42, 0.14, 0.06, brakeMat, -0.62, 0.8, 1.96);
  const tailR = box(0.42, 0.14, 0.06, brakeMat, 0.62, 0.8, 1.96);
  box(0.16, 0.1, 0.05, reverseMat, -0.25, 0.8, 1.97);
  box(0.16, 0.1, 0.05, reverseMat, 0.25, 0.8, 1.97);

  // Wheels: pivot (steers) > spinner (rolls).
  const wheels = [];
  const tyreGeometry = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.3, 22);
  const rimGeometry = new THREE.CylinderGeometry(WHEEL_RADIUS * 0.6, WHEEL_RADIUS * 0.6, 0.32, 18);
  const spokeGeometry = new THREE.BoxGeometry(0.33, WHEEL_RADIUS * 1.08, 0.07);
  for (const x of [-0.96, 0.96]) {
    for (const z of [-1.28, 1.28]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, WHEEL_RADIUS, z);
      car.add(pivot);
      const spinner = new THREE.Group();
      pivot.add(spinner);
      const tyre = new THREE.Mesh(tyreGeometry, tyreMat);
      tyre.rotation.z = Math.PI / 2;
      tyre.castShadow = true;
      spinner.add(tyre);
      const rim = new THREE.Mesh(rimGeometry, rimMat);
      rim.rotation.z = Math.PI / 2;
      spinner.add(rim);
      for (let s = 0; s < 5; s += 1) {
        const spoke = new THREE.Mesh(spokeGeometry, trim);
        spoke.rotation.x = (s / 5) * Math.PI;
        spinner.add(spoke);
      }
      wheels.push({ pivot, spinner, front: z < 0 });
    }
  }

  // A soft headlight pool on the road ahead (no visible beams in daylight).
  const headlight = new THREE.SpotLight(0xfff0d0, 18, 26, 0.5, 0.7, 1.6);
  headlight.position.set(0, 0.8, -1.9);
  headlight.target.position.set(0, 0, -12);
  chassis.add(headlight, headlight.target);

  let roll = 0;
  let pitch = 0;
  let spin = 0;
  let steerAngle = 0;
  let lastSpeed = 0;

  function reset() {
    const { start, car: state } = driveState;
    Object.assign(state, { x: start.x, z: start.z, heading: start.heading, speed: 0, steer: 0, slip: 0, boost: 0 });
    driveState.moved = false;
    driveState.resetRequested = false;
    car.position.set(start.x, 0, start.z);
    car.rotation.set(0, start.heading, 0);
    chassis.rotation.set(0, 0, 0);
    roll = pitch = spin = steerAngle = lastSpeed = 0;
    wheels.forEach(({ pivot, spinner }) => { pivot.rotation.y = 0; spinner.rotation.x = 0; });
    document.body.classList.remove('is-driving', 'is-boosting');
  }

  function update({ delta, now, boostPads = [] }) {
    const movement = stepDrive(driveState, { delta, now, boostPads });
    const { car: state, input } = driveState;
    const drifting = input.keys.has('drift');
    car.position.x = state.x;
    car.position.z = state.z;
    car.rotation.y = state.heading;

    const targetSteer = -state.steer * MAX_STEER_ANGLE * (drifting ? 1.2 : 1);
    steerAngle += (targetSteer - steerAngle) * (1 - Math.exp(-12 * delta));
    spin -= (state.speed / WHEEL_RADIUS) * delta;
    wheels.forEach(({ pivot, spinner, front }) => {
      pivot.rotation.y = front ? steerAngle : 0;
      spinner.rotation.x = spin;
    });

    // Gentle body roll in turns and pitch under acceleration/braking.
    const accel = delta > 0 ? (state.speed - lastSpeed) / delta : 0;
    lastSpeed = state.speed;
    const speedNorm = Math.min(1, Math.abs(state.speed) / 14);
    const targetRoll = state.steer * speedNorm * 0.05 + state.slip * 0.01;
    const targetPitch = clamp(accel * 0.003, -0.035, 0.035);
    roll += (targetRoll - roll) * (1 - Math.exp(-7 * delta));
    pitch += (targetPitch - pitch) * (1 - Math.exp(-7 * delta));
    chassis.rotation.z = roll;
    chassis.rotation.x = pitch;
    chassis.rotation.y = -state.slip * 0.04;

    const braking = input.keys.has('down') || input.joyY < -0.22 || Boolean(driveState.autoInput?.brake);
    const reversing = state.speed < -0.2;
    brakeMat.emissiveIntensity = braking && !reversing ? 1.6 : 0.25;
    reverseMat.emissiveIntensity = reversing ? 1.2 : 0;
    tailL.scale.y = tailR.scale.y = braking ? 1.3 : 1;

    const driving = Math.abs(state.speed) > 0.08 || inputIsActive(input);
    document.body.classList.toggle('is-driving', driving);
    document.body.classList.toggle('is-boosting', movement.boosting);
    return { ...movement, drifting, braking };
  }

  return { car, update, reset, setNight() {} };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function inputIsActive(input) {
  return input.keys.size > 0 || Math.abs(input.joyX) > 0.08 || Math.abs(input.joyY) > 0.08;
}

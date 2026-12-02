export const ARENA_RADIUS = 46;
const CAR_RADIUS = 1.35;
const damp = (current, target, amount) => current + (target - current) * amount;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

let colliders = [];
/** Static obstacles (buildings, trees, signs) the car cannot drive through. */
export function setColliders(list) {
  colliders = list;
}

/** Push the car out of one obstacle. Returns the outward normal if it hit. */
function resolve(car, c) {
  if (c.type === 'circle') {
    const dx = car.x - c.x;
    const dz = car.z - c.z;
    const distance = Math.hypot(dx, dz);
    const min = c.r + CAR_RADIUS;
    if (distance >= min || distance < 1e-5) return null;
    const nx = dx / distance;
    const nz = dz / distance;
    car.x += nx * (min - distance);
    car.z += nz * (min - distance);
    return [nx, nz];
  }
  const cos = Math.cos(c.rot);
  const sin = Math.sin(c.rot);
  const dx = car.x - c.x;
  const dz = car.z - c.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const cx = clamp(lx, -c.hw, c.hw);
  const cz = clamp(lz, -c.hd, c.hd);
  let ex = lx - cx;
  let ez = lz - cz;
  let distance = Math.hypot(ex, ez);
  if (distance >= CAR_RADIUS) return null;
  let push;
  if (distance > 1e-5) {
    ex /= distance; ez /= distance;
    push = CAR_RADIUS - distance;
  } else {
    // The centre is inside the box: leave by the nearest face.
    const px = c.hw - Math.abs(lx);
    const pz = c.hd - Math.abs(lz);
    if (px < pz) { ex = Math.sign(lx) || 1; ez = 0; push = px + CAR_RADIUS; }
    else { ex = 0; ez = Math.sign(lz) || 1; push = pz + CAR_RADIUS; }
  }
  const nx = ex * cos + ez * sin;
  const nz = -ex * sin + ez * cos;
  car.x += nx * push;
  car.z += nz * push;
  return [nx, nz];
}

/** Advance the shared vehicle state by one frame, independent of Three.js. */
export function stepDrive(state, { delta, now, boostPads = [] }) {
  const { input, car } = state;
  const { keys, joyX, joyY } = input;
  const auto = state.autoInput;

  const forward = keys.has('up') || joyY > 0.17 || Boolean(auto?.forward);
  const reverse = keys.has('down') || joyY < -0.22 || Boolean(auto?.brake);
  const drifting = keys.has('drift');
  // Keys steer fully; the joystick steers in proportion to how far it is pushed.
  const keyTurn = Number(keys.has('right')) - Number(keys.has('left'));
  const stickTurn = Math.abs(joyX) > 0.12 ? Math.sign(joyX) * Math.min(1, (Math.abs(joyX) - 0.12) / 0.7) : 0;
  const turnInput = keyTurn || stickTurn || auto?.turn || 0;
  let throttle = Math.min(1, Math.max(0.35, (joyY - 0.17) / 0.6));
  if (keys.has('up')) throttle = 1;
  else if (auto?.forward) throttle = auto.throttle;

  let boosting = car.boost > 0;
  if (!boosting && car.speed > 0.3) {
    const pad = boostPads.find((item) => now > item.cooldownUntil
      && Math.hypot(car.x - item.position.x, car.z - item.position.z) < 1.9);
    if (pad) {
      pad.cooldownUntil = now + 3200;
      car.boost = 1.1;
      car.speed = Math.min(19, car.speed + 4);
      boosting = true;
    }
  }

  // Gentle, predictable acceleration; firmer braking than accelerating.
  const acceleration = boosting ? 11 : (drifting ? 10 : 8.5);
  const maxForward = boosting ? 19 : (drifting ? 17 : 14);
  const cap = maxForward * (boosting ? 1 : throttle);
  if (forward && car.speed < cap) car.speed = Math.min(cap, car.speed + acceleration * delta);
  else if (forward) car.speed = Math.max(cap, car.speed * Math.exp(-0.6 * delta));
  else if (reverse) {
    if (car.speed > 0.25) car.speed = Math.max(0, car.speed - 20 * delta);
    else car.speed = Math.max(-5, car.speed - 7 * delta);
  } else {
    car.speed *= Math.exp(-(drifting ? 0.25 : 0.7) * delta);
  }
  if (Math.abs(car.speed) < 0.035) car.speed = 0;

  car.steer = damp(car.steer, turnInput, Math.min(1, delta * (turnInput ? 6 : 9)));
  // Steering tightens at low speed and relaxes a little at top speed.
  const steerGrip = 1 - Math.min(1, Math.abs(car.speed) / 20) * 0.3;
  car.heading -= car.steer
    * (drifting ? 1.7 : 1.3) * steerGrip
    * delta
    * Math.min(1, Math.abs(car.speed) / 2.5)
    * (car.speed < 0 ? -1 : 1);

  const slideTarget = drifting ? turnInput * Math.abs(car.speed) * 0.22 : 0;
  car.slip = damp(car.slip, slideTarget, Math.min(1, delta * (drifting ? 4 : 8)));

  // Three.js car models face local -Z; a right turn therefore decreases Y heading.
  const headingX = -Math.sin(car.heading);
  const headingZ = -Math.cos(car.heading);
  const rightX = Math.cos(car.heading);
  const rightZ = -Math.sin(car.heading);
  const previousX = car.x;
  const previousZ = car.z;

  car.x += (headingX * car.speed + rightX * car.slip) * delta;
  car.z += (headingZ * car.speed + rightZ * car.slip) * delta;
  car.boost = Math.max(0, car.boost - delta);

  // Obstacles: slide along walls; lose the speed that went into the wall.
  let hit = false;
  for (let pass = 0; pass < 2; pass += 1) {
    for (const collider of colliders) {
      if (Math.abs(car.x - collider.x) > 12 || Math.abs(car.z - collider.z) > 12) continue;
      const normal = resolve(car, collider);
      if (!normal) continue;
      hit = true;
      const into = headingX * normal[0] + headingZ * normal[1];
      if (into * Math.sign(car.speed || 1) < 0) car.speed *= 1 - Math.min(0.9, Math.abs(into) * 0.9);
      car.slip *= 0.5;
    }
  }

  // Soft boundary just inside the stone wall.
  const reach = Math.hypot(car.x, car.z);
  if (reach > ARENA_RADIUS) {
    car.x *= ARENA_RADIUS / reach;
    car.z *= ARENA_RADIUS / reach;
    car.speed *= Math.exp(-2.4 * delta);
  }
  state.moved ||= Math.hypot(car.x - previousX, car.z - previousZ) > 0.001;

  return { headingX, headingZ, speed: car.speed, boosting, hit };
}

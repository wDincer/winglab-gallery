import { createFlightState, stepFlight, clamp } from './flight.js';
import {
  BRIDGES, CONFIG, createRun, stepFestival, detectFestivalCollision, updateRun,
  probes, segmentDistance
} from './festival.js?v=gokbey15';

const RAD = Math.PI / 180;
const FAR_END = BRIDGES.at(-1).distance + 180;
const SHOT_SPEED = 360, COOLDOWN = .6, LOCK_RANGE = 1000, HITS_TO_WIN = 5;
const origin = { x: 0, y: 0, z: 0 };
const position = s => ({ x: s.x, y: s.altitude + 2.15, z: -s.distance });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const wrap = angle => (angle + 360) % 360;
const offset = (angle, base) => (angle - base + 540) % 360 - 180;

function flight() {
  return { ...createFlightState(), vehicle: 'airplane', altitude: CONFIG.towerHeight };
}

export function createDuel() {
  return {
    pilot: flight(),
    hunter: { ...flight(), distance: FAR_END, x: 18, heading: 180, flying: true,
      pursuit: false, turning: false },
    run: createRun(), time: 0, hits: 0, shots: 0, nextShot: 0, projectiles: [],
    events: [[], []], finished: false, winner: null, reason: null
  };
}

function emit(duel, type, data) {
  for (const queue of duel.events) queue.push({ type, ...data });
}

// Keep the original bank, climb and power response. Limit the heading offset
// on this straight route and ease back to its bearing when the pilot levels.
function fly(state, input, dt, run) {
  const controls = {
    active: true, angle: input.angle ?? 90, leftAngle: input.leftAngle,
    rightAngle: input.rightAngle, closed: input.closed, bank: input.bank,
    bodyThrottle: input.bodyThrottle
  };
  const x = state.x, distance = state.distance;
  if (run) stepFestival(state, controls, run, dt);
  else stepFlight(state, controls, dt);
  const moved = Math.hypot(state.x - x, state.distance - distance);
  const bearing = run || state.pursuit ? 0 : 180;
  let turn = clamp(offset(state.heading, bearing), -22, 22);
  if (!controls.bank) turn *= Math.exp(-3 * dt);
  state.heading = wrap(bearing + turn);
  state.x = x + Math.sin(state.heading * RAD) * moved;
  state.distance = distance + Math.cos(state.heading * RAD) * moved;
}

function flyHunter(duel, input, dt) {
  const h = duel.hunter, lead = h.distance - duel.pilot.distance;
  if (!h.turning && (h.pursuit ? lead > 180 || h.distance >= FAR_END : lead < -65 || h.distance <= 40)) {
    h.turning = true;
    h.pursuit = !h.pursuit;
  }
  if (h.turning) {
    // Hover and pivot after a pass, without aiming at the pilot or firing.
    const delta = offset(h.pursuit ? 0 : 180, h.heading), limit = 120 * dt;
    h.heading = wrap(h.heading + clamp(delta, -limit, limit));
    h.turning = Math.abs(delta) > limit;
    h.bank *= Math.exp(-10 * dt);
    h.pitch *= Math.exp(-3 * dt);
    h.speed = h.verticalSpeed = 0;
    return;
  }
  fly(h, input, dt);
  h.x = clamp(h.x, -CONFIG.bridgeHalfWidth + 12, CONFIG.bridgeHalfWidth - 12);
  h.altitude = clamp(h.altitude, 40, 110);
  if ((h.altitude === 40 && h.verticalSpeed < 0) || (h.altitude === 110 && h.verticalSpeed > 0)) {
    h.verticalSpeed = h.pitch = 0;
  }
}

function aim(duel) {
  const h = duel.hunter, p = duel.pilot, yaw = h.heading * RAD;
  const dx = p.x - h.x, dy = p.altitude - h.altitude, dd = p.distance - h.distance;
  const depth = dx * Math.sin(yaw) + dd * Math.cos(yaw);
  const side = dx * Math.cos(yaw) - dd * Math.sin(yaw);
  const range = Math.hypot(dx, dy, dd);
  const locked = !duel.finished && !h.turning && depth > 8 && range <= LOCK_RANGE &&
    Math.hypot(side, dy) <= 6 + depth * .045;
  return { range, locked };
}

function fire(duel) {
  const h = duel.hunter, p = duel.pilot;
  if (h.turning || duel.time + 1e-9 < duel.nextShot) return;
  const yaw = h.heading * RAD, pitch = h.pitch * RAD;
  const start = { x: h.x + Math.sin(yaw) * 5, y: h.altitude + 2.15, z: -h.distance - Math.cos(yaw) * 5 };
  let vx = SHOT_SPEED * Math.sin(yaw) * Math.cos(pitch);
  let vy = SHOT_SPEED * Math.sin(pitch);
  let vz = -SHOT_SPEED * Math.cos(yaw) * Math.cos(pitch);
  if (aim(duel).locked) {
    // Lead the current flight path once. Projectiles never home in afterwards.
    const d = sub(position(p), start);
    const sx = Math.sin(p.heading * RAD) * p.speed * .514444;
    const sy = p.verticalSpeed, sz = -Math.cos(p.heading * RAD) * p.speed * .514444;
    const a = SHOT_SPEED ** 2 - sx ** 2 - sy ** 2 - sz ** 2;
    const b = d.x * sx + d.y * sy + d.z * sz;
    const c = d.x ** 2 + d.y ** 2 + d.z ** 2;
    const t = (b + Math.sqrt(b * b + a * c)) / a;
    vx = d.x / t + sx;
    vy = d.y / t + sy;
    vz = d.z / t + sz;
  }
  duel.nextShot = duel.time + COOLDOWN;
  const id = ++duel.shots;
  duel.projectiles.push({ id, ...start, vx, vy, vz, age: 0 });
  emit(duel, 'fire', { id, position: start });
}

function blocked(a, b) {
  return BRIDGES.some(bridge => {
    const z = -bridge.distance;
    if ((a.z - z) * (b.z - z) > 0) return false;
    const t = (z - a.z) / (b.z - a.z || 1);
    const x = Math.abs(a.x + (b.x - a.x) * t), y = a.y + (b.y - a.y) * t;
    return (Math.abs(x - bridge.halfWidth) < 2 && y < 123) ||
      (x < bridge.halfWidth + 12 && CONFIG.deckLevels.some(level => Math.abs(level - y) <= CONFIG.deckThickness / 2));
  });
}

function advanceShots(duel, previous, dt) {
  const start = position(previous), end = position(duel.pilot);
  duel.projectiles = duel.projectiles.filter(shot => {
    const from = { x: shot.x, y: shot.y, z: shot.z };
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.z += shot.vz * dt;
    shot.age += dt;
    if (blocked(from, shot) || duel.hits >= HITS_TO_WIN) return false;
    if (segmentDistance(origin, sub(from, start), sub(shot, end)) <= 2.5) {
      duel.hits++;
      emit(duel, 'hit', { id: shot.id, hits: duel.hits, position: end });
      return false;
    }
    return shot.age < 3;
  });
}

function collided(p0, p1, h0, h1) {
  const start = sub(position(p0), position(h0)), end = sub(position(p1), position(h1));
  if (segmentDistance(origin, start, end) > 20) return false;
  // Level rotors sweep the two 6.6 m discs shown by the model, including
  // the sectors between the four sampled blade tips.
  if ([p0, p1, h0, h1].every(s => Math.abs(s.bank) < 1 && Math.abs(s.pitch) < 1)) {
    const rotor = v => ({ x: v.x, y: v.y * (13.2 / .25), z: v.z });
    if (segmentDistance(origin, rotor(start), rotor(end)) <= 13.2) return true;
  }
  const beforeP = probes(p0), afterP = probes(p1), beforeH = probes(h0), afterH = probes(h1);
  return afterP.some((p, i) => afterH.some((h, j) =>
    segmentDistance(origin, sub(beforeP[i], beforeH[j]), sub(p, h)) <= p.r + h.r));
}

function recover(duel, role, reason) {
  const p = duel.pilot, h = duel.hunter;
  if (role === 'pilot') {
    const checkpoint = duel.run.passed.at(-1);
    const distance = checkpoint ? BRIDGES[checkpoint.id - 1].distance + 24 : 0;
    const x = Math.abs(distance - h.distance) < 25 ? (h.x < 0 ? 24 : -24) : 0;
    Object.assign(p, flight(), { x, distance, time: duel.time, flying: !!checkpoint });
  } else {
    const distance = h.distance + (h.pursuit ? -40 : 40);
    const x = Math.abs(distance - p.distance) < 25 && p.x >= 0 ? -18 : 18;
    Object.assign(h, flight(), {
      x, distance, time: duel.time, flying: true, turning: false, heading: h.pursuit ? 0 : 180
    });
  }
  emit(duel, 'respawn', { role, reason });
}

function finish(duel, reason) {
  duel.finished = true;
  duel.reason = reason;
  duel.winner = reason === 'finish' ? 'pilot' : 'hunter';
  duel.projectiles = [];
  emit(duel, 'result', { winner: duel.winner, reason, position: position(duel.pilot) });
}

export function stepDuel(duel, inputs, dt) {
  if (duel.finished || !(dt > 0)) return;
  dt = Math.min(dt, .1);
  const [pilot, hunter] = inputs;
  const p = duel.pilot, h = duel.hunter, run = duel.run;
  const p0 = { ...p }, h0 = { ...h };
  if (hunter.fire || hunter.firing) fire(duel);
  fly(p, pilot, dt, run);
  flyHunter(duel, hunter, dt);
  duel.time += dt;
  p.time = h.time = duel.time;

  // Test only continuous motion. Checkpoint teleports must never cause a hit.
  advanceShots(duel, p0, dt);
  if (duel.hits >= HITS_TO_WIN) return finish(duel, 'hits');
  if (collided(p0, p, h0, h)) return finish(duel, 'collision');
  const contact = detectFestivalCollision(p0, p, { birds: false });
  const obstacle = detectFestivalCollision(h0, h, { birds: false });
  if (contact) recover(duel, 'pilot', contact.type);
  else {
    const count = run.passed.length;
    const { picked, missed } = updateRun(run, p0, p);
    if (picked) emit(duel, 'coin', { picked });
    if (missed) recover(duel, 'pilot', 'missed');
    if (run.passed.length > count) emit(duel, 'gate', run.passed.at(-1));
    if (run.complete) return finish(duel, 'finish');
  }
  if (obstacle) recover(duel, 'hunter', obstacle.type);
}

export function duelView(duel, slot) {
  const role = slot === 0 ? 'pilot' : 'hunter', run = duel.run;
  return {
    role, state: { ...duel[role] }, rival: { ...(slot === 0 ? duel.hunter : duel.pilot) },
    run: {
      ...run, used: [...run.used], collected: [...run.collected],
      passed: run.passed.map(gate => ({ ...gate }))
    },
    hits: duel.hits, shots: duel.shots, cooldown: Math.max(0, duel.nextShot - duel.time),
    ...aim(duel), projectiles: duel.projectiles.map(shot => ({ ...shot })),
    winner: duel.winner, reason: duel.reason, events: duel.events[slot].splice(0)
  };
}

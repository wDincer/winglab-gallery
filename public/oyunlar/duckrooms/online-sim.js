import { createRun, stepRun, clearSight, ROOMS } from './rooms.js?v=duck-online-v1';
import { InfiniteMaze, cellAt, cellCenter } from './maze.js?v=duck-waves-v1';
import { BOX_PICKUP_RADIUS, syncPowerBoxes, sweptPickup } from './powers.js?v=duck-waves-v1';

const RAD = Math.PI / 180;
const MONSTER_RADIUS = .46, MONSTER_SPEED = 3.6, TURN_SPEED = 140;
const CAST_RANGE = 24, CAST_COS = Math.cos(25 * RAD), FREEZE = 5, STUN = 2;
const roles = ['duck', 'monster'];
const other = role => role === 'duck' ? 'monster' : 'duck';
const remaining = (seconds, dt) => seconds - dt > 1e-8 ? seconds - dt : 0;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const point = (duel, role) => role === 'duck' ? duel.run.player : duel.monster;
const blocked = (duel, role) => duel.frozen[role] > 0 || (role === 'duck' && duel.stun > 0);

function starterBox(id, start, heading) {
  const p = { x: start.x + 5 * Math.sin(heading * RAD), z: start.z - 5 * Math.cos(heading * RAD) };
  const cell = cellAt(p);
  return { id, ...p, y: 1.3, radius: BOX_PICKUP_RADIUS, cellX: cell.x, cellZ: cell.z };
}

export function createDuel() {
  const run = createRun();
  const path = run.maze.layout.pathToExit;
  const spawn = cellCenter(path[2]), toward = cellCenter(path[1]);
  const heading = (Math.atan2(toward.x - spawn.x, spawn.z - toward.z) / RAD + 360) % 360;
  const monster = {
    id: 'main', ...spawn, y: 1.35, heading, stage: 'chasing', speed: 0, moving: false,
    travelled: 0, wallHits: 0, blocked: false, impact: null
  };
  // The same seeded rooms, separate streaming windows. Each seat sees boxes
  // around its own position, and both consult the same consumed IDs.
  const monsterArea = { maze: new InfiniteMaze(), collectedBoxes: run.collectedBoxes, boxes: [], boxesCollected: 0 };
  monsterArea.maze.update(monster);
  return {
    run, monster, monsterArea,
    starters: [starterBox('start-duck', run.player, run.flight.heading), starterBox('start-monster', monster, heading)],
    charges: { duck: 0, monster: 0 }, frozen: { duck: 0, monster: 0 }, stun: 0,
    events: { duck: [], monster: [] }, winner: null, reason: null, finished: false
  };
}

function open(x, z, walls) {
  for (const w of walls) {
    const dx = Math.max(Math.abs(x - w.x) - w.w / 2, 0);
    if (dx >= MONSTER_RADIUS) continue;
    const dz = Math.max(Math.abs(z - w.z) - w.d / 2, 0);
    if (dx * dx + dz * dz < MONSTER_RADIUS ** 2) return false;
  }
  return true;
}

function walk(duel, input, dt) {
  const m = duel.monster, maze = duel.monsterArea.maze;
  const previous = { x: m.x, z: m.z };
  if (m.impact && (m.impact.remaining -= dt) <= 0) m.impact = null;
  if (blocked(duel, 'monster')) {
    m.speed = 0;
    m.moving = false;
    return;
  }
  const forward = input.forward ?? 0, right = input.strafe ?? 0;
  m.heading = (m.heading + (input.turn ?? 0) * TURN_SPEED * dt + 360) % 360;
  const h = m.heading * RAD, move = MONSTER_SPEED * dt / Math.max(1, Math.hypot(forward, right));
  const dx = (Math.sin(h) * forward + Math.cos(h) * right) * move;
  const dz = (-Math.cos(h) * forward + Math.sin(h) * right) * move;
  // Separate axes allow sliding along solid walls and through real doorways.
  // Each substep is smaller than the thinnest partition.
  const steps = Math.ceil(Math.hypot(dx, dz) / .08);
  let contact = false;
  for (let i = 0; i < steps; i++) {
    if (open(m.x + dx / steps, m.z, maze.layout.walls)) m.x += dx / steps;
    else contact = true;
    if (open(m.x, m.z + dz / steps, maze.layout.walls)) m.z += dz / steps;
    else contact = true;
  }
  if (contact && !m.blocked) {
    m.wallHits++;
    m.impact = { duration: .35, remaining: .35 };
    duel.events.monster.push('wall');
  }
  m.blocked = contact;
  const moved = distance(previous, m);
  m.speed = moved / dt;
  m.moving = m.speed > .001;
  m.travelled += moved;
  maze.update(m);
}

function boxes(duel, role) {
  const area = role === 'duck' ? duel.run : duel.monsterArea;
  const { minX, maxX, minZ, maxZ } = area.maze.layout;
  const extras = duel.starters.filter(box => !area.collectedBoxes.has(box.id) &&
    box.cellX >= minX && box.cellX <= maxX && box.cellZ >= minZ && box.cellZ <= maxZ);
  return [...syncPowerBoxes(area), ...extras];
}

function collect(duel, previous) {
  const contacts = [];
  for (const role of roles) {
    if (duel.charges[role] || blocked(duel, role)) continue;
    for (const box of boxes(duel, role)) {
      const t = sweptPickup(previous[role], point(duel, role), box);
      if (t !== null) contacts.push({ t, role, id: box.id });
    }
  }
  for (const { role, id } of contacts.sort((a, b) => a.t - b.t)) {
    if (duel.charges[role] || duel.run.collectedBoxes.has(id)) continue;
    duel.run.collectedBoxes.add(id);
    const area = role === 'duck' ? duel.run : duel.monsterArea;
    area.boxesCollected++;
    duel.charges[role] = 1;
    duel.events[role].push('pickup');
  }
}

function canCast(duel, role) {
  if (duel.finished || !duel.charges[role] || blocked(duel, role) || duel.frozen[other(role)] > 0) return false;
  const from = point(duel, role), to = point(duel, other(role)), range = distance(from, to);
  if (range > CAST_RANGE) return false;
  const heading = (role === 'duck' ? duel.run.flight.heading : duel.monster.heading) * RAD;
  const forward = (to.x - from.x) * Math.sin(heading) - (to.z - from.z) * Math.cos(heading);
  return forward >= range * CAST_COS && clearSight(from, to, duel.run.maze.layout.walls);
}

function cast(duel, inputs) {
  // Validate both intentions before applying either, so a simultaneous cast
  // is independent of seat order. Invalid attempts keep their charge.
  const ready = roles.map((role, i) => inputs[i].cast && canCast(duel, role));
  roles.forEach((role, i) => {
    if (!inputs[i].cast) return;
    if (!ready[i]) {
      duel.events[role].push('invalid-cast');
      return;
    }
    duel.charges[role] = 0;
    duel.frozen[other(role)] = FREEZE;
    duel.events[role].push('cast');
    duel.events[other(role)].push('frozen');
  });
}

function finish(duel, winner) {
  duel.finished = true;
  duel.winner = winner;
  duel.reason = winner === 'duck' ? 'exit' : 'caught';
  if (winner === 'monster') {
    duel.run.mode = 'lost';
    duel.run.reason = 'caught';
    duel.run.flight.crashed = true;
    for (const role of roles) duel.events[role].push('caught');
  }
}

export function stepDuel(duel, inputs, dt) {
  if (duel.finished || !(dt > 0)) return;
  dt = Math.min(dt, .1);
  const run = duel.run, input = inputs[0];
  const previous = { duck: { ...run.player }, monster: { ...duel.monster } };
  cast(duel, inputs);
  walk(duel, inputs[1], dt);
  stepRun(run, {
    active: true, angle: input.angle, leftAngle: input.leftAngle, rightAngle: input.rightAngle,
    bank: input.bank, flap: input.flap
  }, dt, { online: true, immobile: blocked(duel, 'duck') });
  for (const event of run.events) {
    duel.events.duck.push(event);
    if (event !== 'wall') duel.events.monster.push(event);
  }
  if (run.mode === 'won') finish(duel, 'duck');
  else if (!blocked(duel, 'monster') && distance(run.player, duel.monster) <= ROOMS.dangerRadius &&
           clearSight(run.player, duel.monster, run.maze.layout.walls)) {
    finish(duel, 'monster');
  }
  if (!duel.finished) collect(duel, previous);
  // Count this tick as frozen only after movement and catch checks. The
  // helper's stun begins at the end of the tick in which it touched the duck.
  for (const role of roles) duel.frozen[role] = remaining(duel.frozen[role], dt);
  duel.stun = run.events.includes('stun') ? STUN : remaining(duel.stun, dt);
}

export function duelView(duel, slot) {
  const role = roles[slot], run = duel.run, local = slot ? duel.monster : run;
  const events = duel.events[role].splice(0);
  const state = {
    player: { ...run.player }, flight: { ...run.flight }, room: { ...run.room },
    mode: run.mode, reason: run.reason, elapsed: run.elapsed, travelled: run.travelled,
    roomsEntered: run.roomsEntered, hasTakenOff: run.hasTakenOff, airborneLocked: run.airborneLocked,
    exit: run.exit, remainingDistance: run.remainingDistance, initialExitDistance: run.initialExitDistance,
    encounter: run.encounter, escaped: run.escaped, chaseRemaining: run.chaseRemaining,
    sightingRemaining: run.sightingRemaining, nextEncounter: run.nextEncounter, safeUntil: run.safeUntil,
    monsters: run.monsters.map(({ id, stage, x, z, age, seen, speedMultiplier }) =>
      ({ id, stage, x, z, age, seen, speedMultiplier })),
    impact: local.impact && { ...local.impact }, wallHits: local.wallHits,
    boxes: boxes(duel, role).map(box => ({ ...box })),
    boxesCollected: slot ? duel.monsterArea.boxesCollected : run.boxesCollected,
    power: null, events
  };
  return {
    role, state, monster: { ...duel.monster, impact: duel.monster.impact && { ...duel.monster.impact } },
    charges: { ...duel.charges }, frozen: { ...duel.frozen }, stun: duel.stun,
    canCast: canCast(duel, role), range: distance(run.player, duel.monster),
    winner: duel.winner, reason: duel.reason, events
  };
}

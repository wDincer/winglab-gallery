import { createEagleState, eagleBand, stepEagle } from './eagle.js';
import { DUEL, ENEMY_MAX_HEALTH, measureAim } from './duel.js';
import { CAT_GEOMETRY } from './cat-geometry.js';
import { clamp } from './flight.js';

const RAD = Math.PI / 180;
const KNOT = .514444;
const TURN_AT = 186;
const HEARTS = ENEMY_MAX_HEALTH;

function position(p) {
  return { x: p.x, y: p.altitude + 2.15, z: -p.distance };
}

function createPilot(cat, slot) {
  const flight = {
    ...createEagleState(), altitude: DUEL.launchHeight, flying: true,
    // A little over eight seconds of level flight before passing, with both
    // players within reticle lock range from the opening frame.
    heading: 180 * slot, distance: slot ? 202 : -202,
    speed: eagleBand(90).target, returning: false
  };
  return {
    cat, flight, previous: position(flight), health: HEARTS,
    shots: 0, hits: 0, nextShot: 0, events: [], status: 'playing'
  };
}

export function createDuel(firstCat = 'nyan') {
  const first = firstCat === 'shadow' ? 'shadow' : 'nyan';
  return {
    pilots: [createPilot(first, 0), createPilot(first === 'nyan' ? 'shadow' : 'nyan', 1)],
    time: 0, id: 0, finished: false, projectiles: []
  };
}

function move(pilot, input, dt) {
  const p = pilot.flight;
  const { x, distance, heading, travelled, flapCount } = p;
  pilot.previous = position(p);
  const wings = input.handsTogether ? { angle: 90, bank: 0 } : {
    angle: input.angle, leftAngle: input.leftAngle, rightAngle: input.rightAngle, bank: input.bank
  };
  stepEagle(p, {
    ...wings, active: true, flap: input.flap, vertical: input.vertical,
    launchHeight: DUEL.launchHeight, liftMultiplier: DUEL.liftMultiplier
  }, dt);

  // Preserve eagle acceleration and wing gestures, with tighter turns for a
  // small arena. An outward flight curves back to centre without teleporting.
  if (Math.hypot(x, distance) >= TURN_AT &&
      x * Math.sin(heading * RAD) + distance * Math.cos(heading * RAD) > 0) {
    p.returning = true;
  }
  if (p.returning) {
    const inward = Math.atan2(-x, -distance) / RAD;
    const delta = (inward - heading + 540) % 360 - 180;
    const turn = Math.abs(delta) > 179.999 ? -180 : delta;
    const limit = 170 * dt;
    p.heading = (heading + clamp(turn, -limit, limit) + 360) % 360;
    p.returning = Math.abs(turn) > limit;
  } else {
    p.heading = (heading + p.bank * 1.8 * dt + 360) % 360;
  }
  const moved = p.travelled - travelled;
  p.x = x + Math.sin(p.heading * RAD) * moved;
  p.distance = distance + Math.cos(p.heading * RAD) * moved;
  p.altitude = clamp(p.altitude, 10, 50);
  if ((p.altitude === 10 && p.verticalSpeed < 0) || (p.altitude === 50 && p.verticalSpeed > 0)) {
    p.verticalSpeed = p.pitch = 0;
  }
  if (p.flapCount > flapCount) pilot.events.push({ type: 'flap', position: position(p) });
}

// Lead a locked target once at launch. Later steering or a flap can dodge
// the projectile, whose velocity never changes in flight.
function launchVelocity(start, pilot, enemy) {
  const h = pilot.heading * RAD, speed = DUEL.shotSpeed + pilot.speed * KNOT;
  if (!measureAim({ flight: pilot, enemy }).locked) {
    return { vx: speed * Math.sin(h), vy: 0, vz: -speed * Math.cos(h) };
  }
  const end = position(enemy);
  const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z;
  const vx = Math.sin(enemy.heading * RAD) * enemy.speed * KNOT;
  const vy = enemy.verticalSpeed, vz = -Math.cos(enemy.heading * RAD) * enemy.speed * KNOT;
  // Solve |target + v*t - start| = speed*t for the positive interception time.
  const a = speed ** 2 - vx ** 2 - vy ** 2 - vz ** 2;
  const b = dx * vx + dy * vy + dz * vz;
  const c = dx ** 2 + dy ** 2 + dz ** 2;
  const t = (b + Math.sqrt(b * b + a * c)) / a;
  return { vx: dx / t + vx, vy: dy / t + vy, vz: dz / t + vz };
}

function shoot(duel, slot) {
  const pilot = duel.pilots[slot], enemy = duel.pilots[1 - slot];
  if (duel.time + 1e-9 < pilot.nextShot) return;
  const p = pilot.flight, start = position(p);
  start.x += Math.sin(p.heading * RAD) * 3;
  start.z -= Math.cos(p.heading * RAD) * 3;
  start.y += .8;
  pilot.nextShot = duel.time + DUEL.shotCooldown;
  pilot.shots++;
  duel.projectiles.push({
    id: ++duel.id, owner: slot, kind: pilot.cat === 'nyan' ? 'jam' : 'choco',
    ...start, ...launchVelocity(start, p, enemy.flight), age: 0
  });
  pilot.events.push({ type: 'fire', position: start });
  enemy.events.push({ type: 'enemy-fire', position: start });
}

function advanceShots(duel, dt) {
  duel.projectiles = duel.projectiles.filter(shot => {
    const shooter = duel.pilots[shot.owner], target = duel.pilots[1 - shot.owner];
    const old = target.previous, end = position(target.flight);
    // Closest point along the relative path of two moving objects this tick.
    const x = shot.x - old.x, y = shot.y - old.y, z = shot.z - old.z;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.z += shot.vz * dt;
    shot.age += dt;
    const dx = shot.x - end.x - x, dy = shot.y - end.y - y, dz = shot.z - end.z - z;
    const t = clamp(-(x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1);
    if (Math.hypot(x + dx * t, y + dy * t, z + dz * t) > CAT_GEOMETRY.hitRadius) {
      return shot.age < 5;
    }
    if (target.health > 0) {
      target.health--;
      shooter.hits++;
      target.events.push({ type: 'player-hit', position: end, hp: target.health });
      shooter.events.push({ type: 'enemy-hit', position: end, hp: target.health });
    }
    return false;
  });
}

function finish(duel) {
  duel.finished = true;
  duel.projectiles = [];
  const destroyed = duel.pilots.filter(pilot => !pilot.health);
  for (const pilot of duel.pilots) {
    pilot.status = destroyed.length === 2 ? 'draw' : pilot.health ? 'won' : 'lost';
    pilot.flight.crashed = !pilot.health;
    for (const victim of destroyed) {
      pilot.events.push({ type: 'explosion', position: position(victim.flight) });
    }
    pilot.events.push({ type: pilot.status, position: position(destroyed[0].flight) });
  }
}

export function stepDuel(duel, inputs, dt) {
  if (duel.finished || !(dt > 0)) return;
  dt = Math.min(dt, .1);
  for (const slot of [0, 1]) if (inputs[slot].fire) shoot(duel, slot);
  duel.pilots.forEach((pilot, slot) => move(pilot, inputs[slot], dt));
  duel.time += dt;
  advanceShots(duel, dt);
  // Resolve *all* hits on the same tick before deciding a win or a draw.
  if (duel.pilots.some(pilot => !pilot.health)) finish(duel);
}

export function duelView(duel, slot) {
  const me = duel.pilots[slot], other = duel.pilots[1 - slot];
  const flight = { ...me.flight }, enemy = { ...other.flight, health: other.health, cat: other.cat };
  const aim = measureAim({ flight, enemy });
  if (duel.finished) aim.locked = false;
  const projectiles = duel.projectiles.map(shot => ({
    ...shot, owner: shot.owner === slot ? 'player' : 'enemy'
  }));
  const p = position(flight);
  const incoming = projectiles.some(s => s.owner === 'enemy' &&
    (p.x - s.x) * s.vx + (p.y - s.y) * s.vy + (p.z - s.z) * s.vz > 0);
  return {
    cat: me.cat,
    state: {
      cat: me.cat, flight, enemy, health: me.health, status: me.status,
      shots: me.shots, hits: me.hits, cooldown: Math.max(0, me.nextShot - duel.time),
      aim, locked: aim.locked, time: duel.time, id: duel.id, projectiles,
      warning: Number(incoming), enemyClock: 0, invulnerable: 0, events: me.events.splice(0)
    }
  };
}

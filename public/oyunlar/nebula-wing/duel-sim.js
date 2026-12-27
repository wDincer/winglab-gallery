// One world per pair, advanced on the server. Clients supply controls only.
import { createFlightState, stepFlight, clamp } from './flight.js';
import {
  MAX_HP, HIT_DAMAGE, acquireTarget, firePlayer, flightFrame, segmentSphere,
  vec, add, sub, mul
} from './combat.js';

const RAD = Math.PI / 180;
const HULL_RADIUS = 7;
const TURN_BACK_AT = 365;

function createPilot(slot) {
  const state = {
    ...createFlightState(), vehicle: 'airplane', flying: true, initialClimbComplete: true,
    speed: 90, altitude: 120, distance: slot ? 255 : -255, heading: slot * 180,
    returning: false
  };
  const { position, forward } = flightFrame(state);
  return {
    state, position, previous: position, velocity: mul(forward, state.speed * .514444),
    hp: MAX_HP, flash: 0, hits: 0, volleys: 0, nextShot: 0, events: []
  };
}

export function createDuel() {
  return {
    pilots: [createPilot(0), createPilot(1)], time: 0, finished: false,
    projectiles: [], effects: [], serial: 1
  };
}

function movePilot(pilot, input, dt) {
  const { state } = pilot;
  const { x, distance, heading, travelled } = state;
  stepFlight(state, {
    active: true, angle: input.angle ?? 90, leftAngle: input.leftAngle,
    rightAngle: input.rightAngle, closed: input.closed,
    bank: input.bank, bodyThrottle: input.bodyThrottle
  }, dt);

  // Shorter turn radius than the solo course. Near the perimeter, finish a
  // smooth turn towards the centre so the two pilots stay within laser range.
  if (Math.hypot(x, distance) >= TURN_BACK_AT &&
      x * Math.sin(heading * RAD) + distance * Math.cos(heading * RAD) > 0) {
    state.returning = true;
  }
  if (state.returning) {
    const inward = Math.atan2(-x, -distance) / RAD;
    const delta = (inward - heading + 540) % 360 - 180;
    // Both pilots choose the same turn for an exactly head-on approach,
    // even when the computed bearing differs by a rounding error.
    const turn = Math.abs(delta) > 179.999 ? -180 : delta;
    const limit = 140 * dt;
    state.heading = (heading + clamp(turn, -limit, limit) + 360) % 360;
    state.returning = Math.abs(turn) > limit;
  } else {
    state.heading = (heading + state.bank * 1.8 * dt + 360) % 360;
  }
  const moved = state.travelled - travelled;
  state.x = x + Math.sin(state.heading * RAD) * moved;
  state.distance = distance + Math.cos(state.heading * RAD) * moved;
  state.altitude = clamp(state.altitude, 90, 150);
  if ((state.altitude === 90 && state.verticalSpeed < 0) ||
      (state.altitude === 150 && state.verticalSpeed > 0)) {
    state.verticalSpeed = state.pitch = 0;
  }
  pilot.previous = pilot.position;
  pilot.position = flightFrame(state).position;
  pilot.velocity = mul(sub(pilot.position, pilot.previous), 1 / dt);
  pilot.flash = Math.max(0, pilot.flash - dt);
}

function opponent(pilot) {
  return {
    id: 1, type: 'interceptor', name: 'RAKİP', radius: HULL_RADIUS,
    hp: pilot.hp, dead: pilot.hp === 0, flash: pilot.flash,
    position: pilot.position, previous: pilot.previous, velocity: pilot.velocity,
    heading: pilot.state.heading, pitch: pilot.state.pitch, bank: pilot.state.bank
  };
}

function shoot(duel, slot) {
  const pilot = duel.pilots[slot], rival = duel.pilots[1 - slot];
  // Reuse the campaign's lead calculation, muzzle offsets and fire rate.
  const gun = {
    time: duel.time, nextShot: pilot.nextShot, volleys: pilot.volleys,
    serial: duel.serial, events: pilot.events, enemies: [opponent(rival)], projectiles: []
  };
  if (!firePlayer(gun, pilot.state)) return;
  duel.serial = gun.serial;
  pilot.nextShot = gun.nextShot;
  pilot.volleys = gun.volleys;
  for (const shot of gun.projectiles) duel.projectiles.push({ ...shot, owner: slot });
  rival.events.push({ type: 'fire', owner: 'enemy', enemyId: 1 });
}

function advanceShots(duel, dt) {
  duel.projectiles = duel.projectiles.filter(shot => {
    const shooter = duel.pilots[shot.owner], target = duel.pilots[1 - shot.owner];
    shot.previous = shot.position;
    shot.position = add(shot.position, mul(shot.velocity, dt));
    shot.life -= dt;
    const t = segmentSphere(
      sub(shot.previous, target.previous), sub(shot.position, target.position),
      vec(), HULL_RADIUS
    );
    if (t === null) return shot.life > 0;
    if (target.hp === 0) return false;
    target.hp = Math.max(0, target.hp - HIT_DAMAGE);
    target.flash = .18;
    shooter.hits++;
    shooter.events.push({ type: 'hit', enemyId: 1, hp: target.hp });
    target.events.push({ type: 'damage', hp: target.hp });
    const position = add(shot.previous, mul(shot.velocity, dt * t));
    duel.effects.push({ id: duel.serial++, type: 'hit', position, age: 0, size: 2 });
    return false;
  });
}

// Resolve both volleys before declaring a winner. Two lethal hits in one
// tick destroy both ships, independent of the order the players joined.
function finish(duel) {
  duel.finished = true;
  duel.projectiles = [];
  duel.pilots.forEach((pilot, slot) => {
    if (pilot.hp > 0) return;
    Object.assign(pilot.state, { crashed: true, crashTime: duel.time, speed: 0, verticalSpeed: 0 });
    pilot.events.push({ type: 'destroyed', owner: 'player' });
    duel.pilots[1 - slot].events.push({ type: 'destroyed', owner: 'enemy', enemyId: 1, name: 'RAKİP' });
    duel.effects.push({ id: duel.serial++, type: 'explosion', position: pilot.position, age: 0, size: 12 });
  });
  const winner = duel.pilots.find(pilot => pilot.hp > 0);
  winner?.events.push({ type: 'victory' });
}

export function stepDuel(duel, inputs, dt) {
  if (duel.finished || !(dt > 0)) return;
  dt = Math.min(dt, .1);
  duel.pilots.forEach(({ state }, slot) => {
    const input = inputs[slot];
    state.camera = input.camera === 'cockpit' ? 'cockpit' : 'chase';
    state.viewAspect = clamp(input.viewAspect || 1.78, .3, 5);
    if (input.fire) shoot(duel, slot);
  });
  duel.time += dt;
  for (const effect of duel.effects) effect.age += dt;
  duel.effects = duel.effects.filter(effect => effect.age < .35);
  duel.pilots.forEach((pilot, slot) => movePilot(pilot, inputs[slot], dt));
  advanceShots(duel, dt);
  if (duel.pilots.some(pilot => pilot.hp === 0)) finish(duel);
}

// Each recipient sees its own lasers as friendly. Only that recipient's
// event queue is drained, even if the other connection is backpressured.
export function duelView(duel, slot) {
  const pilot = duel.pilots[slot], rival = duel.pilots[1 - slot];
  const lost = pilot.hp === 0, killed = rival.hp === 0;
  const combat = {
    time: duel.time, hp: pilot.hp, hits: pilot.hits, kills: Number(killed),
    nextShot: pilot.nextShot, volleys: pilot.volleys, lockId: null,
    lost, won: killed && !lost, draw: killed && lost, enemies: [opponent(rival)],
    events: pilot.events.splice(0),
    effects: duel.effects.map(effect => ({ ...effect })),
    projectiles: duel.projectiles.map(shot => ({
      ...shot, owner: shot.owner === slot ? 'player' : 'enemy'
    }))
  };
  if (!duel.finished) combat.lockId = acquireTarget(combat, pilot.state)?.id ?? null;
  return { state: { ...pilot.state }, combat };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuel, stepDuel, duelView } from '../public/oyunlar/duckrooms/online-sim.js';
import { ROOMS, clearSight } from '../public/oyunlar/duckrooms/rooms.js?v=duck-online-v1';
import { cellAt, cellCenter } from '../public/oyunlar/duckrooms/maze.js?v=duck-waves-v1';

const tick = (d, duck = {}, monster = {}) => stepDuel(d, [duck, monster], 1 / 60);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7);

test('two open doors separate the grounded duck and permanent human monster', () => {
  const d = createDuel(), a = duelView(d, 0), b = duelView(d, 1);
  assert.equal(a.role, 'duck');
  assert.equal(b.role, 'monster');
  assert.equal(a.state.flight.flying, false);
  assert.equal(a.state.flight.heading, 90);
  assert.equal(b.monster.heading, 270);
  assert.equal(a.range, 36);
  assert.equal(d.run.maze.path(cellAt(a.state.player), cellAt(b.monster)).length, 3);
  assert.ok(clearSight(a.state.player, b.monster, d.run.maze.layout.walls));
  assert.equal(a.state.monsters.length, 0);
  assert.deepEqual(a.state.boxes, b.state.boxes);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
  for (const key of ['maze', 'monster', 'random', 'collectedBoxes']) assert.ok(!(key in a.state));
  tick(d, { forward: 1, bank: 1, winner: 'duck' }, { flap: true, x: 0 });
  assert.deepEqual(d.run.player, a.state.player);
  assert.equal(d.monster.x, 36);
  assert.equal(d.finished, false);
});

test('both natural approaches pick up one freeze each; consumed boxes vanish on both screens', () => {
  const d = createDuel();
  for (let i = 0; i < 90; i++) tick(d, { flap: i === 0 }, { forward: 1 });
  for (const slot of [0, 1]) {
    const v = duelView(d, slot);
    assert.deepEqual(v.charges, { duck: 1, monster: 1 });
    assert.equal(v.canCast, true);
    assert.equal(v.state.boxesCollected, 1);
    assert.equal(v.state.power, null);
    assert.deepEqual(v.events, ['pickup']);
    assert.deepEqual(duelView(d, slot).events, []);
    assert.ok(!v.state.boxes.some(box => box.id.startsWith('start-')));
    assert.ok(v.state.boxes.some(box => box.id === '1,0'));
  }
  // The duck crosses the next box already carrying one charge.
  for (let i = 0; i < 210; i++) tick(d);
  assert.ok(duelView(d, 0).state.boxes.some(box => box.id === '1,0'));
  assert.equal(d.run.boxesCollected, 1);
});

test('a frozen monster cannot move, turn, cast or catch even while overlapping for all five seconds', () => {
  const d = createDuel();
  d.monster.x = .5;
  d.charges.duck = d.charges.monster = 1;
  for (let i = 0; i < 300; i++) {
    tick(d, { cast: i === 0 }, { forward: 1, strafe: 1, turn: 1, cast: i === 1 });
    assert.equal(d.finished, false);
    assert.equal(d.monster.x, .5);
    assert.equal(d.monster.heading, 270);
    close(d.frozen.monster, 5 - (i + 1) / 60);
  }
  assert.equal(d.charges.monster, 1);
  assert.equal(d.charges.duck, 0);
  assert.ok(duelView(d, 1).events.includes('frozen'));
  tick(d);
  assert.equal(d.winner, 'monster');
  assert.equal(d.reason, 'caught');
});

test('freezing the duck suppresses flaps, movement and casts without buffering actions', () => {
  const d = createDuel();
  d.monster.x = 15;
  d.charges.duck = d.charges.monster = 1;
  const spawn = { ...d.run.player };
  for (let i = 0; i < 300; i++) {
    tick(d, { flap: true, bank: 1, cast: i === 10 }, { cast: i === 0 });
    assert.deepEqual(d.run.player, spawn);
    close(d.frozen.duck, 5 - (i + 1) / 60);
  }
  close(d.run.elapsed, 5);
  tick(d);
  assert.equal(d.run.flight.flapCount, 0);
  assert.equal(d.charges.duck, 1);
  assert.equal(d.frozen.monster, 0);
  tick(d, { flap: true });
  assert.ok(d.run.player.x > spawn.x);
  assert.equal(d.run.flight.flapCount, 1);
});

test('range, facing and a solid wall block casts without spending a charge; catches need clear sight', () => {
  const d = createDuel();
  d.charges.duck = d.charges.monster = 1;
  tick(d, { cast: true }, { cast: true });
  assert.deepEqual(d.charges, { duck: 1, monster: 1 });
  d.monster.x = 15;
  d.monster.heading = 90;
  tick(d, {}, { cast: true });
  assert.equal(d.charges.monster, 1);
  assert.equal(duelView(d, 0).canCast, true);
  Object.assign(d.run.player, { x: 8.7, z: 6 });
  Object.assign(d.monster, { x: 9.6, z: 6, heading: 270 });
  assert.equal(clearSight(d.monster, d.run.player, d.run.maze.layout.walls), false);
  tick(d, { cast: true }, { cast: true });
  assert.ok(duelView(d, 0).range < ROOMS.dangerRadius);
  assert.deepEqual(d.charges, { duck: 1, monster: 1 });
  assert.equal(d.winner, null);
  d.run.player.z = d.monster.z = 0;
  tick(d, { cast: true }, { cast: true });
  assert.ok(d.frozen.duck > 0 && d.frozen.monster > 0);
  assert.deepEqual(d.charges, { duck: 0, monster: 0 });
});

test('monster moves in its own frame, slides along walls and cannot cross solid partitions', () => {
  const d = createDuel();
  for (let i = 0; i < 200; i++) tick(d, {}, { forward: -1 });
  assert.ok(d.monster.x > 44 && d.monster.x < 45 - ROOMS.wallThickness / 2);
  const stopped = d.monster.x;
  for (let i = 0; i < 30; i++) tick(d, {}, { forward: -1, strafe: 1 });
  assert.ok(d.monster.z < -1);
  assert.ok(d.monster.x < stopped + .08);
  assert.equal(duelView(d, 0).state.wallHits, 0);
  assert.ok(duelView(d, 1).state.wallHits >= 1);
  for (let i = 0; i < 60; i++) tick(d, {}, { turn: 1 });
  close(d.monster.heading, 50);
});

test('the human monster can walk through both doors and win, with a clean replay', () => {
  const d = createDuel();
  for (let i = 0; i < 640 && !d.finished; i++) tick(d, {}, { forward: 1 });
  assert.equal(d.winner, 'monster');
  assert.equal(d.reason, 'caught');
  assert.equal(d.run.mode, 'lost');
  assert.equal(d.monster.wallHits, 0);
  const elapsed = d.run.elapsed;
  tick(d, { flap: true }, { forward: -1 });
  assert.equal(d.run.elapsed, elapsed);
  for (const slot of [0, 1]) assert.ok(duelView(d, slot).events.includes('caught'));
  const replay = duelView(createDuel(), 1);
  assert.equal(replay.winner, null);
  assert.equal(replay.state.elapsed, 0);
  assert.equal(replay.monster.x, 36);
  assert.deepEqual(replay.charges, { duck: 0, monster: 0 });
});

test('a helper only stuns for two seconds, retreats and cannot chain with another helper', () => {
  const d = createDuel();
  tick(d, { flap: true });
  const helper = x => ({
    x, z: 0, id: String(x), stage: 'chasing', path: [], repath: 0,
    spawnCell: { x: 2, z: 0 }, age: 0, seen: true, speedMultiplier: 1
  });
  d.run.monsters = [helper(.5), helper(2), helper(14)];
  d.run.chaseRemaining = 15;
  tick(d);
  assert.equal(d.stun, 2);
  assert.equal(d.run.monsters[0].stage, 'retreating');
  const stop = { ...d.run.player }, chase = d.run.chaseRemaining;
  for (let i = 0; i < 120; i++) {
    tick(d, { flap: true, bank: 1 });
    assert.deepEqual(d.run.player, stop);
  }
  assert.equal(d.stun, 0);
  close(d.run.chaseRemaining, chase - 2);
  assert.equal(d.run.monsters[1].stage, 'retreating');
  assert.equal(duelView(d, 0).events.filter(e => e === 'stun').length, 1);
  assert.equal(d.winner, null);
  tick(d);
  assert.ok(d.run.player.x > stop.x);
  assert.equal(d.run.flight.flapCount, 1);
});

test('the duck can fly the full maze, survive growing waves and win through the real exit', () => {
  const d = createDuel();
  d.run.random = () => .25;
  const path = d.run.maze.layout.pathToExit.map(cellCenter);
  let index = 1, largestWave = 0;
  const turnPerTick = 38 * .42 * ROOMS.turnGain / 60;
  for (let i = 0; i < 12000 && !d.finished; i++) {
    const p = d.run.player;
    if (index < path.length - 1 && Math.hypot(path[index].x - p.x, path[index].z - p.z) < 2.35) index++;
    const desired = Math.atan2(path[index].x - p.x, p.z - path[index].z) * 180 / Math.PI;
    const delta = (desired - d.run.flight.heading + 540) % 360 - 180;
    const bank = Math.max(-1, Math.min(1, delta / turnPerTick));
    tick(d, { bank, flap: i % 70 === 0 }, { forward: i < 120 ? -1 : 0 });
    largestWave = Math.max(largestWave, d.run.monsters.length);
  }
  assert.ok(largestWave >= 2);
  assert.equal(d.winner, 'duck');
  assert.equal(d.reason, 'exit');
  assert.equal(d.run.remainingDistance, 0);
  assert.equal(d.run.wallHits, 0);
  assert.equal(duelView(d, 1).events.at(-1), 'won');
});

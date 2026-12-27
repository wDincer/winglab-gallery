import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightState } from '../public/oyunlar/gokbey-teknofest/flight.js';
import { COURSE, getCourseGates } from '../public/oyunlar/gokbey-teknofest/course.js';
import {
  BRIDGES, BIRD_COUNT, COINS, EFFECTS, birdAt, createRun, detectFestivalCollision,
  powerAt, stepFestival, updateRun
} from '../public/oyunlar/gokbey-teknofest/festival.js?v=gokbey15';
import { createDuel, stepDuel, duelView } from '../public/oyunlar/gokbey-teknofest/online-sim.js';

const tick = (duel, pilot = {}, hunter = {}) => stepDuel(duel, [pilot, hunter], 1 / 60);

test('the entire 5340 m route has two usable tiers and three coins per bridge', () => {
  assert.equal(COURSE.length, 5340);
  assert.equal(BRIDGES.length, 15);
  assert.equal(COINS.length, 45);
  assert.deepEqual(getCourseGates().map(g => g.distance), BRIDGES.map(b => b.distance));
  assert.deepEqual(BRIDGES.map(b => b.distance), [320, ...Array.from({ length: 14 }, (_, i) => 660 + i * 360)]);
  for (const side of [0, 1]) {
    const run = createRun();
    for (const bridge of BRIDGES) {
      const tier = bridge.tiers[side];
      assert.ok(EFFECTS[tier.effect]);
      const state = {
        ...createFlightState(), altitude: tier.y - 2.15, flying: true,
        distance: bridge.distance + 2, time: bridge.id * 10
      };
      const before = { ...state, distance: bridge.distance - 28 };
      assert.equal(detectFestivalCollision(before, state, { birds: false }), null);
      assert.equal(updateRun(run, before, state).picked, 1);
      assert.equal(updateRun(run, before, state).picked, 0);
      assert.deepEqual(run.passed.at(-1), { id: bridge.id, tier: tier.id });
      if (tier.effect !== 'coin') {
        assert.ok(powerAt(run, state.time)[tier.effect] > (tier.effect === 'boost' ? 1 : 0));
      }
      assert.equal(run.complete, bridge.id === 15);
    }
    assert.equal(run.used.size, 15);
    assert.equal(run.coins, 15);
    assert.equal(run.red, true);
  }
});

test('solo eagle collisions extend through the new section and are disabled online', () => {
  assert.equal(BIRD_COUNT, 17);
  const bird = birdAt(BIRD_COUNT - 1, 0);
  const s = { ...createFlightState(), flying: true, x: bird.x, altitude: bird.y - 2.15, distance: -bird.z };
  assert.ok(s.distance > 5000);
  assert.equal(detectFestivalCollision(s, s).type, 'eagle');
  assert.equal(detectFestivalCollision(s, s, { birds: false }), null);
});

test('a continuous solo flight can finish the extended course with all bird collisions enabled', () => {
  const run = createRun(), flight = { ...createFlightState(), altitude: 52 };
  const controls = { angle: 90, active: true, bodyThrottle: .5 };
  for (let i = 0; i < 4800 && !run.complete; i++) {
    const before = { ...flight };
    stepFestival(flight, controls, run, 1 / 60);
    assert.equal(detectFestivalCollision(before, flight), null);
    updateRun(run, before, flight);
  }
  assert.ok(run.complete);
  assert.equal(run.passed.length, 15);
  assert.equal(run.coins, 30);
});

test('level pilot passes 15 gates while hunter turns into pursuit, no automated attacks', () => {
  const duel = createDuel();
  const first = duelView(duel, 0), second = duelView(duel, 1);
  assert.equal(first.role, 'pilot');
  assert.equal(first.state.altitude, 52);
  assert.equal(first.state.distance, 0);
  assert.equal(second.role, 'hunter');
  assert.equal(second.state.heading, 180);
  assert.equal(second.state.distance, 5520);
  assert.deepEqual(first.state, second.rival);
  assert.deepEqual(first.rival, second.state);
  let turning = false, pursuing = false;
  for (let i = 0; !duel.finished && i < 8400; i++) {
    tick(duel, { fire: true, firing: true, hits: 5, winner: 'hunter' });
    turning ||= duel.hunter.turning;
    pursuing ||= turning && !duel.hunter.turning && duel.hunter.pursuit;
  }
  const a = duelView(duel, 0), b = duelView(duel, 1);
  assert.ok(turning && pursuing);
  assert.equal(a.winner, 'pilot');
  assert.equal(a.reason, 'finish');
  assert.equal(a.shots, 0);
  assert.equal(a.hits, 0);
  assert.equal(a.events.filter(e => e.type === 'respawn').length, 0);
  assert.equal(a.events.filter(e => e.type === 'gate').length, 15);
  assert.equal(a.run.passed.length, 15);
  assert.equal(a.run.collected.length, 30);
  assert.equal(a.run.used.length, 15);
  assert.deepEqual(a.run, b.run);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(JSON.parse(JSON.stringify(a.run)), a.run);
  assert.deepEqual(duelView(duel, 0).events, []);
  tick(duel, {}, { fire: true });
  assert.equal(duel.time, a.state.time);
});

test('the hunter needs five individual impacts and can win before passing the pilot', () => {
  const duel = createDuel();
  const gas = { bodyThrottle: 1 };
  let locked = false;
  for (let i = 0; !duel.finished && i < 2000; i++) {
    const view = duelView(duel, 1);
    locked ||= view.locked;
    if (view.hits < 5) assert.equal(view.winner, null);
    tick(duel, gas, { ...gas, firing: locked && view.shots < 5 });
  }
  const pilot = duelView(duel, 0), hunter = duelView(duel, 1);
  assert.ok(locked && hunter.state.distance > pilot.state.distance);
  assert.equal(pilot.winner, 'hunter');
  assert.equal(pilot.reason, 'hits');
  assert.equal(pilot.shots, 5);
  assert.equal(pilot.hits, 5);
  assert.deepEqual(pilot.events.filter(e => e.type === 'hit').map(e => e.hits), [1, 2, 3, 4, 5]);
  assert.equal(pilot.events.filter(e => e.type === 'result').length, 1);
  assert.equal(pilot.projectiles.length, 0);
  assert.equal(hunter.winner, pilot.winner);
  const replay = duelView(createDuel(), 0);
  assert.equal(replay.winner, null);
  assert.equal(replay.shots + replay.hits + replay.run.passed.length + replay.run.coins, 0);
});

test('shots share one trajectory, respect cooldown, and miss a banking pilot after lock', () => {
  const duel = createDuel();
  for (let i = 0; i < 3200 && !duelView(duel, 1).locked; i++) tick(duel);
  assert.ok(duelView(duel, 1).locked);
  tick(duel, {}, { fire: true });
  const a = duelView(duel, 0), b = duelView(duel, 1);
  assert.deepEqual(a.projectiles, b.projectiles);
  assert.equal(a.projectiles.length, 1);
  assert.equal(a.cooldown, b.cooldown);
  assert.equal(a.hits, 0);
  assert.equal(a.events.at(-1).type, 'fire');
  for (let i = 0; i < 190; i++) {
    tick(duel, { bank: i < 90 ? 1 : 0 }, { firing: i < 25 });
    assert.ok(duel.pilot.heading <= 22);
  }
  assert.equal(duel.shots, 1);
  assert.equal(duel.hits, 0);
  assert.equal(duel.projectiles.length, 0);
  assert.ok(duel.pilot.x > 10 && duel.pilot.heading < 1);
});

test('a hunter steering onto the pilot heading can win by physical contact without shots', () => {
  const duel = createDuel();
  for (let i = 0; i < 3900 && !duel.finished; i++) tick(duel, {}, { bank: i < 90 ? 1 : 0 });
  assert.equal(duel.winner, 'hunter');
  assert.equal(duel.reason, 'collision');
  assert.equal(duel.hits + duel.shots, 0);
  assert.ok(Math.abs(duel.pilot.distance - duel.hunter.distance) < 20);
});

test('level rotors can overlap between blade samples, but vertically separated craft pass safely', () => {
  for (const delta of [0, 15]) {
    const duel = createDuel();
    duel.pilot.distance = 170;
    Object.assign(duel.hunter, { x: 7, distance: 180, altitude: 52 + delta });
    tick(duel);
    assert.equal(duel.reason, delta ? null : 'collision');
  }
});

test('missing a gate restores the last checkpoint without losing hits, coins, or the ability to retry', () => {
  const duel = createDuel();
  duel.hits = 2;
  for (let i = 0; i < 1050; i++) {
    tick(duel, { bank: duel.time > 8 && duel.time < 12 ? 1 : 0 });
    if (duel.pilot.distance === BRIDGES[0].distance + 24) break;
  }
  const view = duelView(duel, 0);
  assert.ok(view.events.some(e => e.type === 'respawn' && e.reason === 'missed'));
  assert.equal(view.state.crashed, false);
  assert.deepEqual(view.run.used, [1]);
  assert.equal(view.hits, 2);
  assert.equal(view.run.coins, view.run.collected.length);
  for (let i = 0; i < 600; i++) tick(duel);
  assert.deepEqual([...duel.run.used], [1, 2]);
  assert.equal(duel.run.passed.length, 2);
  for (const id of view.run.collected) assert.ok(duel.run.collected.has(id));
  assert.equal(duel.run.coins, 4);
  assert.equal(duel.finished, false);
});

test('ground and bridge impacts reset flight without awarding the hunter the match', () => {
  for (const reason of ['ground', 'bridge']) {
    const duel = createDuel();
    const controls = reason === 'ground' ? { angle: 0, closed: true } : { angle: 135 };
    for (let i = 0; i < 1000; i++) {
      tick(duel, i > 500 ? controls : {});
      if (duel.pilot.distance === BRIDGES[0].distance + 24) break;
    }
    const a = duelView(duel, 0);
    assert.ok(a.events.some(e => e.type === 'respawn' && e.role === 'pilot' && e.reason === reason));
    assert.equal(a.winner, null);
    assert.equal(a.hits, 0);
    assert.equal(a.run.passed.length, 1);
    assert.equal(a.state.distance, BRIDGES[0].distance + 24);
    assert.equal(a.state.crashed, false);
  }
  const duel = createDuel();
  for (let i = 0; i < 300; i++) tick(duel, {}, i < 150 ? { angle: 180 } : {});
  const hunter = duelView(duel, 1);
  assert.ok(hunter.events.some(e => e.type === 'respawn' && e.role === 'hunter' && e.reason === 'bridge'));
  assert.equal(hunter.winner, null);
  assert.ok(hunter.state.distance < BRIDGES.at(-1).distance);
});

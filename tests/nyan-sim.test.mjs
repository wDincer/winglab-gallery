import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuel, stepDuel, duelView } from '../public/oyunlar/nyan-duello/online-sim.js';

const tick = (duel, a = {}, b = {}) => stepDuel(duel, [a, b], 1 / 60);
const view = (duel, slot) => duelView(duel, slot).state;

test('either first choice pairs with the other cat, already in level flight and locked', () => {
  for (const first of ['shadow', 'nyan']) {
    const duel = createDuel(first);
    const a = duelView(duel, 0), b = duelView(duel, 1);
    assert.equal(a.cat, first);
    assert.equal(b.cat, first === 'nyan' ? 'shadow' : 'nyan');
    for (const [self, other] of [[a, b], [b, a]]) {
      const { state } = self;
      assert.equal(state.cat, self.cat);
      assert.equal(state.status, 'playing');
      assert.equal(state.health, 10);
      assert.equal(state.enemy.health, 10);
      assert.equal(state.enemy.cat, other.cat);
      assert.equal(state.flight.flying, true);
      assert.equal(state.flight.altitude, state.enemy.altitude);
      assert.equal(state.flight.speed, state.enemy.speed);
      assert.equal(state.locked, true);
      assert.equal(state.aim.depth, 404);
    }
    for (let i = 0; i < 420; i++) tick(duel);
    assert.ok(view(duel, 0).locked && view(duel, 1).locked);
  }
});

test('neutral pilots pass, turn back and reacquire without automated attacks', () => {
  const duel = createDuel();
  let passed = false, turned = false, reacquired = false;
  for (let i = 0; i < 1080; i++) {
    tick(duel);
    const a = view(duel, 0), b = view(duel, 1);
    passed ||= a.aim.depth < 0;
    turned ||= passed && a.flight.returning;
    reacquired ||= turned && a.locked && b.locked;
    assert.equal(a.shots + b.shots, 0);
    assert.equal(a.health + b.health, 20);
    assert.equal(a.events.length + b.events.length, 0);
  }
  assert.ok(passed && turned && reacquired);
});

test('each projectile keeps its cat, velocity and ID across both clients; the server limits fire rate', () => {
  const duel = createDuel('shadow');
  tick(duel, { fire: true }, { fire: true });
  const a = view(duel, 0);
  assert.deepEqual(view(duel, 0).events, []);
  const b = view(duel, 1);
  assert.deepEqual(a.events.map(e => e.type).sort(), ['enemy-fire', 'fire']);
  assert.deepEqual(b.events.map(e => e.type).sort(), ['enemy-fire', 'fire']);
  assert.equal(a.warning, 1);
  assert.equal(b.warning, 1);
  assert.equal(new Set(a.projectiles.map(s => s.id)).size, 2);
  for (const shot of a.projectiles) {
    const other = b.projectiles.find(s => s.id === shot.id);
    assert.notEqual(shot.owner, other.owner);
    assert.equal(shot.kind, shot.owner === 'player' ? 'choco' : 'jam');
    assert.deepEqual({ ...shot, owner: other.owner }, other);
  }
  for (let i = 1; i < 45; i++) tick(duel, { fire: true });
  assert.equal(view(duel, 0).shots, 1);
  tick(duel, { fire: true });
  assert.equal(view(duel, 0).shots, 2);
  assert.equal(view(duel, 1).shots, 1);
});

test('mirrored banks and flaps evade a real shot; invented hits and health are ignored', () => {
  for (const move of ['bank', 'flap']) {
    const duel = createDuel();
    tick(duel, { fire: true, hits: 10, status: 'won' }, { health: 0 });
    for (let frame = 0; frame < 320; frame++) {
      const bank = move === 'bank' && frame < 45;
      tick(duel, {}, {
        bank: bank ? 1 : 0, leftAngle: bank ? 115 : 90, rightAngle: bank ? 65 : 90,
        flap: move === 'flap' && frame === 0
      });
      if (frame === 10) {
        const a = view(duel, 0), b = view(duel, 1);
        for (const field of ['x', 'distance', 'heading', 'pitch', 'bank', 'leftWingAngle', 'rightWingAngle']) {
          assert.equal(a.enemy[field], b.flight[field]);
        }
        if (move === 'bank') {
          assert.ok(b.flight.bank > 0);
          assert.equal(a.enemy.rightWingAngle, 65);
        } else {
          assert.ok(b.flight.altitude > a.flight.altitude);
          assert.equal(b.events.filter(e => e.type === 'flap').length, 1);
        }
      }
    }
    const a = view(duel, 0), b = view(duel, 1);
    assert.equal(a.hits, 0);
    assert.equal(a.status, 'playing');
    assert.equal(a.projectiles.length, 0);
    assert.equal(b.health, 10);
    assert.equal(duel.finished, false);
  }
});

test('a clap fires while holding level flight instead of diving', () => {
  const duel = createDuel();
  for (let frame = 0; frame < 60; frame++) {
    tick(duel, { angle: 0, leftAngle: 0, rightAngle: 0, bank: 1, handsTogether: true, fire: frame === 0 });
  }
  const a = view(duel, 0);
  assert.equal(a.flight.altitude, 28);
  assert.equal(a.flight.bank, 0);
  assert.equal(a.shots, 1);
  assert.equal(a.hits, 0);
});

test('W/S allow both pilots to rise, descend and hold altitude independently', () => {
  const duel = createDuel();
  for (let i = 0; i < 30; i++) tick(duel, { vertical: 1 }, { vertical: -1 });
  const high = view(duel, 0), low = view(duel, 1);
  assert.ok(high.flight.altitude > 28 && low.flight.altitude < 28);
  assert.equal(high.enemy.altitude, low.flight.altitude);
  assert.equal(low.enemy.altitude, high.flight.altitude);
  for (let i = 0; i < 60; i++) tick(duel, { vertical: 0 }, {});
  assert.equal(view(duel, 0).flight.altitude, high.flight.altitude);
  assert.equal(view(duel, 1).flight.altitude, low.flight.altitude);
  for (let i = 0; i < 180; i++) tick(duel, { vertical: -1 }, { vertical: 1 });
  assert.equal(view(duel, 0).flight.altitude, 10);
  assert.equal(view(duel, 1).flight.altitude, 50);
  assert.equal(view(duel, 0).flight.verticalSpeed, 0);
  assert.equal(view(duel, 1).flight.verticalSpeed, 0);
});

test('ten impacts are necessary and sufficient from either slot, with no double counting or resets', () => {
  for (const winner of [0, 1]) {
    const duel = createDuel();
    for (let i = 0; i < 460; i++) {
      const fire = i % 51 === 0;
      tick(duel, { fire: fire && winner === 0 }, { fire: fire && winner === 1 });
    }
    const a = view(duel, winner), b = view(duel, 1 - winner);
    assert.equal(a.shots, 10);
    assert.equal(a.hits, 9);
    assert.equal(a.enemy.health, 1);
    assert.equal(b.health, 1);
    const hp = [9, 8, 7, 6, 5, 4, 3, 2, 1];
    assert.deepEqual(a.events.filter(e => e.type === 'enemy-hit').map(e => e.hp), hp);
    assert.deepEqual(b.events.filter(e => e.type === 'player-hit').map(e => e.hp), hp);
    assert.equal(a.status, 'playing');
    assert.equal(b.status, 'playing');
    for (let i = 0; i < 60; i++) tick(duel);
    const won = view(duel, winner), lost = view(duel, 1 - winner);
    assert.ok(duel.finished);
    assert.equal(won.status, 'won');
    assert.equal(won.health, 10);
    assert.equal(won.hits, 10);
    assert.equal(won.enemy.health, 0);
    assert.equal(lost.status, 'lost');
    assert.equal(lost.health, 0);
    assert.equal(lost.enemy.health, 10);
    assert.equal(won.events[0].hp, 0);
    assert.equal(lost.events[0].hp, 0);
    assert.deepEqual(won.events.map(e => e.type), ['enemy-hit', 'explosion', 'won']);
    assert.deepEqual(lost.events.map(e => e.type), ['player-hit', 'explosion', 'lost']);
    tick(duel, { fire: true }, { fire: true });
    assert.equal(view(duel, winner).time, won.time);
    assert.deepEqual(view(duel, 1 - winner).events, []);
  }
});

test('five hits on each of two successive passes win without restoring any hearts', () => {
  const duel = createDuel('shadow');
  for (let i = 0; i < 1050; i++) tick(duel, { fire: i < 255 && i % 51 === 0 });
  const half = view(duel, 0);
  assert.equal(half.status, 'playing');
  assert.equal(half.hits, 5);
  assert.equal(half.enemy.health, 5);
  assert.ok(half.locked);
  for (let i = 0; i < 300; i++) tick(duel, { fire: i < 255 && i % 51 === 0 });
  assert.equal(view(duel, 0).status, 'won');
  assert.equal(view(duel, 1).status, 'lost');
  assert.equal(view(duel, 1).health, 0);
});

test('both lethal impacts during a single server tick are a draw', () => {
  const duel = createDuel();
  for (let i = 0; i < 500; i++) {
    const fire = i % 51 === 0;
    tick(duel, { fire }, { fire });
  }
  assert.equal(duel.finished, true);
  for (const slot of [0, 1]) {
    const result = view(duel, slot);
    assert.equal(result.status, 'draw');
    assert.equal(result.health, 0);
    assert.equal(result.enemy.health, 0);
    assert.equal(result.events.filter(e => e.type === 'explosion').length, 2);
    assert.equal(result.events.at(-1).type, 'draw');
  }
});

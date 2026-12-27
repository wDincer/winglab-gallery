import test from 'node:test';
import assert from 'node:assert/strict';
import { createDuel, stepDuel, duelView } from '../public/oyunlar/nebula-wing/duel-sim.js';
import { flightFrame } from '../public/oyunlar/nebula-wing/combat.js';

const tick = (duel, first = {}, second = {}) => stepDuel(duel, [first, second], 1 / 60);

test('Nebula Wing pairs exactly two pilots in the same world and never fires for them', () => {
  const duel = createDuel();
  for (let frame = 0; frame < 1200; frame++) {
    if (frame % 60 === 0) {
      const views = [duelView(duel, 0), duelView(duel, 1)];
      views.forEach(({ combat }, slot) => {
        assert.equal(combat.enemies.length, 1);
        assert.equal(combat.enemies[0].name, 'RAKİP');
        assert.deepEqual(combat.enemies[0].position, flightFrame(views[1 - slot].state).position);
        assert.equal(combat.hp, 100);
        assert.equal(combat.volleys, 0);
        assert.equal(combat.events.length, 0);
        if (frame === 0) assert.equal(combat.lockId, 1);
      });
    }
    tick(duel, { bank: .2 }, { angle: 120 });
  }
  const a = duelView(duel, 0), b = duelView(duel, 1);
  assert.notEqual(a.state.heading, 0);
  assert.ok(b.state.altitude > a.state.altitude);
  assert.equal(duel.finished, false);
});

test('each volley has two shared beams, with unambiguous IDs and independently drained audio', () => {
  const duel = createDuel();
  tick(duel, { fire: true }, { fire: true });
  const one = duelView(duel, 0).combat;
  assert.deepEqual(one.events.map(e => e.owner).sort(), ['enemy', 'player']);
  assert.deepEqual(duelView(duel, 0).combat.events, []);
  const two = duelView(duel, 1).combat;
  assert.deepEqual(two.events.map(e => e.owner).sort(), ['enemy', 'player']);
  assert.equal(new Set(one.projectiles.map(p => p.id)).size, 4);
  for (const shot of one.projectiles) {
    const mirror = two.projectiles.find(p => p.id === shot.id);
    assert.notEqual(shot.owner, mirror.owner);
    assert.deepEqual(shot.position, mirror.position);
  }
  for (let i = 0; i < 25; i++) tick(duel, { fire: true });
  assert.equal(duelView(duel, 0).combat.volleys, 1);
  tick(duel, { fire: true });
  assert.equal(duelView(duel, 0).combat.volleys, 2);
});

test('one aimed volley damages both perspectives consistently, but a banking target can evade it', () => {
  for (const bank of [0, 1]) {
    const duel = createDuel();
    for (let i = 0; i < 80; i++) tick(duel, { fire: i === 0 }, { bank, bodyThrottle: bank });
    const shooter = duelView(duel, 0).combat, opponent = duelView(duel, 1).combat;
    assert.equal(opponent.hp, bank === 0 ? 80 : 100);
    assert.equal(shooter.enemies[0].hp, opponent.hp);
    assert.equal(shooter.hits, bank === 0 ? 2 : 0);
    assert.equal(opponent.events.filter(e => e.type === 'damage').length, shooter.hits);
    assert.equal(shooter.hp, 100);
  }
});

test('either pilot can win, the losing ship explodes and further input cannot reset the outcome', () => {
  for (const winner of [0, 1]) {
    const duel = createDuel();
    for (let i = 0; i < 180; i++) {
      tick(duel, { fire: !winner && i % 30 === 0 }, { fire: !!winner && i % 30 === 0 });
    }
    assert.equal(duel.finished, true);
    const a = duelView(duel, winner).combat, b = duelView(duel, 1 - winner).combat;
    assert.ok(a.won && !a.lost && b.lost && !b.won);
    assert.equal(a.hits, 10);
    assert.equal(a.kills, 1);
    assert.equal(b.hp, 0);
    assert.equal(a.enemies[0].dead, true);
    assert.equal(a.lockId, null);
    assert.equal(a.projectiles.length, 0);
    assert.ok(a.events.some(e => e.type === 'victory'));
    assert.ok(b.events.some(e => e.type === 'destroyed' && e.owner === 'player'));
    assert.ok(b.effects.some(e => e.type === 'explosion'));
    tick(duel, { fire: true }, { fire: true });
    assert.equal(duelView(duel, winner).combat.time, a.time);
    assert.equal(duelView(duel, 1 - winner).combat.hp, 0);
  }
});

test('simultaneous destruction does not favor the first connection', () => {
  const duel = createDuel();
  for (let i = 0; i < 180; i++) tick(duel, { fire: i % 30 === 0 }, { fire: i % 30 === 0 });
  assert.ok(duel.finished);
  for (const slot of [0, 1]) {
    const { combat } = duelView(duel, slot);
    assert.ok(combat.draw && combat.lost && !combat.won);
    assert.equal(combat.hp, 0);
    assert.equal(combat.enemies[0].hp, 0);
    assert.equal(combat.effects.filter(e => e.type === 'explosion').length, 2);
    assert.ok(!combat.events.some(e => e.type === 'victory'));
  }
});

test('sustained full throttle automatically turns ships back into the fight', () => {
  const duel = createDuel();
  let returning = false, reacquired = false;
  for (let i = 0; i < 2400; i++) {
    tick(duel, { bodyThrottle: 1 }, { bodyThrottle: 1 });
    for (const slot of [0, 1]) {
      const { state, combat } = duelView(duel, slot);
      assert.ok(Math.hypot(state.x, state.distance) < 420);
      if (state.returning) returning = true;
      if (returning && !state.returning && combat.lockId === 1) reacquired = true;
    }
  }
  assert.ok(returning && reacquired);
});

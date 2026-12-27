import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createServer } from '../server.mjs';
import { attachNyan } from '../nyan-server.mjs';

async function arena(t, options) {
  const server = options ? http.createServer() : createServer();
  if (options) {
    const nyan = attachNyan(server, options);
    server.on('request', (req, res) => nyan(req, res, req.url));
  }
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function post(path, body) {
    const response = await fetch(origin + '/api/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000)
    });
    return response.status;
  }
  async function join(game = 'nyan') {
    const response = await fetch(origin + '/api/' + game + '/stream', {
      headers: { Origin: origin, Accept: 'text/event-stream' }, signal: AbortSignal.timeout(15000)
    });
    assert.equal(response.status, 200);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    async function next() {
      for (;;) {
        const i = buffer.indexOf('\n\n');
        if (i < 0) {
          const { value, done } = await reader.read();
          if (done) return null;
          buffer += value;
          continue;
        }
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (line.startsWith('data: ')) return JSON.parse(line.slice(6));
      }
    }
    const { type, token } = await next();
    assert.equal(type, 'joined');
    return {
      token, next, disconnect: () => reader.cancel(),
      choose: cat => post(game + '/select', { token, cat }),
      leave: () => post(game + '/leave', { token }),
      input: (seq, fire, more = {}) => post(game + '/input', {
        token, seq, fire, angle: 90, leftAngle: 90, rightAngle: 90, bank: 0,
        handsTogether: false, flap: 0, vertical: 0, ...more
      })
    };
  }
  return { join, post };
}

test('first arrival picks once, second gets the other cat, Nebula stays independent', async t => {
  const { join, post } = await arena(t);
  const a = await join();
  assert.equal((await a.next()).type, 'choose');
  const pilot = await join('nebula');
  assert.equal((await pilot.next()).type, 'waiting');
  assert.equal(await pilot.choose('nyan'), 404);
  assert.equal(await post('nyan/select', { token: pilot.token, cat: 'nyan' }), 410);
  assert.equal(await a.choose('invalid'), 400);
  assert.equal(await a.choose('shadow'), 204);
  assert.deepEqual(await a.next(), { type: 'waiting', cat: 'shadow' });
  assert.equal(await a.choose('nyan'), 409);
  const b = await join();
  assert.equal(await b.choose('shadow'), 409);
  for (const [slot, player] of [a, b].entries()) {
    const view = await player.next();
    assert.equal(view.type, 'countdown');
    assert.equal(view.seconds, 3);
    assert.equal(view.state.time, 0);
    assert.equal(view.state.flight.flying, true);
    assert.equal(view.state.health, 10);
    assert.equal(view.state.enemy.health, 10);
    assert.equal(view.slot, slot);
    assert.equal(view.cat, slot === 0 ? 'shadow' : 'nyan');
  }
  await b.disconnect();
  assert.equal((await a.next()).type, 'left');
  assert.equal(await a.choose('nyan'), 410);
  const rival = await join('nebula');
  assert.equal((await rival.next()).slot, 1);
});

test('simultaneous arrivals reserve a pair before selection and racing choices cannot overwrite it', async t => {
  const { join } = await arena(t);
  const pair = await Promise.all([join(), join()]);
  const roles = await Promise.all(pair.map(async player => (await player.next()).type));
  assert.deepEqual([...roles].sort(), ['choose', 'selecting']);
  const first = pair[roles.indexOf('choose')];
  const second = pair[roles.indexOf('selecting')];
  const other = await join();
  assert.equal((await other.next()).type, 'choose');
  const otherPeer = await join();
  assert.equal((await otherPeer.next()).type, 'selecting');
  assert.equal(await second.choose('nyan'), 409);
  const statuses = await Promise.all([first.choose('nyan'), first.choose('shadow')]);
  assert.deepEqual([...statuses].sort(), [204, 409]);
  const [a, b] = await Promise.all([first.next(), second.next()]);
  assert.equal(a.cat, statuses[0] === 204 ? 'nyan' : 'shadow');
  assert.equal(b.cat, statuses[0] === 204 ? 'shadow' : 'nyan');
  assert.equal(await other.leave(), 204);
  assert.equal((await otherPeer.next()).type, 'left');
  assert.equal(await otherPeer.next(), null);
  assert.equal(await first.input(1, 0), 204);
  const nextPair = await join();
  assert.equal((await nextPair.next()).type, 'choose');
});

test('a flap and shot survive a rapid input update and each affect the other pilot once', async t => {
  const { join } = await arena(t, { countdownMs: 0 });
  const a = await join();
  await a.next();
  await a.choose('shadow');
  await a.next();
  const b = await join();
  await b.next();
  assert.equal(await a.input(1, 1, { flap: 1 }), 204);
  assert.equal(await a.input(2, 1, { flap: 1 }), 204);
  assert.equal(await a.input(3, 1, { flap: 0 }), 400);
  let view;
  do { view = await b.next(); } while (view.state.time < .35);
  assert.equal(view.state.enemy.flapCount, 1);
  assert.equal(view.state.flight.flapCount, 0);
  assert.equal(view.state.projectiles.length, 1);
  assert.equal(view.state.projectiles[0].owner, 'enemy');
  assert.equal(view.state.projectiles[0].kind, 'choco');
});

test('the server transmits W/S altitude changes and release to the rival', async t => {
  const { join } = await arena(t, { countdownMs: 0 });
  const a = await join();
  await a.next();
  await a.choose('nyan');
  await a.next();
  const b = await join();
  const { state } = await b.next();
  assert.equal(await a.input(1, 0, { vertical: 2 }), 400);
  assert.equal(await a.input(1, 0, { vertical: 1 }), 204);
  let view;
  do { view = await b.next(); } while (view.state.enemy.altitude <= state.enemy.altitude + 1);
  assert.equal(view.state.flight.altitude, state.flight.altitude);
  assert.equal(await a.input(2, 0), 204);
  do { view = await b.next(); } while (view.state.enemy.verticalSpeed !== 0);
  const held = view.state.enemy.altitude;
  assert.equal((await b.next()).state.enemy.altitude, held);
  assert.equal(await a.input(3, 0, { vertical: -1 }), 204);
  do { view = await b.next(); } while (view.state.enemy.altitude >= held);
  assert.ok(view.state.enemy.verticalSpeed < 0);
});

test('nyan inputs use monotonically increasing action counters and a single authoritative match result', async t => {
  const { join } = await arena(t, { countdownMs: 0 });
  const a = await join();
  await a.next();
  assert.equal(await a.choose('nyan'), 204);
  await a.next();
  const b = await join();
  assert.equal((await a.next()).type, 'frame');
  assert.equal((await b.next()).cat, 'shadow');
  assert.equal(await a.input(1, 0, { handsTogether: 1 }), 400);
  assert.equal(await a.input(1, 0, { flap: -1 }), 400);
  assert.equal(await a.input(2, 1, { cat: 'shadow', health: 999 }), 204);
  assert.equal(await a.input(1, 0, { bank: 1, flap: 1 }), 204);
  assert.equal(await a.input(3, 0), 400);
  let shots = 1;
  const outgoing = [], incoming = [];
  let view;
  do {
    view = await a.next();
    assert.equal(view.cat, 'nyan');
    assert.equal(view.state.health, 10);
    assert.equal(view.state.flight.flapCount, 0);
    assert.ok(view.state.shots <= shots);
    for (const e of view.state.events) if (e.type === 'enemy-hit') outgoing.push(e.hp);
    if (shots < 10 && view.state.shots === shots && view.state.cooldown === 0) {
      shots++;
      assert.equal(await a.input(shots + 1, shots), 204);
    }
  } while (view.type === 'frame' && view.state.time < 9);
  assert.equal(view.type, 'result');
  assert.equal(view.state.status, 'won');
  assert.equal(view.state.shots, 10);
  assert.equal(view.state.hits, 10);
  assert.deepEqual(outgoing, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  let other;
  do {
    other = await b.next();
    for (const e of other.state.events) if (e.type === 'player-hit') incoming.push(e.hp);
  } while (other.type === 'frame');
  assert.equal(other.type, 'result');
  assert.equal(other.state.status, 'lost');
  assert.equal(other.state.health, 0);
  assert.deepEqual(incoming, outgoing);
  assert.equal(other.state.time, view.state.time);
  assert.equal(await a.input(100, 100), 410);
});

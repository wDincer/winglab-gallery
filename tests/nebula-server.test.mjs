import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { attachNebula } from '../nebula-server.mjs';
import { createServer } from '../server.mjs';

async function arena(t, overrides) {
  const server = overrides ? http.createServer() : createServer();
  if (overrides) {
    const nebula = attachNebula(server, overrides);
    server.on('request', (req, res) => nebula(req, res, req.url));
  }
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const request = (path, options) => fetch(origin + '/api/nebula/' + path, {
    signal: AbortSignal.timeout(12000), ...options
  });
  function post(path, data, type = 'application/json') {
    return request(path, {
      method: 'POST', headers: { 'Content-Type': type, Origin: origin },
      body: typeof data === 'string' ? data : JSON.stringify(data)
    }).then(r => r.status);
  }
  async function join() {
    const response = await request('stream', { headers: { Origin: origin, Accept: 'text/event-stream' } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/event-stream/);
    assert.equal(response.headers.get('x-accel-buffering'), 'no');
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    async function next() {
      for (;;) {
        while (!buffer.includes('\n\n')) {
          const { done, value } = await reader.read();
          if (done) return null;
          buffer += value;
        }
        const i = buffer.indexOf('\n\n');
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (line.startsWith('data: ')) return JSON.parse(line.slice(6));
      }
    }
    const { type, token } = await next();
    assert.equal(type, 'joined');
    assert.match(token, /^[\da-f-]{36}$/);
    return {
      token, next, disconnect: () => reader.cancel(),
      leave: () => post('leave', { token }, 'text/plain;charset=UTF-8'),
      input: (seq, fire, more = {}) => post('input', {
        token, seq, fire, angle: 90, leftAngle: 90, rightAngle: 90, closed: false,
        bank: 0, bodyThrottle: 0, viewAspect: 1.78, camera: 'chase', ...more
      })
    };
  }
  return { join, post, request };
}

test('gallery pairs two pilots at a time and separates rooms, cancellations and disconnects', async t => {
  const { join } = await arena(t);
  const cancelled = await join();
  assert.equal((await cancelled.next()).type, 'waiting');
  assert.equal(await cancelled.leave(), 204);
  const a = await join();
  assert.equal((await a.next()).type, 'waiting');
  const b = await join();
  assert.notEqual(a.token, b.token);
  for (const [slot, player] of [a, b].entries()) {
    const view = await player.next();
    assert.equal(view.type, 'countdown');
    assert.equal(view.slot, slot);
    assert.equal(view.seconds, 3);
    assert.equal(view.combat.time, 0);
    assert.equal(view.combat.enemies.length, 1);
    assert.equal(JSON.stringify(view).includes(a.token), false);
  }
  const c = await join();
  assert.equal((await c.next()).type, 'waiting');
  const d = await join();
  assert.equal((await c.next()).slot, 0);
  assert.equal((await d.next()).slot, 1);
  await b.disconnect();
  assert.equal((await a.next()).type, 'left');
  assert.equal(await a.input(1, 0), 410);
  assert.equal(await c.input(1, 0), 204);
  assert.equal(await d.leave(), 204);
  assert.equal((await c.next()).type, 'left');
  assert.equal(await c.next(), null);
});

test('shared match delivers opposite results, with no replay of stale inputs or held shots', async t => {
  const { join } = await arena(t, { countdownMs: 0 });
  const a = await join();
  await a.next();
  const b = await join();
  assert.equal((await a.next()).type, 'frame');
  assert.equal((await b.next()).type, 'frame');
  assert.equal(await a.input(2, 1, { hp: 500, speed: 9000 }), 204);
  assert.equal(await a.input(1, 0, { bank: 1 }), 204);
  let shots = 1;
  let view;
  do {
    view = await a.next();
    assert.equal(view.combat.hp, 100);
    assert.equal(view.combat.enemies.length, 1);
    assert.equal(view.state.bank, 0);
    assert.ok(view.combat.volleys <= shots);
    if (view.combat.time >= shots * .55 && shots < 5) {
      shots++;
      assert.equal(await a.input(shots + 1, shots), 204);
    }
  } while (view.type === 'frame' && view.combat.time < 5);
  assert.equal(view.type, 'result');
  assert.equal(view.combat.won, true);
  assert.equal(view.combat.kills, 1);
  assert.equal(view.combat.volleys, 5);
  let other;
  do { other = await b.next(); } while (other.type === 'frame');
  assert.equal(other.type, 'result');
  assert.equal(other.combat.lost, true);
  assert.equal(other.combat.hp, 0);
  assert.equal(other.combat.time, view.combat.time);
  assert.equal(await b.next(), null);
  assert.equal(await a.input(99, 9), 410);
});

test('invalid requests cannot advance a match and abandoned waiting slots expire', async t => {
  const { join, post, request } = await arena(t, { idleMs: 500 });
  assert.equal((await request('stream', { headers: { Origin: 'https://example.org' } })).status, 403);
  assert.equal((await request('input')).status, 405);
  assert.equal(await post('input', '{'), 400);
  assert.equal(await post('input', 'x'.repeat(1025)), 413);
  assert.equal(await post('input', { token: 'unknown' }), 410);
  const a = await join();
  assert.equal((await a.next()).type, 'waiting');
  assert.equal(await a.input(1, 0, { bank: 4 }), 400);
  assert.equal(await a.input(1, 0, { angle: null }), 400);
  assert.equal(await a.input(1, 0, { fire: true }), 400);
  assert.equal(await a.input(1, 0), 204);
  assert.equal((await a.next()).type, 'error');
  assert.equal(await a.next(), null);
  const b = await join();
  assert.equal((await b.next()).type, 'waiting');
});

import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createServer } from '../server.mjs';
import { attachDuck } from '../duck-server.mjs';
import { joinOnline } from '../public/oyunlar/duckrooms/online-client.js';

async function arena(t, options) {
  const server = options ? http.createServer() : createServer();
  if (options) {
    const handle = attachDuck(server, options);
    server.on('request', (req, res) => handle(req, res, req.url));
  }
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function post(route, body, mime = 'application/json') {
    const response = await fetch(origin + '/api/duck/' + route, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': mime },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000)
    });
    return response.status;
  }
  async function join(game = 'duck') {
    const response = await fetch(origin + '/api/' + game + '/stream', {
      headers: { Origin: origin, Accept: 'text/event-stream' }, signal: AbortSignal.timeout(8000)
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/event-stream/);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    async function next() {
      for (;;) {
        const end = buffer.indexOf('\n\n');
        if (end === -1) {
          const { done, value } = await reader.read();
          if (done) return null;
          buffer += value;
          continue;
        }
        const text = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (text.startsWith('data: ')) return JSON.parse(text.slice(6));
      }
    }
    const { type, token } = await next();
    assert.equal(type, 'joined');
    return {
      token, next, disconnect: () => reader.cancel(),
      leave: () => post('leave', { token }, 'text/plain;charset=UTF-8'),
      input: (seq, more = {}) => post('input', {
        token, seq, angle: 90, leftAngle: 90, rightAngle: 90, bank: 0,
        forward: 0, strafe: 0, turn: 0, flap: 0, cast: 0, ...more
      })
    };
  }
  return { join, post };
}

test('Duckrooms assigns duck then monster and isolates pairs from the other games', async t => {
  const { join, post } = await arena(t);
  const cancelled = await join();
  assert.equal((await cancelled.next()).type, 'waiting');
  assert.equal(await cancelled.leave(), 204);
  assert.equal(await cancelled.input(1), 410);
  const duck = await join();
  assert.equal((await duck.next()).type, 'waiting');
  const pilot = await join('gokbey');
  assert.equal((await pilot.next()).type, 'waiting');
  assert.equal(await post('input', { token: pilot.token }), 410);
  assert.equal(await post('select', { token: duck.token }), 404);
  const monster = await join();
  const [a, b] = await Promise.all([duck.next(), monster.next()]);
  assert.deepEqual([a.type, b.type], ['countdown', 'countdown']);
  assert.deepEqual([a.seconds, b.seconds], [3, 3]);
  assert.deepEqual([a.slot, b.slot], [0, 1]);
  assert.deepEqual([a.role, b.role], ['duck', 'monster']);
  assert.deepEqual(a.state.player, b.state.player);
  assert.deepEqual(a.monster, b.monster);
  assert.equal(JSON.stringify(a).includes(monster.token), false);
  const waiting = await join();
  assert.equal((await waiting.next()).type, 'waiting');
  await monster.disconnect();
  assert.equal((await duck.next()).type, 'left');
  assert.equal(await duck.next(), null);
  assert.equal(await waiting.input(1), 204);
  const other = await join();
  assert.equal((await other.next()).role, 'monster');
});

test('both clients see shared motion and a single flap despite duplicate and reordered input', async t => {
  const { join } = await arena(t, { countdownMs: 100 });
  const duck = await join();
  await duck.next();
  for (const invalid of [{ forward: 2 }, { strafe: -2 }, { turn: null }, { bank: '1' }, { flap: true }, { cast: -1 }]) {
    assert.equal(await duck.input(1, invalid), 400);
  }
  const monster = await join();
  const initial = await monster.next();
  assert.equal(initial.type, 'countdown');
  assert.equal((await monster.next()).type, 'frame');
  assert.equal(await monster.input(2, { forward: 1, winner: 'monster', x: 9999 }), 204);
  assert.equal(await monster.input(1, { forward: -1 }), 204);
  assert.equal(await duck.input(2, { flap: 1, cast: 1, charges: { duck: 99 } }), 204);
  assert.equal(await duck.input(3, { flap: 1, cast: 1 }), 204);
  assert.equal(await duck.input(4, { flap: 1, cast: 0 }), 400);
  for (const player of [duck, monster]) {
    let view;
    do { view = await player.next(); } while (view.type === 'countdown' || view.state.elapsed < .4);
    assert.equal(view.type, 'frame');
    assert.equal(view.state.flight.flapCount, 1);
    assert.ok(view.monster.x < initial.monster.x);
    assert.notEqual(view.charges.duck, 99);
    assert.ok(!view.winner);
  }
  assert.equal(await duck.leave(), 204);
  let terminal;
  do { terminal = await monster.next(); } while (terminal.type === 'frame');
  assert.equal(terminal.type, 'left');
  assert.equal(await monster.input(3), 410);
});

test('an inactive Duckrooms seat expires and releases its place in line', async t => {
  const { join } = await arena(t, { idleMs: 300 });
  const idle = await join();
  assert.equal((await idle.next()).type, 'waiting');
  assert.equal((await idle.next()).type, 'error');
  assert.equal(await idle.next(), null);
  assert.equal(await idle.input(1), 410);
  const next = await join();
  assert.equal((await next.next()).type, 'waiting');
});

test('client filters camera data, counts distinct presses and ignores messages after close', t => {
  const packets = [], messages = [], leaves = [];
  let stream;
  function stub(key, value) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  stub('window', new EventTarget());
  stub('navigator', { sendBeacon: (url, text) => leaves.push([url, JSON.parse(text)]) });
  stub('EventSource', class {
    constructor(url) { assert.equal(url, '/api/duck/stream'); stream = this; }
    emit(data) { this.onmessage({ data: JSON.stringify(data) }); }
    close() { this.closed = true; }
  });
  stub('fetch', async (url, options) => {
    assert.equal(url, '/api/duck/input');
    packets.push(JSON.parse(options.body));
    return { ok: true };
  });
  const client = joinOnline(message => messages.push(message));
  try {
    stream.emit({ type: 'joined', token: 'seat' });
    stream.emit({ type: 'waiting' });
    stream.emit({ type: 'countdown', seconds: 3 });
    stream.emit({ type: 'frame', role: 'duck' });
    const press = { angle: 95, bank: -1, forward: 1, strafe: -.5, turn: .3, flap: true, cast: true,
      video: 'private', landmarks: [1, 2], position: { x: 10 }, charges: 100 };
    client.input(press);
    client.input(press);
    client.input();
    client.input({ cast: true });
    assert.deepEqual(packets[1], {
      token: 'seat', seq: 2, angle: 95, leftAngle: 95, rightAngle: 95, bank: -1,
      forward: 1, strafe: -.5, turn: .3, flap: 1, cast: 1
    });
    assert.equal(packets[2].flap, 1);
    assert.equal(packets[2].cast, 2);
  } finally {
    client.close();
  }
  stream.emit({ type: 'result' });
  stream.onerror();
  assert.equal(stream.closed, true);
  assert.deepEqual(messages.map(m => m.type), ['waiting', 'countdown', 'frame']);
  assert.deepEqual(leaves, [['/api/duck/leave', { token: 'seat' }]]);
});

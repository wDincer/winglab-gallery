import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createServer } from '../server.mjs';
import { attachGokbey } from '../gokbey-server.mjs';
import { joinOnline } from '../public/oyunlar/gokbey-teknofest/online-client.js';

async function arena(t, options) {
  const server = options ? http.createServer() : createServer();
  if (options) {
    const handle = attachGokbey(server, options);
    server.on('request', (req, res) => handle(req, res, req.url));
  }
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function post(route, body, mime = 'application/json') {
    const response = await fetch(origin + '/api/gokbey/' + route, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': mime },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000)
    });
    return response.status;
  }
  async function join(game = 'gokbey') {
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
        bodyThrottle: 0, closed: false, fire: 0, firing: false, ...more
      })
    };
  }
  return { join, post };
}

test('GÖKBEY queue assigns pilot then hunter, isolated from other pairs and other games', async t => {
  const { join, post } = await arena(t);
  const cancelled = await join();
  assert.equal((await cancelled.next()).type, 'waiting');
  assert.equal(await cancelled.leave(), 204);
  assert.equal(await cancelled.input(1), 410);
  const pilot = await join();
  assert.equal((await pilot.next()).type, 'waiting');
  const nebula = await join('nebula');
  assert.equal((await nebula.next()).type, 'waiting');
  assert.equal(await post('input', { token: nebula.token }), 410);
  assert.equal(await post('select', { token: pilot.token }), 404);
  const hunter = await join();
  const [a, b] = await Promise.all([pilot.next(), hunter.next()]);
  assert.deepEqual([a.type, b.type], ['countdown', 'countdown']);
  assert.deepEqual([a.seconds, b.seconds], [3, 3]);
  assert.deepEqual([a.slot, b.slot], [0, 1]);
  assert.deepEqual([a.role, b.role], ['pilot', 'hunter']);
  assert.deepEqual(a.state, b.rival);
  assert.deepEqual(a.rival, b.state);
  assert.deepEqual(a.run, b.run);
  assert.equal(JSON.stringify(a).includes(hunter.token), false);
  const waiting = await join();
  assert.equal((await waiting.next()).type, 'waiting');
  await hunter.disconnect();
  assert.equal((await pilot.next()).type, 'left');
  assert.equal(await pilot.next(), null);
  assert.equal(await waiting.input(1), 204);
  const nextHunter = await join();
  assert.equal((await nextHunter.next()).role, 'hunter');
});

test('GÖKBEY validates controls and ignores stale and untrusted state updates', async t => {
  const { join } = await arena(t, { countdownMs: 100 });
  const pilot = await join();
  await pilot.next();
  for (const invalid of [{ bodyThrottle: 1.01 }, { closed: 0 }, { fire: true }, { firing: 1 }, { bank: 2 }]) {
    assert.equal(await pilot.input(1, invalid), 400);
  }
  const hunter = await join();
  assert.equal((await hunter.next()).type, 'countdown');
  assert.equal((await hunter.next()).type, 'frame');
  assert.equal(await hunter.input(3, { fire: 1, firing: true, hits: 999, role: 'pilot', winner: 'hunter' }), 204);
  assert.equal(await hunter.input(1, { fire: 50 }), 204);
  assert.equal(await hunter.input(4, { fire: 0 }), 400);
  assert.equal(await hunter.input(5, { fire: 1, firing: false }), 204);
  let frame;
  do { frame = await hunter.next(); } while (frame.type === 'frame' && frame.shots === 0 && frame.state.time < 2);
  assert.equal(frame.type, 'frame');
  assert.equal(frame.role, 'hunter');
  assert.equal(frame.shots, 1);
  assert.equal(frame.hits, 0);
  assert.ok(!frame.winner);
  assert.equal(await pilot.leave(), 204);
  do { frame = await hunter.next(); } while (frame.type === 'frame');
  assert.equal(frame.type, 'left');
  assert.equal(await hunter.input(6, { fire: 1 }), 410);
});

test('an inactive GÖKBEY seat expires without capturing the next pilot', async t => {
  const { join } = await arena(t, { idleMs: 300 });
  const idle = await join();
  assert.equal((await idle.next()).type, 'waiting');
  assert.equal((await idle.next()).type, 'error');
  assert.equal(await idle.next(), null);
  assert.equal(await idle.input(1), 410);
  const next = await join();
  assert.equal((await next.next()).type, 'waiting');
});

test('client sends only controls, distinguishes tap from hold and ignores stale stream data', async t => {
  const packets = [], messages = [], leaves = [];
  let stream;
  function stub(key, value) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  stub('window', new EventTarget());
  stub('navigator', { sendBeacon: (url, text) => leaves.push([url, JSON.parse(text)]) });
  stub('EventSource', class {
    constructor(url) { assert.equal(url, '/api/gokbey/stream'); stream = this; }
    emit(data) { this.onmessage({ data: JSON.stringify(data) }); }
    close() { this.closed = true; }
  });
  stub('fetch', async (url, options) => {
    assert.equal(url, '/api/gokbey/input');
    packets.push(JSON.parse(options.body));
    return { ok: true };
  });
  const client = joinOnline(message => messages.push(message));
  t.after(() => client.close());
  stream.emit({ type: 'joined', token: 'seat' });
  stream.emit({ type: 'waiting' });
  stream.emit({ type: 'countdown', seconds: 3 });
  stream.emit({ type: 'frame', role: 'hunter' });
  client.input({ angle: 95, bank: -1, bodyThrottle: .7, fire: true, firing: true,
    video: 'private', camera: 'private', landmarks: [1, 2, 3], x: 100, hits: 999 });
  client.input({});
  assert.deepEqual(packets[1], {
    token: 'seat', seq: 2, angle: 95, leftAngle: 95, rightAngle: 95, bank: -1,
    closed: false, bodyThrottle: .7, fire: 1, firing: true
  });
  assert.equal(packets[2].fire, 1);
  assert.equal(packets[2].firing, false);
  client.close();
  stream.emit({ type: 'result' });
  stream.onerror();
  assert.equal(stream.closed, true);
  assert.deepEqual(messages.map(m => m.type), ['waiting', 'countdown', 'frame']);
  assert.deepEqual(leaves, [['/api/gokbey/leave', { token: 'seat' }]]);
});

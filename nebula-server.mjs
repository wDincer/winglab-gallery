import { randomUUID } from 'node:crypto';
import { createDuel, duelView, stepDuel } from './public/oyunlar/nebula-wing/duel-sim.js';

const STEP = 1 / 60;
const MAX_BODY = 1024;
const controls = () => ({
  angle: 90, leftAngle: 90, rightAngle: 90, closed: false, bank: 0, bodyThrottle: 0,
  fire: false, camera: 'chase', viewAspect: 16 / 9
});
const event = message => 'data: ' + JSON.stringify(message) + '\n\n';
const between = (n, min, max) => Number.isFinite(n) && min <= n && n <= max;
const counter = n => Number.isSafeInteger(n) && n >= 0;

function sameOrigin(req) {
  const { origin, host, 'sec-fetch-site': site } = req.headers;
  if (site && site !== 'same-origin') return false;
  if (!origin) return true;
  const protocol = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  return origin === protocol + '://' + host;
}

function applyInput(player, body, now) {
  const { seq, fire, angle, leftAngle, rightAngle, closed, bank, bodyThrottle, camera, viewAspect } = body;
  if (!counter(seq) || !counter(fire)) return 400;
  // HTTP posts can arrive out of order. Never replay an older turn or shot.
  if (seq <= player.seq) return 204;
  if (fire < player.shots || ![angle, leftAngle, rightAngle].every(n => between(n, 0, 180)) ||
      typeof closed !== 'boolean' || !between(bank, -1, 1) || !between(bodyThrottle, 0, 1) ||
      !['chase', 'cockpit'].includes(camera) || !Number.isFinite(viewAspect) || viewAspect <= 0) return 400;
  if (now - player.windowStart >= 1000) {
    player.windowStart = now;
    player.requests = 0;
  }
  if (++player.requests > 120) return 429;
  // Only controls cross the trust boundary. Position, HP and hit detection belong to the server.
  const trigger = player.room?.active && fire > player.shots;
  player.input = {
    angle, leftAngle, rightAngle, closed, bank, bodyThrottle, camera,
    viewAspect: Math.max(0.25, Math.min(5, viewAspect)),
    fire: player.input.fire || Boolean(trigger)
  };
  player.seq = seq;
  player.shots = fire;
  player.lastSeen = now;
  return 204;
}

// Each HTTP server owns its queue. The first pilot waits, subsequent pairs play independently.
export function attachNebula(server, { countdownMs = 3000, idleMs = 15000, maxPlayers = 128 } = {}) {
  const players = new Map();
  const rooms = new Set();
  let waiting, timer;

  function close(player, message) {
    if (!players.delete(player.token)) return;
    if (player === waiting) waiting = undefined;
    if (!players.size) {
      clearInterval(timer);
      timer = undefined;
    }
    if (player.res.writableNeedDrain) player.res.destroy();
    else if (!player.res.destroyed) player.res.end(message && event(message));
  }

  function leave(player, message) {
    if (!players.has(player.token)) return;
    const room = player.room;
    close(player, message);
    if (room) {
      rooms.delete(room);
      for (const peer of room.pilots) if (peer !== player) close(peer, { type: 'left' });
    }
  }

  function publish(room, type, seconds) {
    room.pilots.forEach((player, slot) => {
      // Skip superseded frames for slow readers. duelView drains the pilot's pending events.
      if (type === 'frame' && player.res.writableNeedDrain) return;
      const message = { type, slot, seconds, ...duelView(room.duel, slot) };
      if (type === 'result') close(player, message);
      else if (!player.res.write(event(message))) player.blockedAt ??= performance.now();
    });
  }

  function update(room, now) {
    if (now < room.start) {
      const seconds = Math.ceil((room.start - now) / 1000);
      if (room.seconds !== seconds) {
        room.seconds = seconds;
        publish(room, 'countdown', seconds);
      }
      return;
    }
    room.active = true;
    // Limit catch-up after a stalled process. Simulate at 60 Hz and send a view every third step.
    room.next = Math.max(room.next, now - 100);
    let send = false;
    while (room.next <= now) {
      const inputs = room.pilots.map(p => p.input);
      stepDuel(room.duel, inputs, STEP);
      for (const input of inputs) input.fire = false;
      if (room.duel.finished) {
        rooms.delete(room);
        publish(room, 'result');
        return;
      }
      room.next += 1000 * STEP;
      if (room.tick++ % 3 === 0) send = true;
    }
    if (send) publish(room, 'frame');
  }

  function tick() {
    const now = performance.now();
    for (const player of players.values()) {
      if (!server.listening || now - player.lastSeen > idleMs ||
          (player.blockedAt != null && now - player.blockedAt > 3000)) {
        leave(player, { type: 'error', message: 'Bağlantı kesildi. Tekrar katıl.' });
      }
    }
    if (waiting && now >= waiting.pingAt) {
      if (!waiting.res.write(': ping\n\n')) waiting.blockedAt ??= now;
      waiting.pingAt = now + 5000;
    }
    for (const room of rooms) update(room, now);
  }

  function join(res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no'
    });
    if (players.size >= maxPlayers) {
      res.end(event({ type: 'error', message: 'Düello sunucusu dolu. Biraz sonra tekrar dene.' }));
      return;
    }
    const now = performance.now();
    const player = {
      token: randomUUID(), res, lastSeen: now, pingAt: now + 5000,
      input: controls(), seq: -1, shots: 0, windowStart: now, requests: 0
    };
    players.set(player.token, player);
    res.on('drain', () => { player.blockedAt = null; });
    res.once('close', () => leave(player));
    res.once('error', () => leave(player));
    res.write(event({ type: 'joined', token: player.token }));
    timer ??= setInterval(tick, 16).unref();
    if (!waiting) {
      waiting = player;
      res.write(event({ type: 'waiting' }));
      return;
    }
    const start = now + countdownMs;
    const room = { pilots: [waiting, player], duel: createDuel(), start, next: start, tick: 0 };
    waiting.room = player.room = room;
    waiting = undefined;
    rooms.add(room);
    update(room, now);
  }

  async function post(req, res, exiting) {
    const mime = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
    if (mime !== 'application/json' && !(exiting && mime === 'text/plain')) return 415;
    const parts = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > MAX_BODY) {
        res.setHeader('Connection', 'close');
        return 413;
      }
      parts.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (typeof body?.token !== 'string') return 400;
    const player = players.get(body.token);
    if (!player) return exiting ? 204 : 410;
    if (!exiting) return applyInput(player, body, performance.now());
    leave(player);
    return 204;
  }

  return function handle(req, res, pathname) {
    if (!pathname.startsWith('/api/nebula/')) return false;
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const end = status => {
      req.resume();
      res.writeHead(status).end();
    };
    const route = pathname.slice('/api/nebula/'.length);
    if (!sameOrigin(req)) end(403);
    else if (!['stream', 'input', 'leave'].includes(route)) end(404);
    else if (req.method !== (route === 'stream' ? 'GET' : 'POST')) {
      res.setHeader('Allow', route === 'stream' ? 'GET' : 'POST');
      end(405);
    } else if (route === 'stream') join(res);
    else post(req, res, route === 'leave').then(end, () => end(400));
    return true;
  };
}

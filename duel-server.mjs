import { randomUUID } from 'node:crypto';

const STEP = 1 / 60;
const MAX_BODY = 1024;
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

function applyInput(player, body, now, game) {
  const { seq, angle, leftAngle, rightAngle, bank } = body;
  if (!counter(seq) || !game.actions.every(key => counter(body[key]))) return 400;
  // HTTP posts can arrive out of order. Never replay an older turn or shot.
  if (seq <= player.seq) return 204;
  const extra = game.controls(body);
  if (!extra || ![angle, leftAngle, rightAngle].every(n => between(n, 0, 180)) ||
      !between(bank, -1, 1) || game.actions.some(key => body[key] < player.counts[key])) return 400;
  if (now - player.windowStart >= 1000) {
    player.windowStart = now;
    player.requests = 0;
  }
  if (++player.requests > 120) return 429;
  // Only controls cross the trust boundary. Position, HP and hit detection belong to the server.
  const input = { angle, leftAngle, rightAngle, bank, ...extra };
  for (const key of game.actions) {
    const trigger = player.room?.active && body[key] > player.counts[key];
    input[key] = player.input[key] || Boolean(trigger);
    player.counts[key] = body[key];
  }
  player.input = input;
  player.seq = seq;
  player.lastSeen = now;
  return 204;
}

// Each game on each HTTP server owns an isolated queue, token registry and simulation clock.
export function attachDuel(server, game, { countdownMs = 3000, idleMs = 15000, maxPlayers = 128 } = {}) {
  const { createDuel, stepDuel, duelView, choice, prefix } = game;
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
      for (const input of inputs) {
        for (const key of game.actions) input[key] = false;
      }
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
      } else if (!player.room?.duel && now >= player.pingAt) {
        if (!player.res.write(': ping\n\n')) player.blockedAt ??= now;
        player.pingAt = now + 5000;
      }
    }
    for (const room of rooms) update(room, now);
  }

  function start(room, now) {
    room.duel = createDuel(room.pilots[0].choice);
    room.start = room.next = now + countdownMs;
    room.tick = 0;
    rooms.add(room);
    update(room, now);
  }

  function select(player, body) {
    const value = body[choice.field];
    if (!choice.options.includes(value)) return 400;
    if (player.choice !== undefined || (player.room && player.room.pilots[0] !== player)) return 409;
    // No await between claiming the character and binding it to this pair.
    player.choice = value;
    player.lastSeen = performance.now();
    if (player.room) start(player.room, player.lastSeen);
    else player.res.write(event({ type: 'waiting', [choice.field]: value }));
    return 204;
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
      input: { angle: 90, leftAngle: 90, rightAngle: 90, bank: 0, ...game.defaults },
      counts: {}, seq: -1, windowStart: now, requests: 0
    };
    for (const key of game.actions) {
      player.counts[key] = 0;
      player.input[key] = false;
    }
    players.set(player.token, player);
    res.on('drain', () => { player.blockedAt = null; });
    res.once('close', () => leave(player));
    res.once('error', () => leave(player));
    res.write(event({ type: 'joined', token: player.token }));
    timer ??= setInterval(tick, 16).unref();
    if (!waiting) {
      waiting = player;
      res.write(event({ type: choice ? 'choose' : 'waiting' }));
      return;
    }
    // Reserve the pair on arrival, even when player 1 hasn't picked a character yet.
    const room = { pilots: [waiting, player] };
    waiting.room = player.room = room;
    waiting = undefined;
    if (choice && room.pilots[0].choice === undefined) res.write(event({ type: 'selecting' }));
    else start(room, now);
  }

  async function post(req, res, route) {
    const exiting = route === 'leave';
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
    if (route === 'select') return select(player, body);
    if (!exiting) return applyInput(player, body, performance.now(), game);
    leave(player);
    return 204;
  }

  return function handle(req, res, pathname) {
    if (!pathname.startsWith(prefix)) return false;
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const end = status => {
      req.resume();
      res.writeHead(status).end();
    };
    const route = pathname.slice(prefix.length);
    if (!sameOrigin(req)) end(403);
    else if (!['stream', 'input', 'leave'].includes(route) && !(choice && route === 'select')) end(404);
    else if (req.method !== (route === 'stream' ? 'GET' : 'POST')) {
      res.setHeader('Allow', route === 'stream' ? 'GET' : 'POST');
      end(405);
    } else if (route === 'stream') join(res);
    else post(req, res, route).then(end, () => end(400));
    return true;
  };
}

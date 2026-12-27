// Only the server advances the duel. Camera frames and landmarks stay on this device.
export function joinDuel(readControls, receive) {
  const stream = new EventSource('/api/nebula/stream');
  let closed = false, token, seq = 0, fire = 0, pending = 0;
  let lastInput, lastPost = 0, lastAck = performance.now(), lastFrame = 0;
  const clock = setInterval(send, 40);

  function close(notify = true) {
    if (closed) return;
    closed = true;
    clearInterval(clock);
    stream.close();
    if (token && notify) navigator.sendBeacon('/api/nebula/leave', JSON.stringify({ token }));
  }

  function fail() {
    if (closed) return;
    close();
    receive({ type: 'error', message: 'Sunucuyla bağlantı kurulamadı. Bağlantını kontrol edip tekrar dene.' });
  }

  function send() {
    const now = performance.now();
    if (closed) return;
    if (now - lastAck > 9000 || (lastFrame && now - lastFrame > 6000)) return fail();
    if (!token || pending >= 3) return;
    const { input, camera, viewAspect } = readControls();
    const { angle = 90, leftAngle = angle, rightAngle = angle, closed: folded = false,
      bank = 0, bodyThrottle = 0 } = input;
    const controls = { angle, leftAngle, rightAngle, closed: !!folded, bank, bodyThrottle, camera, viewAspect, fire };
    const key = JSON.stringify(controls);
    if (key === lastInput && now - lastPost < 1000) return;
    lastInput = key;
    lastPost = now;
    pending++;
    fetch('/api/nebula/input', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, seq: ++seq, ...controls }), signal: AbortSignal.timeout(4000)
    }).then(res => {
      if (res.ok) lastAck = performance.now();
      else if (res.status !== 410) fail();
    }).catch(() => { lastInput = null; }).finally(() => { pending--; });
  }

  stream.onmessage = ({ data }) => {
    if (closed) return;
    const message = JSON.parse(data);
    if (message.type === 'joined') {
      token = message.token;
      send();
      return;
    }
    if (message.type === 'frame' || message.type === 'countdown') lastFrame = performance.now();
    if (['left', 'result', 'error'].includes(message.type)) close(false);
    receive(message);
  };
  // Never let EventSource silently rejoin a different opponent after a disconnect.
  stream.onerror = fail;
  return {
    close,
    shoot() { fire++; send(); }
  };
}

function blend(a, b, keys, t) {
  if (!a) return b;
  const value = { ...b };
  for (const key of keys) {
    const change = b[key] - a[key];
    value[key] = a[key] + (key === 'heading' ? (change + 540) % 360 - 180 : change) * t;
  }
  return value;
}

// Render between two authoritative samples. HP, events and input stay live.
export function smoothDuel(previous, state, combat, now) {
  const t = Math.min(1, Math.max(0, (now - previous.at) / 50));
  if (t >= 1) return { state, combat };
  const attitude = ['heading', 'bank', 'pitch'];
  const position = (from, to) => blend(from, to, ['x', 'y', 'z'], t);
  const before = previous.combat.enemies[0], rival = combat.enemies[0];
  const enemy = blend(before, rival, attitude, t);
  enemy.position = position(before.position, rival.position);
  const projectiles = combat.projectiles.map(shot => {
    const old = previous.combat.projectiles.find(p => p.id === shot.id);
    return { ...shot, position: position(old?.position, shot.position) };
  });
  return {
    state: blend(previous.state, state, [...attitude, 'x', 'altitude', 'distance'], t),
    combat: { ...combat, enemies: [enemy], projectiles }
  };
}

// An EventSource is one seat in one match. Re-entering always needs an explicit click.
export function joinOnline(receive) {
  const stream = new EventSource('/api/nyan/stream');
  let closed = false, token, seq = 0, fire = 0, flap = 0, inFlight = 0;
  let lastAck = performance.now(), lastFrame = 0, lastPost = 0, lastKey;
  let controls = { angle: 90, leftAngle: 90, rightAngle: 90, bank: 0, handsTogether: false, vertical: 0 };
  const clock = setInterval(send, 40);

  function close(notify = true) {
    if (closed) return;
    closed = true;
    clearInterval(clock);
    stream.close();
    if (token && notify) navigator.sendBeacon('/api/nyan/leave', JSON.stringify({ token }));
  }
  function fail() {
    if (closed) return;
    close();
    receive({ type: 'error', message: 'Bağlantını kontrol edip yeniden katılabilirsin.' });
  }
  function post(route, data) {
    return fetch('/api/nyan/' + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, ...data }), signal: AbortSignal.timeout(4500)
    });
  }
  function send() {
    if (closed) return;
    const now = performance.now();
    if (now - lastAck > 10000 || (lastFrame && now - lastFrame > 6500)) return fail();
    if (!token || inFlight >= 3) return;
    const data = { ...controls, fire, flap };
    const key = JSON.stringify(data);
    if (key === lastKey && now - lastPost < 1000) return;
    lastKey = key;
    lastPost = now;
    inFlight++;
    post('input', { ...data, seq: ++seq }).then(response => {
      if (response.ok) lastAck = performance.now();
      else if (response.status !== 410) fail();
    }).catch(() => { lastKey = null; }).finally(() => { inFlight--; });
  }
  stream.onmessage = ({ data }) => {
    if (closed) return;
    const message = JSON.parse(data);
    if (message.type === 'joined') {
      token = message.token;
      send();
      return;
    }
    if (['frame', 'countdown'].includes(message.type)) lastFrame = performance.now();
    if (['error', 'left', 'result'].includes(message.type)) close(false);
    receive(message);
  };
  stream.onerror = fail;
  return {
    close,
    async select(cat) {
      if (closed || !token) return;
      try {
        const response = await post('select', { cat });
        if (!response.ok) fail();
      } catch { fail(); }
    },
    // Send only control values. Never forward video, pose landmarks or client positions.
    input(input = {}) {
      const { angle = 90, leftAngle = angle, rightAngle = angle, bank = 0, handsTogether = false, vertical = 0 } = input;
      controls = { angle, leftAngle, rightAngle, bank, handsTogether: !!handsTogether, vertical };
      if (input.fire) fire++;
      if (input.flap) flap++;
      if (input.fire || input.flap) send();
    }
  };
}

// Blend positions and wing angles over one snapshot interval. Damage and results are immediate.
export function interpolate(previous, state, now) {
  const t = Math.max(0, (now - previous.at) / 50);
  if (t >= 1) return state;
  const motion = ['x','altitude','distance','heading','bank','pitch','leftWingAngle','rightWingAngle'];
  function blend(from, to, fields) {
    if (!from) return to;
    const result = { ...to };
    for (const key of fields) {
      const change = to[key] - from[key];
      result[key] = from[key] + (key === 'heading' ? (change + 540) % 360 - 180 : change) * t;
    }
    return result;
  }
  const before = previous.state;
  return {
    ...state,
    flight: blend(before.flight, state.flight, motion),
    enemy: blend(before.enemy, state.enemy, motion),
    projectiles: state.projectiles.map(shot =>
      blend(before.projectiles.find(p => p.id === shot.id), shot, ['x','y','z','age']))
  };
}

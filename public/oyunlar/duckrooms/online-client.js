const api = '/api/duck/';
const bounded = (n, low, high, fallback) =>
  Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : fallback;

// Never serialize a pose, video frame, position or claimed pickup.
function controls(input = {}) {
  const angle = bounded(input.angle, 0, 180, 90);
  return {
    angle,
    leftAngle: bounded(input.leftAngle, 0, 180, angle),
    rightAngle: bounded(input.rightAngle, 0, 180, angle),
    bank: bounded(input.bank, -1, 1, 0),
    forward: bounded(input.forward, -1, 1, 0),
    strafe: bounded(input.strafe, -1, 1, 0),
    turn: bounded(input.turn, -1, 1, 0)
  };
}

export function joinOnline(receive) {
  const stream = new EventSource(api + 'stream');
  let token, closed = false, seq = 0, pending = 0;
  let flap = 0, cast = 0, flapping = false, casting = false;
  let current = controls(), lastKey, lastPost = 0, lastFrame = 0, lastAck = performance.now();
  const clock = setInterval(send, 40);

  function close(notify = true) {
    if (closed) return;
    closed = true;
    clearInterval(clock);
    stream.close();
    window.removeEventListener('pagehide', close);
    if (token && notify) navigator.sendBeacon?.(api + 'leave', JSON.stringify({ token }));
  }

  function fail() {
    if (closed) return;
    close();
    receive({ type: 'error', message: 'Sunucuyla bağlantı kesildi. Bağlantını kontrol edip tekrar katıl.' });
  }

  function send() {
    if (closed) return;
    const now = performance.now();
    if (now - lastAck > 10000 || (lastFrame && now - lastFrame > 6500)) return fail();
    if (!token || pending >= 3) return;
    const packet = { ...current, flap, cast };
    const key = JSON.stringify(packet);
    // Even without control changes, keep the waiting or active seat alive.
    if (key === lastKey && now - lastPost < 1000) return;
    lastKey = key;
    lastPost = now;
    pending++;
    fetch(api + 'input', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, seq: ++seq, ...packet }), signal: AbortSignal.timeout(4000)
    }).then(response => {
      if (response.ok) lastAck = performance.now();
      // A final frame or a peer disconnect may arrive after an in-flight POST.
      else if (response.status !== 410) fail();
    }).catch(() => { lastKey = null; }).finally(() => { pending--; });
  }

  stream.onmessage = ({ data }) => {
    if (closed) return;
    let message;
    try { message = JSON.parse(data); }
    catch { return fail(); }
    if (!message?.type) return fail();
    if (message.type === 'joined') {
      token = message.token;
      send();
      return;
    }
    if (message.type === 'frame' || message.type === 'countdown') lastFrame = performance.now();
    if (['left', 'error', 'result'].includes(message.type)) close(false);
    receive(message);
  };
  // A reconnect would silently claim a seat in a different match.
  stream.onerror = fail;
  window.addEventListener('pagehide', close);
  return {
    close,
    input(input = {}) {
      if (closed) return;
      current = controls(input);
      // Count each press once, even when a key stays down across several frames.
      const stroke = input.flap && !flapping;
      const spell = input.cast && !casting;
      flapping = !!input.flap;
      casting = !!input.cast;
      if (stroke) flap++;
      if (spell) cast++;
      if (stroke || spell) send();
    }
  };
}

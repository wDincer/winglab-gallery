// The simulation counts hits in half-hearts. A single bar holds five hearts.
export const HEARTS = 5;
export const HITS_PER_HEART = 2;
export const MAX_HEALTH = HEARTS * HITS_PER_HEART;

export function heartLabel(hp) {
  return (hp / HITS_PER_HEART).toLocaleString('tr-TR');
}

export function heartState(hp, index) {
  const remaining = hp - index * HITS_PER_HEART;
  return remaining <= 0 ? 'empty' : remaining === 1 ? 'half' : 'full';
}

// Test for crossing a boundary even if several updates came in before a frame.
export function lostHeart(before, after) {
  return Math.ceil(after / HITS_PER_HEART) < Math.ceil(before / HITS_PER_HEART);
}

const shape = 'M12 21.2 3.4 13C-3 6.4 5.8-1.5 12 5.1 18.2-1.5 27 6.4 20.6 13Z';
const icon = `<span aria-hidden="true"><svg viewBox="0 0 24 24">
  <path class="outline" d="${shape}"/><path class="fill" d="${shape}"/>
</svg></span>`;

export function renderHearts(el, hp) {
  if (el.dataset.hp === String(hp)) return;
  if (!el.childElementCount) el.innerHTML = icon.repeat(HEARTS);
  el.dataset.hp = String(hp);
  el.setAttribute('aria-label', `${HEARTS} üzerinden ${heartLabel(hp)} kalp`);
  for (let i = 0; i < HEARTS; i++) el.children[i].className = heartState(hp, i);
}

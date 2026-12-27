import { attachDuel } from './duel-server.mjs';
import { createDuel, duelView, stepDuel } from './public/oyunlar/nyan-duello/online-sim.js';

export function attachNyan(server, options) {
  return attachDuel(server, {
    prefix: '/api/nyan/',
    createDuel, stepDuel, duelView,
    choice: { field: 'cat', options: ['nyan', 'shadow'] },
    actions: ['fire', 'flap'],
    defaults: { handsTogether: false, vertical: 0 },
    controls({ handsTogether, vertical = 0 }) {
      return typeof handsTogether === 'boolean' && [-1, 0, 1].includes(vertical) ? { handsTogether, vertical } : null;
    }
  }, options);
}

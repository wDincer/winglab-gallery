import { attachDuel } from './duel-server.mjs';
import { createDuel, duelView, stepDuel } from './public/oyunlar/nyan-duello/online-sim.js';

export function attachNyan(server, options) {
  return attachDuel(server, {
    prefix: '/api/nyan/',
    createDuel, stepDuel, duelView,
    choice: { field: 'cat', options: ['nyan', 'shadow'] },
    actions: ['fire', 'flap'],
    defaults: { handsTogether: false },
    controls({ handsTogether }) {
      return typeof handsTogether === 'boolean' ? { handsTogether } : null;
    }
  }, options);
}

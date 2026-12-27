import { attachDuel } from './duel-server.mjs';
import { createDuel, duelView, stepDuel } from './public/oyunlar/duckrooms/online-sim.js';

export function attachDuck(server, options) {
  return attachDuel(server, {
    prefix: '/api/duck/',
    createDuel, stepDuel, duelView,
    actions: ['flap', 'cast'],
    defaults: { forward: 0, strafe: 0, turn: 0 },
    controls({ forward, strafe, turn }) {
      if (![forward, strafe, turn].every(n => Number.isFinite(n) && Math.abs(n) <= 1)) return null;
      return { forward, strafe, turn };
    }
  }, options);
}

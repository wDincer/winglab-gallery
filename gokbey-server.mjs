import { attachDuel } from './duel-server.mjs';
import { createDuel, duelView, stepDuel } from './public/oyunlar/gokbey-teknofest/online-sim.js';

export function attachGokbey(server, options) {
  return attachDuel(server, {
    prefix: '/api/gokbey/',
    createDuel, stepDuel, duelView,
    actions: ['fire'],
    defaults: { closed: false, bodyThrottle: 0, firing: false },
    controls({ closed, bodyThrottle, firing }) {
      if (typeof closed !== 'boolean' || typeof firing !== 'boolean' ||
          !Number.isFinite(bodyThrottle) || bodyThrottle < 0 || bodyThrottle > 1) return null;
      return { closed, bodyThrottle, firing };
    }
  }, options);
}

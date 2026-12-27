import { attachDuel } from './duel-server.mjs';
import { createDuel, duelView, stepDuel } from './public/oyunlar/nebula-wing/duel-sim.js';

export function attachNebula(server, options) {
  return attachDuel(server, {
    prefix: '/api/nebula/',
    createDuel, stepDuel, duelView,
    actions: ['fire'],
    defaults: { closed: false, bodyThrottle: 0, camera: 'chase', viewAspect: 16 / 9 },
    controls({ closed, bodyThrottle, camera, viewAspect }) {
      if (typeof closed !== 'boolean' || !Number.isFinite(bodyThrottle) || bodyThrottle < 0 || bodyThrottle > 1 ||
          !['chase', 'cockpit'].includes(camera) || !Number.isFinite(viewAspect) || viewAspect <= 0) return null;
      return { closed, bodyThrottle, camera, viewAspect: Math.max(0.25, Math.min(5, viewAspect)) };
    }
  }, options);
}

// KESTREL Deep Survey — autopilot steering. One job: given a target, work out the thrust
// that flies the ship there and stops it. The same steering drives the player's click-to-fly
// autopilot and the screenshot scenes, so both fly the real rules.
import { MAX_SPEED } from './config.js';
import { targetPosition } from './world.js';

/**
 * Steering toward `targetId`. Returns { ix, iy, arrived }: ix/iy is a thrust vector of
 * length 0..1, arrived is true when the ship is on station at the target.
 */
export function autopilotControl(state, targetId) {
  const target = targetPosition(state, targetId);
  if (!target) return { ix: 0, iy: 0, arrived: true };
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const stopDist = targetId === 'gate' ? 60 : 90;
  if (dist < stopDist && speed < 30) return { ix: 0, iy: 0, arrived: true };
  const want = Math.min(MAX_SPEED * 0.85, 40 + dist * 0.45);
  const dvx = (dx / (dist || 1)) * want - ship.vx;
  const dvy = (dy / (dist || 1)) * want - ship.vy;
  const mag = Math.hypot(dvx, dvy);
  if (mag < 1) return { ix: 0, iy: 0, arrived: false };
  const power = Math.min(1, mag / 120);
  return { ix: (dvx / mag) * power, iy: (dvy / mag) * power, arrived: false };
}

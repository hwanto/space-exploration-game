// KESTREL Deep Survey — surveying. One job: find what is in scan range, channel a scan
// while the ship holds still, and turn a finished scan into data, a log entry and a banner.
import {
  COMET, COMET_BONUS, COMET_SCAN_RANGE, FUEL_MAX, SCAN_RANGE, SCAN_SECONDS, SURVEYS_TO_WIN,
} from './config.js';
import { EVENT_FLARE, EVENT_NONE, EVENT_SCAN_DONE, bodyPosition, cometPosition, spawnParticles } from './world.js';
import { addLog, setBanner } from './log.js';

/** The nearest unscanned world or comet inside scan range, or null. */
export function nearestScannable(state) {
  let best = null;
  let bestDist = Infinity;
  for (const world of state.worlds) {
    if (world.scanned) continue;
    const p = bodyPosition(world, state.time);
    const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y) - world.radius;
    if (d < SCAN_RANGE && d < bestDist) {
      bestDist = d;
      best = { kind: 'world', world, x: p.x, y: p.y, dist: d };
    }
  }
  if (!state.cometScanned) {
    const p = cometPosition(state);
    const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y) - COMET.radius;
    if (d < COMET_SCAN_RANGE && d < bestDist) {
      bestDist = d;
      best = { kind: 'comet', world: null, x: p.x, y: p.y, dist: d };
    }
  }
  return best;
}

/** The world or comet the ship is close enough to scan right now, if any. */
export function scannableNow(state) {
  const target = nearestScannable(state);
  if (!target) return null;
  return target.kind === 'comet' ? 'comet' : target.world.id;
}

/** The next sensible destination: the nearest unsurveyed world, or the gate once surveyed. */
export function nextTarget(state) {
  if (state.scannedCount >= SURVEYS_TO_WIN) return 'gate';
  let best = null;
  let bestDist = Infinity;
  for (const world of state.worlds) {
    if (world.scanned) continue;
    const p = bodyPosition(world, state.time);
    const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = world.id;
    }
  }
  return best;
}

function completeScan(state, target) {
  state.scan = null;
  if (target.kind === 'comet') {
    state.cometScanned = true;
    state.data += COMET_BONUS;
    addLog(state, `Scanned ${COMET.name}: a dirty snowball older than the Rook star.`);
    setBanner(state, `DISCOVERY — COMET ILYA · +${COMET_BONUS} DATA`, 'Ancient ice, older than the star itself.', 4);
    spawnParticles(state, target.x, target.y, 24, '#bfe8ff', 90);
    return EVENT_SCAN_DONE;
  }
  const world = target.world;
  world.scanned = true;
  state.scannedCount += 1;
  state.data += world.data;
  let event = EVENT_SCAN_DONE;
  if (world.fuelGift) {
    state.ship.fuel = Math.min(FUEL_MAX, state.ship.fuel + world.fuelGift);
  }
  addLog(state, `Scanned ${world.name}: ${world.blurb}`);
  setBanner(state, `DISCOVERY — ${world.name} · +${world.data} DATA`, world.blurb, 4.5);
  spawnParticles(state, target.x, target.y, 30, world.accent, 110);
  if (world.flare) {
    state.flare = { until: state.time + 6, x: target.x, y: target.y };
    addLog(state, 'Warning: the Hollow’s pulse is pushing the Kestrel off course.');
    event |= EVENT_FLARE;
  }
  return event;
}

/**
 * Advance the scan one step. ctrl: { scan } — hold the scan control inside range to
 * channel; leaving range, or releasing, cancels it. Returns event flags.
 */
export function updateScan(state, ctrl, dt) {
  if (state.outcome) return EVENT_NONE;
  const target = nearestScannable(state);
  if (ctrl.scan && target) {
    if (!state.scan || state.scan.id !== (target.world ? target.world.id : 'comet')) {
      state.scan = { id: target.world ? target.world.id : 'comet', progress: 0, x: target.x, y: target.y };
    }
    state.scan.progress += dt / SCAN_SECONDS;
    state.scan.x = target.x;
    state.scan.y = target.y;
    if (Math.random() < dt * 12) {
      spawnParticles(state, target.x, target.y, 1, '#7fd4ff', 40);
    }
    if (state.scan.progress >= 1) return completeScan(state, target);
    return EVENT_NONE;
  }
  if (state.scan) state.scan = null;
  return EVENT_NONE;
}

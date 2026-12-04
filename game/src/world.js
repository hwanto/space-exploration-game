// KESTREL Deep Survey — the simulation: the Rook System, the ship's physics, docking,
// hazards and the win/lose rules. One job: advance the game one fixed step at a time
// from a control input ({ ix, iy }) and report what happened as event flags.
// Scanning lives in scan.js, the log in log.js.
import {
  ASTEROID_COUNT, COLLISION_DAMAGE, DAY_SECONDS, DOCK_MAX_SPEED, DOCK_RADIUS, DRAG,
  FUEL_MAX, GATE, GATE_RADIUS, HULL_MAX, INVULN_SECONDS, MAX_SPEED, MISSION_DAYS,
  SHIP_RADIUS, STATION, SURVEYS_TO_WIN, SYSTEM_NAME, THRUST_ACCEL, WORLDS,
} from './config.js';
import { addLog, setBanner } from './log.js';

export const EVENT_NONE = 0;
export const EVENT_SCAN_DONE = 1;
export const EVENT_HIT = 2;
export const EVENT_DOCK = 4;
export const EVENT_FLARE = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
export const EVENT_DAY = 64;

function orbitPosition(orbit, angle) {
  return { x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit };
}

export function bodyPosition(body, time) {
  return orbitPosition(body.orbit, body.angle + body.angularSpeed * time);
}

export function gatePosition(state) {
  return orbitPosition(GATE.orbit, state.gateAngle);
}

export function stationPosition(state) {
  return orbitPosition(STATION.orbit, state.stationAngle + state.stationSpeed * state.time);
}

export function cometPosition(state) {
  const t = (state.time / state.cometPeriod) * Math.PI * 2 + state.cometPhase;
  const x = Math.cos(t) * state.cometA;
  const y = Math.sin(t) * state.cometB;
  const c = Math.cos(state.cometRot);
  const s = Math.sin(state.cometRot);
  return { x: x * c - y * s, y: x * s + y * c };
}

export function shipSpeed(state) {
  return Math.hypot(state.ship.vx, state.ship.vy);
}

export function targetPosition(state, targetId) {
  if (targetId === 'station') return stationPosition(state);
  if (targetId === 'gate') return gatePosition(state);
  if (targetId === 'comet') return cometPosition(state);
  const world = state.worlds.find((w) => w.id === targetId);
  return world ? bodyPosition(world, state.time) : null;
}

export function createWorld(rng) {
  const state = {
    time: 0,
    day: 1,
    gateAngle: rng.angle(),
    stationAngle: rng.angle(),
    stationSpeed: 0.006,
    cometPeriod: 95,
    cometPhase: rng.angle(),
    cometA: 2450,
    cometB: 880,
    cometRot: 0.5,
    cometScanned: false,
    scannedCount: 0,
    data: 0,
    log: [],
    banner: null,
    scan: null,
    flare: null,
    dockCooldown: 0,
    outcome: null,
    outcomeReason: '',
    shake: 0,
    particles: [],
    worlds: WORLDS.map((w) => ({
      ...w,
      angle: rng.angle(),
      angularSpeed: rng.range(0.0035, 0.009) * (rng.next() < 0.5 ? 1 : -1),
      scanned: false,
    })),
    asteroids: [],
    nebulae: [],
    ship: {
      x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: 100, hull: HULL_MAX, targetId: null, autopilot: false,
      invuln: 0, thrusting: false,
    },
  };
  for (let i = 0; i < ASTEROID_COUNT; i += 1) {
    state.asteroids.push({
      orbit: rng.range(1360, 1470),
      angle: rng.angle(),
      angularSpeed: rng.range(0.004, 0.01) * (rng.next() < 0.5 ? 1 : -1),
      radius: rng.range(8, 20),
      seed: rng.range(0, 1000),
    });
  }
  for (let i = 0; i < 6; i += 1) {
    state.nebulae.push({
      x: rng.range(-2400, 2400), y: rng.range(-2400, 2400),
      radius: rng.range(500, 1100),
      hue: rng.pick(['#3a2a6e', '#173a4d', '#4d2a3a', '#1d3a2a']),
    });
  }
  const start = stationPosition(state);
  state.ship.x = start.x + 110;
  state.ship.y = start.y + 60;
  state.log.push({
    day: 1,
    text: `Survey ship Kestrel enters ${SYSTEM_NAME}. Survey ${SURVEYS_TO_WIN} worlds, then reach the jump gate.`,
  });
  return state;
}

export function resetWorld(state, rng) {
  const fresh = createWorld(rng);
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
}

export function spawnParticles(state, x, y, count, color, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.6);
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, color });
  }
  if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
}

/** Advance the simulation one fixed step. ctrl: { ix, iy }. Returns event flags. */
export function stepWorld(state, dt, ctrl) {
  if (state.outcome) return EVENT_NONE;
  let events = EVENT_NONE;
  state.time += dt;
  const newDay = Math.floor(state.time / DAY_SECONDS) + 1;
  if (newDay !== state.day) {
    state.day = newDay;
    events |= EVENT_DAY;
  }
  if (state.banner && state.time > state.banner.until) state.banner = null;
  if (state.flare && state.time > state.flare.until) state.flare = null;
  if (state.dockCooldown > 0) state.dockCooldown -= dt;
  if (state.ship.invuln > 0) state.ship.invuln -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2);

  const ship = state.ship;
  const mag = Math.hypot(ctrl.ix, ctrl.iy);
  ship.thrusting = mag > 0.05 && ship.fuel > 0;
  if (ship.thrusting) {
    const nx = ctrl.ix / (mag || 1);
    const ny = ctrl.iy / (mag || 1);
    const power = Math.min(1, mag);
    ship.vx += nx * THRUST_ACCEL * power * dt;
    ship.vy += ny * THRUST_ACCEL * power * dt;
    ship.fuel = Math.max(0, ship.fuel - 2.0 * power * dt);
    if (Math.hypot(ship.vx, ship.vy) > 25) ship.angle = Math.atan2(ship.vy, ship.vx);
    spawnParticles(state, ship.x - Math.cos(ship.angle) * 14, ship.y - Math.sin(ship.angle) * 14, 2, '#ffb347', 60);
  }
  if (state.flare) {
    const dx = ship.x - state.flare.x;
    const dy = ship.y - state.flare.y;
    const d = Math.hypot(dx, dy) || 1;
    ship.vx += (dx / d) * 95 * dt;
    ship.vy += (dy / d) * 95 * dt;
  }
  const drag = Math.exp(-DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  // Soft bump off worlds: planets are not hazards, they just push the ship aside.
  for (const world of state.worlds) {
    const p = bodyPosition(world, state.time);
    const dx = ship.x - p.x;
    const dy = ship.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = world.radius + SHIP_RADIUS + 2;
    if (d < min && d > 0) {
      const nx = dx / d;
      const ny = dy / d;
      ship.x = p.x + nx * min;
      ship.y = p.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= into * nx * 1.4;
        ship.vy -= into * ny * 1.4;
      }
    }
  }

  // Asteroids: a hit costs hull and bounces the ship away.
  if (ship.invuln <= 0) {
    for (const rock of state.asteroids) {
      const p = orbitPosition(rock.orbit, rock.angle + rock.angularSpeed * state.time);
      const dx = ship.x - p.x;
      const dy = ship.y - p.y;
      const d = Math.hypot(dx, dy);
      const min = rock.radius + SHIP_RADIUS;
      if (d < min && d > 0) {
        const nx = dx / d;
        const ny = dy / d;
        ship.hull = Math.max(0, ship.hull - COLLISION_DAMAGE);
        ship.invuln = INVULN_SECONDS;
        ship.x = p.x + nx * (min + 2);
        ship.y = p.y + ny * (min + 2);
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= into * nx * 1.8;
          ship.vy -= into * ny * 1.8;
        }
        state.shake = 1;
        spawnParticles(state, p.x, p.y, 18, '#ffb347', 140);
        events |= EVENT_HIT;
        break;
      }
    }
  }

  // Docking at the waystation refuels the ship; resupply takes a day.
  const station = stationPosition(state);
  const dockDist = Math.hypot(ship.x - station.x, ship.y - station.y);
  if (dockDist < DOCK_RADIUS && shipSpeed(state) < DOCK_MAX_SPEED && state.dockCooldown <= 0) {
    state.ship.fuel = FUEL_MAX;
    state.time += DAY_SECONDS;
    state.dockCooldown = 8;
    addLog(state, 'Docked at Waystation K-9 — tanks full. Resupply takes a day.');
    setBanner(state, 'DOCKED — WAYSTATION K-9', 'Tanks full. One day passes.', 3);
    events |= EVENT_DOCK;
  }

  // Win: enough surveys done, then fly home through the jump gate.
  const gate = gatePosition(state);
  if (state.scannedCount >= SURVEYS_TO_WIN && Math.hypot(ship.x - gate.x, ship.y - gate.y) < GATE_RADIUS) {
    state.outcome = 'won';
    state.outcomeReason = `System charted: ${state.scannedCount} worlds surveyed, ${state.data} data, day ${state.day}.`;
    events |= EVENT_WIN;
    return events;
  }
  if (ship.hull <= 0) {
    state.outcome = 'lost';
    state.outcomeReason = 'Hull breach in the asteroid belt. The Kestrel is lost.';
    events |= EVENT_LOSE;
  } else if (ship.fuel <= 0) {
    state.outcome = 'lost';
    state.outcomeReason = 'Out of fuel, adrift between the stars. The Kestrel is lost.';
    events |= EVENT_LOSE;
  } else if (state.day > MISSION_DAYS) {
    state.outcome = 'lost';
    state.outcomeReason = 'The 30-day mission window closed with the survey unfinished.';
    events |= EVENT_LOSE;
  }
  return events;
}

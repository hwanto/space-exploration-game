// KESTREL Deep Survey — the screenshot scenes behind ?shot=title|play|discovery|victory|cover.
// Each one plays the real rules forward from a fresh system for a fixed number of steps,
// steered by the same autopilot the player gets, so every frame is what a real game looks
// like and the same seed always gives the same frame.
import { STEP, SURVEYS_TO_WIN } from './config.js';
import { EVENT_LOSE, EVENT_WIN, resetWorld, stepWorld } from './world.js';
import { autopilotControl } from './ship.js';
import { nearestScannable, nextTarget, updateScan } from './scan.js';
import { SCREEN_LOST, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const TITLE_SECONDS = 6;
const PLAY_SECONDS = 34;
const LIMIT_SECONDS = 600;

/**
 * Fly the ship with the autopilot and scan whenever a world is in range. Returns the
 * control input for one step. While a scan is possible the ship holds still and scans.
 */
function autopilotStep(state) {
  if (state.scan || nearestScannable(state)) {
    return { ix: 0, iy: 0, scan: true };
  }
  if (!state.ship.targetId) state.ship.targetId = nextTarget(state);
  const ctrl = autopilotControl(state, state.ship.targetId);
  if (ctrl.arrived) {
    state.ship.targetId = nextTarget(state);
  }
  return { ix: ctrl.ix, iy: ctrl.iy, scan: false };
}

/** Run the simulation forward for `seconds` with no input: planets orbit, ship idles. */
function runAmbient(state, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    stepWorld(state, STEP, { ix: 0, iy: 0, scan: false });
  }
}

/** Run the simulation forward for `seconds`, steering with the autopilot. */
function runFor(state, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    const ctrl = autopilotStep(state);
    let events = stepWorld(state, STEP, ctrl);
    events |= updateScan(state, ctrl, STEP);
    if (events & (EVENT_WIN | EVENT_LOSE)) break;
  }
}

/**
 * Stage the named scene on `state` (title, play, discovery, victory or cover; any other
 * name is title) and return the screen to draw over it.
 */
export function stageShot(name, state, rng) {
  resetWorld(state, rng);
  if (name !== 'play' && name !== 'discovery' && name !== 'victory' && name !== 'cover') {
    runAmbient(state, TITLE_SECONDS);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    runFor(state, PLAY_SECONDS);
    return { screen: state.outcome === 'lost' ? SCREEN_LOST : SCREEN_PLAY };
  }
  if (name === 'cover') {
    // Survey all five worlds, then hold just after the last discovery: the banner is up,
    // the log is full, the HUD reads 5/5 and the ship sits by its last find.
    for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
      const ctrl = autopilotStep(state);
      let events = stepWorld(state, STEP, ctrl);
      events |= updateScan(state, ctrl, STEP);
      if (state.scannedCount >= SURVEYS_TO_WIN) break;
      if (events & (EVENT_WIN | EVENT_LOSE)) break;
    }
    runFor(state, 1.5);
    return { screen: state.outcome === 'lost' ? SCREEN_LOST : SCREEN_PLAY };
  }
  if (name === 'discovery') {
    // Fly to the gas giant and scan it: the discovery banner is on screen at the end.
    state.ship.targetId = 'goliath';
    for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
      const ctrl = autopilotStep(state);
      let events = stepWorld(state, STEP, ctrl);
      events |= updateScan(state, ctrl, STEP);
      if (state.worlds.find((w) => w.id === 'goliath').scanned) break;
      if (events & (EVENT_WIN | EVENT_LOSE)) break;
    }
    return { screen: state.outcome === 'lost' ? SCREEN_LOST : SCREEN_PLAY };
  }
  // victory: survey five worlds, then fly the gate.
  for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
    const ctrl = autopilotStep(state);
    let events = stepWorld(state, STEP, ctrl);
    events |= updateScan(state, ctrl, STEP);
    if (events & (EVENT_WIN | EVENT_LOSE)) break;
  }
  if (state.outcome === 'won') return { screen: SCREEN_WON };
  if (state.outcome === 'lost') return { screen: SCREEN_LOST };
  return { screen: SCREEN_PLAY };
}

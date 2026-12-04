// KESTREL Deep Survey — boot and the one loop. Input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, play, paused, won and lost.
//
// ?seed=N fixes the star system. ?shot=title|play|discovery|victory|cover (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_DAY, EVENT_DOCK, EVENT_HIT, EVENT_LOSE, EVENT_SCAN_DONE, EVENT_WIN,
  bodyPosition, cometPosition, createWorld, gatePosition, resetWorld, stationPosition,
  stepWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MAP, ACTION_PAUSE, createInput } from './input.js';
import { autopilotControl } from './ship.js';
import { nextTarget, scannableNow, updateScan } from './scan.js';
import { createAudio } from './audio.js';
import {
  SCREEN_LOST, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const info = { mapOpen: false, scannable: null, scanButton: null };

function runShot(name) {
  const scene = stageShot(name, state, createRandom(seed));
  if (scene.screen !== SCREEN_TITLE) renderer.snapCamera(state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, info);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Read-only handle for play-testing from the console (state inspection only).
  window.__kestrel = {
    state,
    screen: () => screen,
    info,
    toScreen: (x, y) => renderer.toScreen(x, y),
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(state, createRandom(seed));
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Survey five worlds, then reach the jump gate.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_LOST;
    if (won) audio.win();
    else audio.lose();
    announce(won ? 'System charted. You win.' : `Mission lost. ${state.outcomeReason}`);
  }

  function clickTarget(click) {
    // The scan button, when it is drawn, eats the click.
    const b = info.scanButton;
    if (b && click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      return 'scan';
    }
    if (screen !== SCREEN_PLAY) return null;
    const wp = renderer.screenToWorld(click.x, click.y);
    const candidates = [];
    for (const world of state.worlds) {
      const p = bodyPosition(world, state.time);
      candidates.push({ id: world.id, d: Math.hypot(wp.x - p.x, wp.y - p.y) - world.radius });
    }
    const sp = stationPosition(state);
    candidates.push({ id: 'station', d: Math.hypot(wp.x - sp.x, wp.y - sp.y) - 18 });
    const gp = gatePosition(state);
    candidates.push({ id: 'gate', d: Math.hypot(wp.x - gp.x, wp.y - gp.y) - 34 });
    const cp = cometPosition(state);
    candidates.push({ id: 'comet', d: Math.hypot(wp.x - cp.x, wp.y - cp.y) - 12 });
    candidates.sort((a, b) => a.d - b.d);
    const best = candidates[0];
    if (best && best.d < (info.mapOpen ? 120 : 60)) return best.id;
    return 'clear';
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_WON || screen === SCREEN_LOST) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_MAP && screen === SCREEN_PLAY) {
      info.mapOpen = !info.mapOpen;
    }
    for (const click of input.consumeClicks()) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        startGame();
        continue;
      }
      if (screen === SCREEN_WON || screen === SCREEN_LOST) {
        startGame();
        continue;
      }
      const hit = clickTarget(click);
      if (hit === 'scan') {
        // The scan button toggles a held scan: one click scans, another cancels it.
        scanToggle = !scanToggle;
      } else if (hit === 'clear') {
        state.ship.autopilot = false;
        state.ship.targetId = null;
      } else if (hit) {
        state.ship.autopilot = true;
        state.ship.targetId = hit;
      }
    }
  }

  let scanToggle = false;

  function step() {
    if (screen === SCREEN_TITLE) {
      stepWorld(state, STEP, { ix: 0, iy: 0, scan: false });
      return;
    }
    const keys = input.thrustVector();
    let ix = keys.ix;
    let iy = keys.iy;
    if (state.ship.autopilot && state.ship.targetId && (ix === 0 && iy === 0)) {
      const ctrl = autopilotControl(state, state.ship.targetId);
      if (ctrl.arrived) {
        state.ship.autopilot = false;
        state.ship.targetId = null;
      } else {
        ix = ctrl.ix;
        iy = ctrl.iy;
      }
    } else if (ix !== 0 || iy !== 0) {
      state.ship.autopilot = false;
      state.ship.targetId = null;
    }
    const scan = input.scanHeld() || scanToggle;
    let events = stepWorld(state, STEP, { ix, iy, scan });
    events |= updateScan(state, { scan }, STEP);
    if (!state.scan) scanToggle = false;
    if (events & EVENT_SCAN_DONE) audio.discovery();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_DAY) {
      // A new day dawns; nothing to announce.
    }
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_LOSE) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    info.scannable = screen === SCREEN_PLAY ? scannableNow(state) : null;
    renderer.draw(state, screen, info);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && (screen === SCREEN_WON || screen === SCREEN_LOST)) startGame();
  });

  announce('Kestrel Deep Survey. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

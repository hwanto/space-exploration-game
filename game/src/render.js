// KESTREL Deep Survey — everything the player sees. One job: paint the game state onto
// the canvas — space, worlds, ship, HUD, log, minimap and the title/end screens — from
// procedural drawing only (no image files, no network).
import { GATE, MISSION_DAYS, SURVEYS_TO_WIN } from './config.js';
import { drawMinimap } from './map.js';
import { bodyPosition, cometPosition, gatePosition, stationPosition, targetPosition } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WON = 'won';
export const SCREEN_LOST = 'lost';

const W = 1280;
const H = 720;

function hash2(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, r, width) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = width;
  ctx.stroke();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0, zoom: 1, tx: 1 };

  function toScreen(wx, wy) {
    return { x: (wx - cam.x) * cam.zoom + W / 2, y: (wy - cam.y) * cam.zoom + H / 2 };
  }

  function screenToWorld(sx, sy) {
    return { x: (sx - W / 2) / cam.zoom + cam.x, y: (sy - H / 2) / cam.zoom + cam.y };
  }

  /** Point the camera at the ship at once (for staged screenshots, no lerp wait). */
  function snapCamera(state) {
    cam.x = state.ship.x;
    cam.y = state.ship.y;
    cam.zoom = 1;
    cam.tx = 1;
  }

  function drawStarfield() {
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, W, H);
    for (const layer of [0.25, 0.55]) {
      const ox = cam.x * layer * cam.zoom;
      const oy = cam.y * layer * cam.zoom;
      const size = 320;
      const x0 = Math.floor(ox / size) - 1;
      const y0 = Math.floor(oy / size) - 1;
      for (let ty = y0; ty < y0 + Math.ceil(H / size) + 2; ty += 1) {
        for (let tx = x0; tx < x0 + Math.ceil(W / size) + 2; tx += 1) {
          const n = 5;
          for (let i = 0; i < n; i += 1) {
            const h = hash2(tx, ty, i + Math.round(layer * 100));
            if (h < 0.2) continue;
            const sx = tx * size + hash2(tx, ty, i + 7) * size - ox;
            const sy = ty * size + hash2(tx, ty, i + 13) * size - oy;
            const bright = 0.45 + hash2(tx, ty, i + 21) * 0.55;
            ctx.fillStyle = `rgba(255,255,255,${bright * (layer === 0.25 ? 0.6 : 1)})`;
            const r = layer === 0.25 ? 1.2 : 1.8;
            ctx.fillRect(sx, sy, r, r);
          }
        }
      }
    }
  }

  function drawNebulae(state) {
    for (const n of state.nebulae) {
      const p = toScreen(n.x, n.y);
      const r = n.radius * cam.zoom;
      if (p.x < -r || p.x > W + r || p.y < -r || p.y > H + r) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, n.hue + '88');
      g.addColorStop(1, n.hue + '00');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
  }

  function drawWorld(state, world) {
    const bp = bodyPosition(world, state.time);
    const p = toScreen(bp.x, bp.y);
    const r = Math.max(3, world.radius * cam.zoom);
    if (p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80) return;
    // Orbit guide.
    ctx.strokeStyle = 'rgba(140,170,220,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(W / 2 - cam.x * cam.zoom, H / 2 - cam.y * cam.zoom, world.orbit * cam.zoom, 0, Math.PI * 2);
    ctx.stroke();
    // Body.
    ctx.fillStyle = world.color;
    circle(ctx, p.x, p.y, r);
    ctx.fillStyle = world.dark;
    if (world.kind === 'gas') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.clip();
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? world.dark : world.accent;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(p.x - r, p.y + (i * r) / 2.4 - r * 0.12, r * 2, r * 0.24);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    } else if (world.kind === 'ocean') {
      ctx.strokeStyle = world.accent;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.6, 0.4, 2.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.75, 3.4, 5.2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (world.kind === 'ice' || world.kind === 'rock' || world.kind === 'dwarf') {
      ctx.fillStyle = world.dark;
      const n = world.kind === 'dwarf' ? 5 : 3;
      for (let i = 0; i < n; i += 1) {
        const a = hash2(world.orbit, i, 3) * Math.PI * 2;
        const d = hash2(world.orbit, i, 5) * r * 0.5;
        circle(ctx, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, Math.max(1, r * 0.16));
      }
    } else if (world.kind === 'derelict') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(state.time * 0.05);
      ctx.fillStyle = world.color;
      ctx.fillRect(-r * 1.4, -r * 0.3, r * 2.8, r * 0.6);
      ctx.fillStyle = world.accent;
      ctx.fillRect(-r * 0.4, -r * 0.7, r * 0.5, r * 0.4);
      ctx.restore();
    } else if (world.kind === 'anomaly') {
      const pulse = 1 + Math.sin(state.time * 2.4) * 0.25;
      ctx.strokeStyle = world.accent;
      ctx.globalAlpha = 0.8;
      ring(ctx, p.x, p.y, r * pulse * 1.7, 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      circle(ctx, p.x, p.y, Math.max(2, r * 0.3));
    }
    // Atmosphere rim.
    ctx.strokeStyle = world.accent;
    ctx.globalAlpha = 0.45;
    ring(ctx, p.x, p.y, r + 1, 1.5);
    ctx.globalAlpha = 1;
    // Label.
    if (cam.zoom > 0.45) {
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = world.scanned ? '#8fe388' : '#ffd76a';
      ctx.fillText(world.name, p.x, p.y - r - 8);
      ctx.font = '11px "Courier New", monospace';
      ctx.fillStyle = 'rgba(220,230,245,0.75)';
      ctx.fillText(world.scanned ? 'SURVEYED' : `DATA ${world.data}`, p.x, p.y + r + 16);
    }
  }

  function drawShip(state) {
    const p = toScreen(state.ship.x, state.ship.y);
    const ship = state.ship;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake * 6, (Math.random() - 0.5) * state.shake * 6);
    }
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 10 + Math.random() * 10;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe1a8';
      ctx.beginPath();
      ctx.moveTo(-12, -3);
      ctx.lineTo(-12 - flick * 0.6, 0);
      ctx.lineTo(-12, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#dfe8f5';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e74079';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (ship.invuln > 0 && Math.floor(state.time * 8) % 2 === 0) {
      ctx.strokeStyle = 'rgba(127,212,255,0.8)';
      ring(ctx, p.x, p.y, 20, 2);
    }
  }

  function drawScan(state) {
    if (!state.scan) return;
    const p = toScreen(state.scan.x, state.scan.y);
    const frac = state.scan.progress;
    ctx.strokeStyle = '#7fd4ff';
    ring(ctx, p.x, p.y, 30 + frac * 46, 2);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 58, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7fd4ff';
    ctx.fillText(`SCANNING ${Math.floor(frac * 100)}%`, p.x, p.y - 66);
  }

  function drawGateAndStation(state) {
    const g = toScreen(gatePosition(state).x, gatePosition(state).y);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(state.time * 0.15);
    ctx.strokeStyle = state.scannedCount >= SURVEYS_TO_WIN ? '#8fe388' : '#5a6a85';
    ctx.lineWidth = 4;
    ring(ctx, 0, 0, GATE.radius * cam.zoom, 4);
    ctx.strokeStyle = 'rgba(143,227,136,0.5)';
    ring(ctx, 0, 0, (GATE.radius + 10) * cam.zoom, 1.5);
    ctx.restore();
    if (cam.zoom > 0.45) {
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = state.scannedCount >= SURVEYS_TO_WIN ? '#8fe388' : '#9fb2cc';
      ctx.fillText('JUMP GATE', g.x, g.y - GATE.radius * cam.zoom - 10);
    }
    const s = toScreen(stationPosition(state).x, stationPosition(state).y);
    ctx.fillStyle = '#c8a24a';
    ctx.fillRect(s.x - 14 * cam.zoom, s.y - 4 * cam.zoom, 28 * cam.zoom, 8 * cam.zoom);
    ctx.fillStyle = '#e8ecf5';
    ctx.fillRect(s.x - 4 * cam.zoom, s.y - 10 * cam.zoom, 8 * cam.zoom, 20 * cam.zoom);
    if (Math.floor(state.time * 1.5) % 2 === 0) {
      ctx.fillStyle = '#ff5a5a';
      circle(ctx, s.x + 16 * cam.zoom, s.y - 8 * cam.zoom, 2.5);
    }
    if (cam.zoom > 0.45) {
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd76a';
      ctx.fillText('WAYSTATION K-9', s.x, s.y - 18);
      ctx.font = '11px "Courier New", monospace';
      ctx.fillStyle = 'rgba(220,230,245,0.75)';
      ctx.fillText('DOCK TO REFUEL', s.x, s.y + 28);
    }
  }

  function drawComet(state) {
    const cp = cometPosition(state);
    const p = toScreen(cp.x, cp.y);
    const tail = 60 * cam.zoom;
    const a = Math.atan2(-Math.sin((state.time / state.cometPeriod) * Math.PI * 2), -Math.cos((state.time / state.cometPeriod) * Math.PI * 2));
    const grad = ctx.createLinearGradient(p.x, p.y, p.x - Math.cos(a) * tail, p.y - Math.sin(a) * tail);
    grad.addColorStop(0, 'rgba(191,232,255,0.9)');
    grad.addColorStop(1, 'rgba(191,232,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - Math.cos(a) * tail, p.y - Math.sin(a) * tail);
    ctx.stroke();
    ctx.fillStyle = '#eaf7ff';
    circle(ctx, p.x, p.y, Math.max(3, 6 * cam.zoom));
    if (cam.zoom > 0.45 && !state.cometScanned) {
      ctx.font = 'bold 12px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#bfe8ff';
      ctx.fillText('COMET ILYA', p.x, p.y - 16);
    }
  }

  function bar(x, y, w, h, frac, color, label, value) {
    ctx.fillStyle = 'rgba(10,14,28,0.8)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, (w - 2) * Math.max(0, Math.min(1, frac)), h - 2);
    ctx.strokeStyle = 'rgba(160,180,210,0.5)';
    ctx.strokeRect(x, y, w, h);
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8ecf5';
    ctx.fillText(label, x, y - 6);
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w, y - 6);
  }

  function drawHud(state, info) {
    ctx.textAlign = 'left';
    // Top-left: resources.
    bar(16, 34, 220, 12, state.ship.fuel / 100, state.ship.fuel < 25 ? '#ff5a5a' : '#ffb347', 'FUEL', `${Math.ceil(state.ship.fuel)}`);
    bar(16, 66, 220, 12, state.ship.hull / 100, state.ship.hull < 30 ? '#ff5a5a' : '#8fe388', 'HULL', `${Math.ceil(state.ship.hull)}`);
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillStyle = '#e8ecf5';
    ctx.fillText(`DATA ${state.data}`, 16, 102);
    ctx.fillText(`DAY ${state.day}/${MISSION_DAYS}`, 140, 102);
    ctx.font = '13px "Courier New", monospace';
    ctx.fillStyle = '#ffd76a';
    const goal = state.scannedCount >= SURVEYS_TO_WIN
      ? 'SURVEY DONE — FLY TO THE JUMP GATE'
      : `SURVEY ${state.scannedCount}/${SURVEYS_TO_WIN} WORLDS, THEN REACH THE GATE`;
    ctx.fillText(goal, 16, 124);
    if (state.ship.fuel < 25 && Math.floor(state.time * 3) % 2 === 0) {
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.fillStyle = '#ff5a5a';
      ctx.fillText('! LOW FUEL — DOCK AT K-9 OR SCOOP GOLIATH !', 300, 46);
    }
    // Top-right: the log of what was found.
    const lw = 380;
    const lx = W - lw - 16;
    ctx.fillStyle = 'rgba(6,10,22,0.82)';
    ctx.fillRect(lx, 16, lw, 200);
    ctx.strokeStyle = 'rgba(140,170,220,0.35)';
    ctx.strokeRect(lx, 16, lw, 200);
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText('SURVEY LOG', lx + 10, 36);
    ctx.font = '12px "Courier New", monospace';
    const entries = state.log.slice(-3);
    let ly = 56;
    for (const entry of entries) {
      ctx.fillStyle = 'rgba(220,230,245,0.55)';
      ctx.fillText(`DAY ${entry.day}`, lx + 10, ly);
      ctx.fillStyle = '#e8ecf5';
      const lines = wrapText(ctx, entry.text, lw - 78);
      for (const line of lines.slice(0, 3)) {
        ctx.fillText(line, lx + 66, ly);
        ly += 14;
      }
      ly += 3;
    }
    if (entries.length === 0) {
      ctx.fillStyle = 'rgba(220,230,245,0.6)';
      ctx.fillText('Nothing found yet. Fly to a world and scan it.', lx + 10, 56);
    }
    // Banner (kept clear of the log panel, which ends at y=216).
    if (state.banner) {
      ctx.fillStyle = 'rgba(6,10,22,0.85)';
      const bw = 640;
      ctx.fillRect((W - bw) / 2, 240, bw, 76);
      ctx.strokeStyle = '#ffd76a';
      ctx.strokeRect((W - bw) / 2, 240, bw, 76);
      ctx.font = 'bold 20px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(state.banner.text, W / 2, 268);
      ctx.font = '13px "Courier New", monospace';
      ctx.fillStyle = '#e8ecf5';
      const sub = wrapText(ctx, state.banner.sub, bw - 30);
      if (sub[0]) ctx.fillText(sub[0], W / 2, 290);
      if (sub[1]) ctx.fillText(sub[1], W / 2, 308);
      ctx.textAlign = 'left';
    }
    // Autopilot target line.
    if (state.ship.autopilot && state.ship.targetId) {
      const t = targetPosition(state, state.ship.targetId);
      if (t) {
        const a = toScreen(state.ship.x, state.ship.y);
        const b = toScreen(t.x, t.y);
        ctx.strokeStyle = 'rgba(127,212,255,0.6)';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = 'bold 12px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#7fd4ff';
        ctx.fillText('AUTOPILOT', b.x, b.y - 14);
        ctx.textAlign = 'left';
      }
    }
    // Scan button, bottom-right, when a scan is possible.
    if (info.scannable) {
      const bw = 170;
      const bh = 46;
      const bx = W - bw - 16;
      const by = H - bh - 16;
      ctx.fillStyle = '#123f66';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#7fd4ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.font = 'bold 17px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#bfe8ff';
      ctx.fillText(state.scan ? 'SCANNING…' : '[E] SCAN', bx + bw / 2, by + 29);
      ctx.textAlign = 'left';
      info.scanButton = { x: bx, y: by, w: bw, h: bh };
    } else {
      info.scanButton = null;
    }
    // Controls hint.
    ctx.font = '12px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(220,230,245,0.65)';
    ctx.fillText('WASD / arrows thrust · click a world to autopilot · E scan · M star map · P pause', 240, H - 22);
    drawMinimap(ctx, state, H);
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(3,5,12,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 58px "Courier New", monospace';
    ctx.fillStyle = accent;
    ctx.fillText(title, W / 2, 250);
    ctx.font = '16px "Courier New", monospace';
    ctx.fillStyle = '#e8ecf5';
    let y = 300;
    for (const line of lines) {
      const wrapped = wrapText(ctx, line, 760);
      for (const part of wrapped) {
        ctx.fillText(part, W / 2, y);
        y += 24;
      }
      y += 8;
    }
    return y;
  }

  function draw(state, screen, info) {
    const targetZoom = info.mapOpen ? 0.3 : 1;
    cam.tx = targetZoom;
    cam.zoom += (cam.tx - cam.zoom) * 0.08;
    const cx = state.ship.x;
    const cy = state.ship.y;
    cam.x += (cx - cam.x) * 0.12;
    cam.y += (cy - cam.y) * 0.12;
    if (screen === SCREEN_TITLE) {
      cam.x = 0;
      cam.y = 0;
      cam.zoom = 0.55;
    }
    drawStarfield();
    drawNebulae(state);
    for (const world of state.worlds) drawWorld(state, world);
    drawGateAndStation(state);
    drawComet(state);
    for (const rock of state.asteroids) {
      const rp = { x: Math.cos(rock.angle + rock.angularSpeed * state.time) * rock.orbit, y: Math.sin(rock.angle + rock.angularSpeed * state.time) * rock.orbit };
      const p = toScreen(rp.x, rp.y);
      if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) continue;
      ctx.fillStyle = '#6a6258';
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + rock.seed;
        const rr = rock.radius * cam.zoom * (0.75 + hash2(rock.seed, i, 1) * 0.5);
        const px = p.x + Math.cos(a) * rr;
        const py = p.y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    for (const p of state.particles) {
      const s = toScreen(p.x, p.y);
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    drawShip(state);
    drawScan(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, info);
      if (info.mapOpen) {
        ctx.font = 'bold 15px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#7fd4ff';
        ctx.fillText('STAR MAP — CLICK A WORLD TO FLY THERE · M TO CLOSE', W / 2, 40);
      }
    }
    if (screen === SCREEN_TITLE) {
      const y = overlay('KESTREL', [
        'DEEP SURVEY — a survey run through the unmapped Rook System.',
        `Survey ${SURVEYS_TO_WIN} worlds, then fly home through the jump gate. Fuel is finite:`,
        'dock at Waystation K-9, or scoop hydrogen from the gas giant Goliath.',
        'WASD / arrows thrust · click a world to autopilot · E scan · M star map · P pause',
      ], '#ffd76a');
      ctx.font = 'bold 18px "Courier New", monospace';
      ctx.fillStyle = '#8fe388';
      ctx.fillText('CLICK OR PRESS ENTER TO LAUNCH', W / 2, y + 30);
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or Enter to keep flying.'], '#7fd4ff');
    } else if (screen === SCREEN_WON) {
      const y = overlay('SYSTEM CHARTED', [
        state.outcomeReason,
        `Worlds surveyed: ${state.scannedCount} · Data: ${state.data} · Day ${state.day} of ${MISSION_DAYS} · Fuel left: ${Math.ceil(state.ship.fuel)}`,
        'The Kestrel jumps home with a full survey log. Press R or Enter to fly again.',
      ], '#8fe388');
      void y;
    } else if (screen === SCREEN_LOST) {
      const y = overlay('MISSION LOST', [
        state.outcomeReason,
        `Worlds surveyed: ${state.scannedCount} · Data: ${state.data} · Day ${state.day} of ${MISSION_DAYS}`,
        'Press R or Enter to try again.',
      ], '#ff5a5a');
      void y;
    }
  }

  return { draw, toScreen, screenToWorld, snapCamera };
}

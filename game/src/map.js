// KESTREL Deep Survey — the minimap. One job: draw the whole Rook System small in the
// corner, with the ship, the worlds, the gate, the station and the comet.
import { SURVEYS_TO_WIN, SYSTEM_RADIUS } from './config.js';
import { bodyPosition, cometPosition, gatePosition, stationPosition } from './world.js';

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, r, w) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = w;
  ctx.stroke();
}

export function drawMinimap(ctx, state, H) {
  const mw = 210;
  const mh = 150;
  const mx = 16;
  const my = H - mh - 16;
  const scale = mw / (SYSTEM_RADIUS * 2 + 200);
  ctx.fillStyle = 'rgba(6,10,22,0.82)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(140,170,220,0.35)';
  ctx.strokeRect(mx, my, mw, mh);
  const cx = mx + mw / 2;
  const cy = my + mh / 2;
  ctx.fillStyle = '#ffe9a8';
  circle(ctx, cx, cy, 4);
  for (const world of state.worlds) {
    const p = bodyPosition(world, state.time);
    ctx.fillStyle = world.scanned ? '#8fe388' : '#ffd76a';
    circle(ctx, cx + p.x * scale, cy + p.y * scale, world.scanned ? 3 : 3.5);
  }
  const g = gatePosition(state);
  ctx.strokeStyle = state.scannedCount >= SURVEYS_TO_WIN ? '#8fe388' : '#5a6a85';
  ring(ctx, cx + g.x * scale, cy + g.y * scale, 5, 1.5);
  const s = stationPosition(state);
  ctx.fillStyle = '#c8a24a';
  ctx.fillRect(cx + s.x * scale - 2, cy + s.y * scale - 2, 4, 4);
  const c = cometPosition(state);
  ctx.fillStyle = '#bfe8ff';
  circle(ctx, cx + c.x * scale, cy + c.y * scale, 2.5);
  ctx.fillStyle = '#ffffff';
  const sx = cx + state.ship.x * scale;
  const sy = cy + state.ship.y * scale;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.ship.angle);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = '11px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(220,230,245,0.8)';
  ctx.fillText('ROOK SYSTEM', mx + 6, my + 14);
}

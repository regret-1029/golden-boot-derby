// render.js — canvas drawing for Golden Boot Derby.
// Everything is drawn from the match state: striped pitch, chalk lines,
// goals with nets, a dotted crowd, numbered kits, the ball, the scoreboard
// clock, the event log, and the title / goal / full-time screens.

import { FIELD_W, FIELD_H, GOAL_TOP, GOAL_BOTTOM, GOAL_DEPTH } from './simulation.mjs';
import { hash2 } from './random.mjs';

export const CANVAS_W = 1280;
export const CANVAS_H = 800;
export const PITCH_X = 140;
export const PITCH_Y = 90;

const TEAM_COLOR = { blue: '#2563eb', red: '#dc2626' };
const TEAM_DARK = { blue: '#1e40af', red: '#991b1b' };
const TEAM_TRIM = { blue: '#bfdbfe', red: '#fecaca' };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx) {
  // Stands ring the pitch; the crowd is a fixed hash pattern, so it never shimmers.
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const palette = ['#f8fafc', '#fde68a', '#fca5a5', '#93c5fd', '#86efac', '#f0abfc', '#fdba74'];
  for (let y = 8; y < CANVAS_H - 8; y += 11) {
    for (let x = 8; x < CANVAS_W - 8; x += 11) {
      if (x > PITCH_X - 26 && x < PITCH_X + FIELD_W + 26 && y > PITCH_Y - 26 && y < PITCH_Y + FIELD_H + 26) continue;
      const h = hash2(x, y);
      if (h < 0.45) continue;
      ctx.fillStyle = palette[Math.floor(h * palette.length) % palette.length];
      ctx.beginPath();
      ctx.arc(x + 3, y + 3, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Advertising board between the stands and the pitch (bottom only;
  // the top strip stays clear for the scoreboard and its stats line).
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(PITCH_X - 18, PITCH_Y + FIELD_H + 8, FIELD_W + 36, 10);
  ctx.fillStyle = '#166534';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BLUE ATTACKS RIGHT  •  RED ATTACKS LEFT', PITCH_X + FIELD_W / 2, PITCH_Y + FIELD_H + 13);
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#22a355' : '#1d8f49';
    ctx.fillRect(PITCH_X + i * (FIELD_W / 10), PITCH_Y, FIELD_W / 10, FIELD_H);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  const L = (x, y, w, h) => ctx.strokeRect(PITCH_X + x, PITCH_Y + y, w, h);
  L(0, 0, FIELD_W, FIELD_H); // boundary
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH_X + FIELD_W / 2, PITCH_Y);
  ctx.lineTo(PITCH_X + FIELD_W / 2, PITCH_Y + FIELD_H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_X + FIELD_W / 2, PITCH_Y + FIELD_H / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(PITCH_X + FIELD_W / 2, PITCH_Y + FIELD_H / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, corner arcs — both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : FIELD_W;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(PITCH_X + Math.min(x0, x0 + dir * 150), PITCH_Y + 110, 150, FIELD_H - 220);
    ctx.strokeRect(PITCH_X + Math.min(x0, x0 + dir * 62), PITCH_Y + 205, 62, FIELD_H - 410);
    ctx.beginPath();
    ctx.arc(PITCH_X + x0, PITCH_Y + (side === 0 ? 0 : 0), 0, 0, 0); // no-op keep
    ctx.stroke();
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(PITCH_X + x0 + dir * 105, PITCH_Y + FIELD_H / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [0, FIELD_H]) {
      ctx.beginPath();
      ctx.arc(PITCH_X + x0, PITCH_Y + cy, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoal(ctx, side) {
  // side 0 = left (Blue's goal), 1 = right (Red's goal).
  const gx = side === 0 ? PITCH_X - GOAL_DEPTH : PITCH_X + FIELD_W;
  const gy = PITCH_Y + GOAL_TOP;
  const gh = GOAL_BOTTOM - GOAL_TOP;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(gx, gy, GOAL_DEPTH, gh);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(gx + (GOAL_DEPTH / 5) * i, gy);
    ctx.lineTo(gx + (GOAL_DEPTH / 5) * i, gy + gh);
    ctx.stroke();
  }
  for (let i = 1; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(gx, gy + (gh / 7) * i);
    ctx.lineTo(gx + GOAL_DEPTH, gy + (gh / 7) * i);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 5;
  const px = side === 0 ? PITCH_X : PITCH_X + FIELD_W;
  ctx.beginPath();
  ctx.moveTo(px, gy);
  ctx.lineTo(px, gy + gh);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(px, gy, 5, 0, Math.PI * 2);
  ctx.arc(px, gy + gh, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx, match) {
  const bx = PITCH_X + match.ball.x;
  const by = PITCH_Y + match.ball.y;
  const speed = Math.hypot(match.ball.vx, match.ball.vy);
  // Shadow, then the ball; a fast ball stretches a little along its travel.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(bx + 3, by + 6, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(bx, by);
  if (speed > 60) ctx.rotate(Math.atan2(match.ball.vy, match.ball.vx));
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(0, 0, 9 + Math.min(4, speed / 220), 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, match, p) {
  const x = PITCH_X + p.x;
  const y = PITCH_Y + p.y;
  const controlled = p.id === match.controlledId;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 11, 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Gold ring marks the player you control.
  if (controlled) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y, 19, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Kit: circle with trim, shirt number, and a facing tick.
  ctx.fillStyle = TEAM_COLOR[p.team];
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = TEAM_TRIM[p.team];
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), x, y + 0.5);
  ctx.strokeStyle = TEAM_DARK[p.team];
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(p.face) * 14, y + Math.sin(p.face) * 14);
  ctx.lineTo(x + Math.cos(p.face) * 19, y + Math.sin(p.face) * 19);
  ctx.stroke();
  // Stamina bar under sprinting players.
  if (p.sprinting) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 11, y + 17, 22, 3.5);
    ctx.fillStyle = p.stamina > 30 ? '#4ade80' : '#f87171';
    ctx.fillRect(x - 11, y + 17, 22 * (p.stamina / 100), 3.5);
  }
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function drawScoreboard(ctx, match) {
  const cx = CANVAS_W / 2;
  ctx.fillStyle = 'rgba(10,20,14,0.82)';
  roundRect(ctx, cx - 190, 14, 380, 68, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#60a5fa';
  ctx.fillText('BLUE', cx - 128, 26);
  ctx.fillStyle = '#f87171';
  ctx.fillText('RED', cx + 128, 26);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`${match.scoreBlue} – ${match.scoreRed}`, cx, 26);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = match.goldenGoal ? '#fbbf24' : '#e2e8f0';
  ctx.fillText(match.goldenGoal ? 'GOLDEN GOAL' : formatClock(match.timeLeft), cx, 50);
  // Match stats live inside the board, clear of the pitch and the stands.
  ctx.font = '12px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(
    `Shots ${match.stats.shotsBlue}–${match.stats.shotsRed}   Passes ${match.stats.passesBlue}–${match.stats.passesRed}   Saves ${match.stats.savesBlue}–${match.stats.savesRed}`,
    cx,
    72,
  );
}

function drawEventLog(ctx, match) {
  // Bottom-left inside the pitch, clear of the advertising board.
  const baseY = PITCH_Y + FIELD_H - 96;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '13px sans-serif';
  match.log.slice(-4).forEach((line, i) => {
    ctx.fillStyle = `rgba(0,0,0,${0.45 - i * 0.06})`;
    const w = ctx.measureText(line).width + 16;
    roundRect(ctx, PITCH_X + 12, baseY + i * 22, w, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(line, PITCH_X + 20, baseY + 9 + i * 22);
  });
}

function drawBanner(ctx, match) {
  if (!match.banner) return;
  const cx = CANVAS_W / 2;
  const cy = 330;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.font = 'bold 44px sans-serif';
  const bw = ctx.measureText(match.banner).width + 90;
  roundRect(ctx, cx - bw / 2, cy - 42, bw, 84, 14);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(match.banner, cx, cy);
  ctx.restore();
}

function overlayPanel(ctx, lines, accent) {
  const cx = CANVAS_W / 2;
  ctx.fillStyle = 'rgba(4,12,8,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = 'rgba(10,25,16,0.92)';
  roundRect(ctx, cx - 330, 150, 660, 470, 18);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let y = 205;
  for (const line of lines) {
    ctx.fillStyle = line.color || '#f1f5f9';
    ctx.font = line.font || '18px sans-serif';
    ctx.fillText(line.text, cx, y);
    y += line.gap || 34;
  }
}

export function drawTitle(ctx) {
  overlayPanel(
    ctx,
    [
      { text: '⚽  GOLDEN BOOT DERBY', font: 'bold 46px sans-serif', color: '#fbbf24', gap: 58 },
      { text: 'Five-a-side arcade soccer — Blue (you) vs Red (AI)', font: '18px sans-serif', gap: 30 },
      { text: '2:00 on the clock. Most goals wins. Tied at full time?', font: '18px sans-serif', gap: 30 },
      { text: 'Golden goal — the next goal takes the derby.', font: 'bold 18px sans-serif', color: '#fde68a', gap: 44 },
      { text: 'Move  WASD / Arrows      Sprint  Shift      Shoot  Space', font: '16px sans-serif', gap: 28 },
      { text: 'Pass  X or Click toward cursor      Pause  P      Sound  M', font: '16px sans-serif', gap: 28 },
      { text: 'Restart  R', font: '16px sans-serif', gap: 46 },
      { text: '—  Press ENTER to kick off  —', font: 'bold 20px sans-serif', color: '#4ade80', gap: 30 },
    ],
    '#fbbf24',
  );
}

export function drawFullTime(ctx, match) {
  const blueWon = match.scoreBlue > match.scoreRed;
  const title = blueWon ? '🏆  BLUE WINS THE DERBY!' : '🏆  RED WINS THE DERBY!';
  overlayPanel(
    ctx,
    [
      { text: 'FULL TIME', font: 'bold 30px sans-serif', color: '#94a3b8', gap: 48 },
      { text: title, font: 'bold 38px sans-serif', color: blueWon ? '#60a5fa' : '#f87171', gap: 52 },
      { text: `BLUE  ${match.scoreBlue}  –  ${match.scoreRed}  RED`, font: 'bold 34px sans-serif', gap: 46 },
      {
        text: `Shots ${match.stats.shotsBlue}–${match.stats.shotsRed}    Passes ${match.stats.passesBlue}–${match.stats.passesRed}    Saves ${match.stats.savesBlue}–${match.stats.savesRed}`,
        font: '17px sans-serif',
        gap: 40,
      },
      { text: match.goldenGoal ? 'Decided by golden goal.' : 'Won inside the 2:00.', font: '16px sans-serif', color: '#cbd5e1', gap: 44 },
      { text: '—  Press R to play again  —', font: 'bold 19px sans-serif', color: '#4ade80', gap: 30 },
    ],
    blueWon ? '#60a5fa' : '#f87171',
  );
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED — press P to resume', CANVAS_W / 2, CANVAS_H / 2);
}

export function render(ctx, match, screen) {
  drawCrowd(ctx);
  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
  // Depth sort: players and ball by y so the nearer one draws on top.
  const drawables = [...match.players.map((p) => ({ y: p.y, draw: () => drawPlayer(ctx, match, p) }))];
  drawables.push({ y: match.ball.y, draw: () => drawBall(ctx, match) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawScoreboard(ctx, match);
  drawEventLog(ctx, match);
  drawBanner(ctx, match);
  if (screen === 'title') drawTitle(ctx);
  else if (screen === 'end') drawFullTime(ctx, match);
  else if (screen === 'paused') drawPaused(ctx);
}

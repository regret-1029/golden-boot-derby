// simulation.mjs — pure match logic for Golden Boot Derby.
// No browser APIs here: main.ts replays scripted matches in Node with this
// exact module, and the browser loop steps the same code at 60 Hz.
// Blue (you) attacks right, Red (AI) attacks left. 2:00 on the clock; a tie
// at full time goes to golden goal — next goal wins the derby.

import { mulberry32, range } from './random.mjs';

export const FIELD_W = 1000;
export const FIELD_H = 620;
export const GOAL_TOP = 235;
export const GOAL_BOTTOM = 385;
export const GOAL_DEPTH = 36;
export const MATCH_SECONDS = 120;
export const TICKS_PER_SECOND = 60;
export const SHOT_SPEED_MIN = 660;
export const SHOT_SPEED_MAX = 700;
export const TRAP_SPEED_LIMIT = 520;
export const AI_SHOOT_RANGE = 250;
export const PLAYER_SHOOT_RANGE = 235;
export const GOAL_BANNER_TICKS = 90;

const BASE_SPEED = 178;
const SPRINT_SPEED = 252;
const DRIBBLE_FACTOR = 0.88;
const PASS_SPEED = 430;
const BALL_FRICTION = 0.985;
const TRAP_RADIUS = 17;
const KEEPER_CATCH_RADIUS = 19;
const PLAYER_RADIUS = 13;
// How far ahead of its owner's boots the ball rides while dribbling.
const BALL_DRIBBLE_OFFSET = 16;
// How far a keeper steps off the line when the loose ball comes close.
const KEEPER_STEP_OUT = 26;

// Home spots: GK, DF, DF, FW, FW — Blue attacks right, Red is mirrored.
const BLUE_SPOTS = [
  { role: 'GK', x: 42, y: 310 },
  { role: 'DF', x: 275, y: 175 },
  { role: 'DF', x: 275, y: 445 },
  { role: 'FW', x: 505, y: 205 },
  { role: 'FW', x: 505, y: 415 },
];

function makePlayer(team, index, spot) {
  return {
    id: team === 'blue' ? index : 5 + index,
    team,
    role: spot.role,
    num: index + 1,
    x: spot.x,
    y: spot.y,
    homeX: spot.x,
    homeY: spot.y,
    vx: 0,
    vy: 0,
    face: team === 'blue' ? 0 : Math.PI,
    stamina: 100,
    sprinting: false,
  };
}

export function createMatch(seed) {
  const rng = mulberry32(seed);
  const players = [];
  for (let i = 0; i < 5; i++) {
    const b = BLUE_SPOTS[i];
    players.push(makePlayer('blue', i, b));
    players.push(makePlayer('red', i, { role: b.role, x: FIELD_W - b.x, y: b.y }));
  }
  const match = {
    seed,
    rng,
    tick: 0,
    phase: 'kickoff', // kickoff | play | goal | end
    timeLeft: MATCH_SECONDS,
    goldenGoal: false,
    scoreBlue: 0,
    scoreRed: 0,
    ball: { x: FIELD_W / 2, y: FIELD_H / 2, vx: 0, vy: 0, owner: null },
    players,
    controlledId: 3, // blue FW #4 starts on the ball
    kickoffTeam: 'blue',
    banner: '',
    bannerTicks: 0,
    pendingEnd: false,
    stats: { shotsBlue: 0, shotsRed: 0, passesBlue: 0, passesRed: 0, savesBlue: 0, savesRed: 0 },
    events: [],
    log: [],
  };
  resetForKickoff(match, 'blue');
  return match;
}

function logEvent(match, text) {
  match.log.push(text);
  if (match.log.length > 6) match.log.shift();
}

function resetForKickoff(match, team) {
  match.banner = '';
  match.bannerTicks = 0;
  for (const p of match.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.face = p.team === 'blue' ? 0 : Math.PI;
    p.stamina = 100;
  }
  match.ball.x = FIELD_W / 2;
  match.ball.y = FIELD_H / 2;
  match.ball.vx = 0;
  match.ball.vy = 0;
  const kicker = match.players.find((p) => p.team === team && p.role === 'FW' && p.num === 4);
  match.ball.owner = kicker;
  match.controlledId = team === 'blue' ? kicker.id : nearestBlueOutfielder(match).id;
  match.kickoffTeam = team;
  match.phase = 'play';
}

function nearestBlueOutfielder(match) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== 'blue' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.face = Math.atan2(dy, dx);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

function applyBounds(p) {
  p.x = clamp(p.x, 14, FIELD_W - 14);
  p.y = clamp(p.y, 14, FIELD_H - 14);
}

function goalX(team) {
  return team === 'blue' ? FIELD_W : 0;
}

function shootAtGoal(match, shooter, targetGoalX) {
  const gx = targetGoalX;
  const gy = 310 + (match.rng() * 2 - 1) * 58;
  const d = dist(shooter.x, shooter.y, gx, gy);
  // Shots spray wider with distance: a long shot is a hopeful one.
  const spreadDeg = 26 + d * 0.22;
  const spread = (spreadDeg * Math.PI) / 180;
  const baseAngle = Math.atan2(gy - shooter.y, gx - shooter.x);
  const angle = baseAngle + (match.rng() * 2 - 1) * spread * 0.5;
  const speed = range(match.rng, SHOT_SPEED_MIN, SHOT_SPEED_MAX);
  match.ball.vx = Math.cos(angle) * speed;
  match.ball.vy = Math.sin(angle) * speed;
  match.ball.owner = null;
  match.ball.x = shooter.x + Math.cos(shooter.face) * BALL_DRIBBLE_OFFSET;
  match.ball.y = shooter.y + Math.sin(shooter.face) * BALL_DRIBBLE_OFFSET;
  if (shooter.team === 'blue') match.stats.shotsBlue++;
  else match.stats.shotsRed++;
}

function passBall(match, passer, targetX, targetY) {
  // A team cannot spray passes every tick: a short cooldown keeps the
  // ball at feet long enough for a dribble to develop.
  const coolKey = passer.team === 'blue' ? 'lastPassBlue' : 'lastPassRed';
  if (match.tick - (match[coolKey] || -10000) < 150) return false;
  match[coolKey] = match.tick;
  const mates = match.players.filter((p) => p.team === passer.team && p.id !== passer.id && p.role !== 'GK');
  let target = null;
  let bestD = Infinity;
  for (const m of mates) {
    const d = dist(m.x, m.y, targetX, targetY);
    if (d < bestD) {
      bestD = d;
      target = m;
    }
  }
  if (!target) return false;
  // Lead the receiver slightly so the pass travels to meet them.
  const tx = target.x + target.vx * 0.25;
  const ty = target.y + target.vy * 0.25;
  const angle = Math.atan2(ty - passer.y, tx - passer.x);
  match.ball.vx = Math.cos(angle) * PASS_SPEED;
  match.ball.vy = Math.sin(angle) * PASS_SPEED;
  match.ball.owner = null;
  match.ball.x = passer.x + Math.cos(angle) * BALL_DRIBBLE_OFFSET;
  match.ball.y = passer.y + Math.sin(angle) * BALL_DRIBBLE_OFFSET;
  if (passer.team === 'blue') match.stats.passesBlue++;
  else match.stats.passesRed++;
  return true;
}

function keeperClear(match, keeper) {
  // A keeper in possession clears it upfield at once — no dribbling keepers.
  const upfield = keeper.team === 'blue' ? 1 : -1;
  const angle = (keeper.team === 'blue' ? 0 : Math.PI) + (match.rng() * 2 - 1) * 0.5;
  match.ball.vx = Math.cos(angle) * 500;
  match.ball.vy = Math.sin(angle) * 500;
  match.ball.owner = null;
  match.ball.x = keeper.x + upfield * 18;
  match.ball.y = keeper.y;
}

function scoreGoal(match, team) {
  if (team === 'blue') match.scoreBlue++;
  else match.scoreRed++;
  match.phase = 'goal';
  match.banner = team === 'blue' ? 'GOAL! BLUE SCORES!' : 'GOAL! RED SCORES!';
  match.bannerTicks = GOAL_BANNER_TICKS;
  match.events.push(team === 'blue' ? 'goal-blue' : 'goal-red');
  logEvent(match, `${team === 'blue' ? 'BLUE' : 'RED'} scores — ${match.scoreBlue}–${match.scoreRed}`);
  match.ball.owner = null;
  match.ball.vx = 0;
  match.ball.vy = 0;
  if (match.goldenGoal) match.pendingEnd = true;
}

function endMatch(match) {
  match.phase = 'end';
  match.banner = '';
  const winner = match.scoreBlue > match.scoreRed ? 'blue' : 'red';
  match.events.push('full-time');
  logEvent(match, `Full time — ${match.scoreBlue}–${match.scoreRed}`);
  match.winner = winner;
}

function stepPlayerMovement(match, p, dt) {
  // Keepers track the ball's y and guard their line; they never chase upfield.
  if (p.role === 'GK') {
    const gx = p.team === 'blue' ? 42 : FIELD_W - 42;
    const gy = clamp(match.ball.y, GOAL_TOP + 8, GOAL_BOTTOM - 8);
    // Step out a little when the ball is close and loose.
    const ballNear = dist(match.ball.x, match.ball.y, gx, gy) < 190 && !match.ball.owner;
    const tx = ballNear ? gx + (p.team === 'blue' ? KEEPER_STEP_OUT : -KEEPER_STEP_OUT) : gx;
    moveToward(p, tx, gy, 182, dt);
    applyBounds(p);
    return;
  }
  applyBounds(p);
}

function redBrain(match, dt) {
  const ball = match.ball;
  for (const p of match.players) {
    if (p.team !== 'red' || p.role === 'GK') continue;
    if (ball.owner === p) {
      // Red with the ball: drive at Blue's goal, shoot inside range.
      const dGoal = dist(p.x, p.y, 0, 310);
      if (dGoal < AI_SHOOT_RANGE) {
        shootAtGoal(match, p, 0);
        continue;
      }
      // Pressed hard? Lay it off to a mate.
      const nearestBlue = nearestOpponent(match, p, 'blue');
      if (nearestBlue && dist(p.x, p.y, nearestBlue.x, nearestBlue.y) < 34 && match.rng() < 0.25) {
        passBall(match, p, p.x - 160, p.y + (match.rng() * 2 - 1) * 120);
        continue;
      }
      const speed = BASE_SPEED * DRIBBLE_FACTOR;
      moveToward(p, 20, 310 + (p.homeY - 310) * 0.35, speed, dt);
      continue;
    }
    if (ball.owner && ball.owner.team === 'red') {
      // A mate has it: push up in support, shifted toward the ball.
      moveToward(p, clamp(p.homeX * 0.55 + ball.x * 0.45, 60, FIELD_W - 60), clamp(p.homeY * 0.6 + ball.y * 0.4, 40, FIELD_H - 40), BASE_SPEED, dt);
      continue;
    }
    // Ball is loose or Blue's: nearest red presses, the rest hold shape.
    const chaser = nearestRedChaser(match);
    if (chaser === p) {
      moveToward(p, ball.x, ball.y, SPRINT_SPEED, dt);
    } else {
      moveToward(p, clamp(p.homeX * 0.7 + ball.x * 0.3, 60, FIELD_W - 60), clamp(p.homeY * 0.7 + ball.y * 0.3, 40, FIELD_H - 40), BASE_SPEED * 0.9, dt);
    }
  }
}

function nearestRedChaser(match) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== 'red' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function nearestOpponent(match, p, team) {
  let best = null;
  let bestD = Infinity;
  for (const q of match.players) {
    if (q.team !== team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

function blueSupport(match, dt) {
  const ball = match.ball;
  for (const p of match.players) {
    if (p.team !== 'blue' || p.id === match.controlledId || p.role === 'GK') continue;
    if (ball.owner === p) continue; // owned by a mate only when they are controlled; skip
    moveToward(
      p,
      clamp(p.homeX * 0.65 + ball.x * 0.35, 60, FIELD_W - 60),
      clamp(p.homeY * 0.65 + ball.y * 0.35, 40, FIELD_H - 40),
      BASE_SPEED * 0.92,
      dt,
    );
  }
}

function stepControlledBlue(match, input, dt) {
  const p = match.players.find((q) => q.id === match.controlledId);
  if (!p) return;
  const wantSprint = !!input.sprint && p.stamina > 8;
  let speed = wantSprint ? SPRINT_SPEED : BASE_SPEED;
  if (p.stamina <= 8) speed = BASE_SPEED;
  p.sprinting = wantSprint;
  if (wantSprint) p.stamina = Math.max(0, p.stamina - 0.45);
  else p.stamina = Math.min(100, p.stamina + 0.25);

  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    const sp = match.ball.owner === p ? speed * DRIBBLE_FACTOR : speed;
    p.vx = mx * sp;
    p.vy = my * sp;
    p.face = Math.atan2(my, mx);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  applyBounds(p);

  // Ball actions only for the player in possession.
  if (match.ball.owner === p) {
    if (input.shoot) {
      shootAtGoal(match, p, FIELD_W);
    } else if (input.pass) {
      const tx = input.passX !== undefined ? input.passX : p.x + 220;
      const ty = input.passY !== undefined ? input.passY : p.y;
      passBall(match, p, tx, ty);
    }
  }
}

function updateBall(match, dt) {
  const ball = match.ball;
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its owner's boots.
    ball.x = ball.owner.x + Math.cos(ball.owner.face) * BALL_DRIBBLE_OFFSET;
    ball.y = ball.owner.y + Math.sin(ball.owner.face) * BALL_DRIBBLE_OFFSET;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vx *= BALL_FRICTION;
  ball.vy *= BALL_FRICTION;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Side walls bounce; goal lines bounce outside the mouth.
  if (ball.y < 8) {
    ball.y = 8;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > FIELD_H - 8) {
    ball.y = FIELD_H - 8;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  if (ball.x < 10) {
    if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return; // goal — handled below
    ball.x = 10;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > FIELD_W - 10) {
    if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return; // goal — handled below
    ball.x = FIELD_W - 10;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
}

function checkGoals(match) {
  const ball = match.ball;
  if (ball.owner) return;
  if (ball.x <= 4 && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) scoreGoal(match, 'red');
  else if (ball.x >= FIELD_W - 4 && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) scoreGoal(match, 'blue');
}

function checkTrapsAndSaves(match) {
  const ball = match.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of match.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (p.role === 'GK') {
      if (d < KEEPER_CATCH_RADIUS) {
        // Keepers can catch anything they reach, however hard it comes in.
        ball.owner = p;
        ball.vx = 0;
        ball.vy = 0;
        if (p.team === 'blue') match.stats.savesBlue++;
        else match.stats.savesRed++;
        match.events.push(p.team === 'blue' ? 'save-blue' : 'save-red');
        keeperClear(match, p);
        return;
      }
      continue;
    }
    // Outfielders cannot trap a ball flying over the trap limit: rockets fly through.
    if (speed > TRAP_SPEED_LIMIT) continue;
    if (d < TRAP_RADIUS) {
      ball.owner = p;
      ball.vx = 0;
      ball.vy = 0;
      if (p.team === 'blue' && p.role !== 'GK') match.controlledId = p.id;
      return;
    }
  }
}

function switchControl(match) {
  // Control follows the blue outfielder nearest the ball when Blue does
  // not have it; when Blue has it, the owner is controlled.
  if (match.ball.owner && match.ball.owner.team === 'blue' && match.ball.owner.role !== 'GK') {
    match.controlledId = match.ball.owner.id;
    return;
  }
  if (!match.ball.owner || match.ball.owner.team === 'red') {
    match.controlledId = nearestBlueOutfielder(match).id;
  }
}

export function stepMatch(match, input) {
  if (match.phase === 'end' || match.phase === 'kickoff') return;
  if (match.phase === 'goal') {
    match.bannerTicks--;
    if (match.bannerTicks <= 0) {
      if (match.pendingEnd) {
        endMatch(match);
      } else {
        // The conceding team kicks off.
        const conceding = match.banner.includes('BLUE') ? 'red' : 'blue';
        resetForKickoff(match, conceding);
      }
    }
    return;
  }
  const dt = 1 / TICKS_PER_SECOND;
  match.tick++;

  // The full-time check runs only before golden goal starts; once golden
  // goal is on, only a goal can end the match.
  if (!match.goldenGoal) {
    match.timeLeft -= dt;
    if (match.timeLeft <= 0) {
      match.timeLeft = 0;
      if (match.scoreBlue !== match.scoreRed) {
        endMatch(match);
        return;
      }
      match.goldenGoal = true;
      match.banner = 'GOLDEN GOAL — NEXT GOAL WINS!';
      match.bannerTicks = 120;
      match.events.push('golden-goal');
      logEvent(match, 'Golden goal — next goal wins!');
    }
  }

  redBrain(match, dt);
  blueSupport(match, dt);
  stepControlledBlue(match, input || {}, dt);
  for (const p of match.players) {
    if (p.role === 'GK') stepPlayerMovement(match, p, dt);
  }
  updateBall(match, dt);
  checkTrapsAndSaves(match);
  checkGoals(match);
  if (match.phase === 'play') switchControl(match);
}

export function matchSummary(match) {
  return {
    seed: match.seed,
    scoreBlue: match.scoreBlue,
    scoreRed: match.scoreRed,
    ticks: match.tick,
    goldenGoal: match.goldenGoal,
    shotsBlue: match.stats.shotsBlue,
    shotsRed: match.stats.shotsRed,
    passesBlue: match.stats.passesBlue,
    passesRed: match.stats.passesRed,
    savesBlue: match.stats.savesBlue,
    savesRed: match.stats.savesRed,
    phase: match.phase,
    winner: match.winner || null,
  };
}

// The scripted Blue player main.ts replays and shots.js stages with: chase
// the ball, press when Red has it, dribble at the goal and shoot in range.
export function scriptedBlueInput(match) {
  const p = match.players.find((q) => q.id === match.controlledId);
  const ball = match.ball;
  const input = { up: false, down: false, left: false, right: false, sprint: false, shoot: false, pass: false };
  if (!p) return input;
  let tx;
  let ty;
  if (ball.owner === p) {
    tx = FIELD_W - 20;
    ty = 310 + (p.homeY - 310) * 0.3;
    const dGoal = dist(p.x, p.y, FIELD_W, 310);
    if (dGoal < PLAYER_SHOOT_RANGE) {
      input.shoot = true;
      return input;
    }
    // A defender breathing down your neck? Lay it off upfield.
    const presser = nearestOpponent(match, p, 'red');
    if (presser && dist(p.x, p.y, presser.x, presser.y) < 30 && match.rng() < 0.03) {
      input.pass = true;
      input.passX = p.x + 200;
      input.passY = p.y + (match.rng() * 2 - 1) * 140;
      return input;
    }
  } else {
    tx = ball.x;
    ty = ball.y;
  }
  const dx = tx - p.x;
  const dy = ty - p.y;
  if (dx > 6) input.right = true;
  else if (dx < -6) input.left = true;
  if (dy > 6) input.down = true;
  else if (dy < -6) input.up = true;
  if (dist(p.x, p.y, tx, ty) > 160 && p.stamina > 25) input.sprint = true;
  return input;
}

// Run a whole scripted match and return its summary. Used by main.ts
// verification and by the ?shot= end-scene staging.
export function playScriptedMatch(seed, maxTicks = 20000) {
  const match = createMatch(seed);
  while (match.phase !== 'end' && match.tick < maxTicks) {
    stepMatch(match, scriptedBlueInput(match));
  }
  return { match, summary: matchSummary(match) };
}

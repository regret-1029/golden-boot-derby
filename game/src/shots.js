// shots.js — deterministic ?shot= scenes for Golden Boot Derby's screenshots.
// Each scene is staged by the real rules: a scripted match is played with
// the same simulation the game uses, then frozen at the chosen moment.
//   ?shot=1  title card over the kickoff formation
//   ?shot=2  mid-match, Blue ahead, ball loose at centre
//   ?shot=3  the GOAL! banner with the ball in the Red net
//   ?shot=4  the full-time screen of a finished scripted match

import { createMatch, stepMatch, scriptedBlueInput, playScriptedMatch, FIELD_W, GOAL_TOP, GOAL_BOTTOM } from './simulation.mjs';

function playUntil(match, predicate, maxTicks) {
  let ticks = 0;
  while (match.phase !== 'end' && ticks < maxTicks) {
    stepMatch(match, scriptedBlueInput(match));
    ticks++;
    if (predicate(match)) return true;
  }
  return false;
}

// Stage the goal shot: play until Blue scores, then let the banner hang
// for a few frames. If no Blue goal comes, restart on a fresh match with
// the ball already over the line and let the goal logic fire.
function stageGoalShot() {
  const match = createMatch(7);
  const scored = playUntil(match, (m) => m.phase === 'goal' && m.banner.includes('BLUE'), 20000);
  if (scored) {
    for (let i = 0; i < 12; i++) stepMatch(match, scriptedBlueInput(match));
    return { match, screen: 'play' };
  }
  const fresh = createMatch(11);
  fresh.ball.owner = null;
  fresh.ball.x = FIELD_W - 8;
  fresh.ball.y = (GOAL_TOP + GOAL_BOTTOM) / 2;
  fresh.ball.vx = 420;
  fresh.ball.vy = 0;
  stepMatch(fresh, scriptedBlueInput(fresh));
  return { match: fresh, screen: 'play' };
}

export function stageShot(n) {
  if (n === 1) {
    // Title over the kickoff: Blue FW #4 on the ball at centre.
    return { match: createMatch(7), screen: 'title' };
  }
  if (n === 2) {
    // Mid-match: play a scripted match until Blue leads and the ball is
    // loose near the middle of the pitch.
    const match = createMatch(7);
    playUntil(
      match,
      (m) => m.phase === 'play' && m.scoreBlue > m.scoreRed && !m.ball.owner && m.tick > 1200,
      20000,
    );
    return { match, screen: 'play' };
  }
  if (n === 3) {
    return stageGoalShot();
  }
  if (n === 4) {
    // Full time: the finished scripted match, seed 7.
    const { match } = playScriptedMatch(7);
    return { match, screen: 'end' };
  }
  return null;
}

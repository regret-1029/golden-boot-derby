// main.js — loop, screens and wiring for Golden Boot Derby.
// Fixed 60 Hz timestep, the same stepMatch the Node replay uses, so a
// browser match and a scripted replay are the same game.

import { createMatch, stepMatch, matchSummary, TICKS_PER_SECOND } from './simulation.mjs';
import { render, CANVAS_W, CANVAS_H } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const input = createInput(canvas);
const audio = createAudio();

const params = new URLSearchParams(location.search);
const shotNum = Number(params.get('shot') || 0);
const seedParam = Number(params.get('seed') || 7);

let match;
let screen; // 'title' | 'play' | 'paused' | 'end'
let lastEvents = 0;
let accumulated = 0;
let lastTime = performance.now();

function newMatch(seed) {
  match = createMatch(seed);
  screen = 'title';
  lastEvents = 0;
}

function playSoundForEvents() {
  const events = match.events.slice(lastEvents);
  lastEvents = match.events.length;
  for (const e of events) {
    if (e === 'goal-blue' || e === 'goal-red') audio.goalCheer();
    else if (e === 'save-blue' || e === 'save-red') audio.save();
    else if (e === 'golden-goal' || e === 'full-time') audio.whistle(true);
  }
}

function kickOff() {
  audio.unlock();
  audio.whistle();
  screen = 'play';
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(250, now - lastTime);
  lastTime = now;
  const snap = input.snapshot();

  if (snap.mute) {
    const muted = audio.toggleMute();
    match.log.push(muted ? 'Sound off (M)' : 'Sound on (M)');
  }
  if (snap.restart) {
    newMatch(seedParam);
    return;
  }
  if (screen === 'title') {
    if (snap.kickoff) kickOff();
    render(ctx, match, 'title');
    return;
  }
  if (screen === 'end') {
    render(ctx, match, 'end');
    return;
  }
  if (snap.pause) {
    screen = screen === 'paused' ? 'play' : 'paused';
  }
  if (screen === 'paused') {
    render(ctx, match, 'paused');
    return;
  }

  // Fixed timestep: accumulate real time, step the simulation at 60 Hz.
  accumulated += elapsed;
  const stepMs = 1000 / TICKS_PER_SECOND;
  let steps = 0;
  while (accumulated >= stepMs && steps < 5) {
    const before = match.ball.owner;
    stepMatch(match, snap);
    if (match.ball.owner !== before && snap.shoot) audio.kick();
    else if (snap.pass && match.ball.owner !== before) audio.kick();
    accumulated -= stepMs;
    steps++;
  }
  if (steps === 5) accumulated = 0;
  playSoundForEvents();
  if (match.phase === 'end') screen = 'end';
  render(ctx, match, 'play');
}

// A ?shot= scene renders once and stops: the screenshot driver reads the
// canvas after window.__shotReady is set.
if (shotNum >= 1 && shotNum <= 4) {
  const staged = stageShot(shotNum);
  match = staged.match;
  screen = staged.screen;
  render(ctx, match, screen);
  window.__shotReady = true;
  window.__game = {
    match,
    screen,
    summary: () => matchSummary(match),
  };
} else {
  newMatch(seedParam);
  // Hooks for the live play test: state, errors, and a way to drive input.
  window.__game = {
    get match() {
      return match;
    },
    get screen() {
      return screen;
    },
    summary: () => matchSummary(match),
    errors: [],
  };
  window.addEventListener('error', (e) => window.__game.errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => window.__game.errors.push(String(e.reason)));
  requestAnimationFrame(frame);
}

// input.js — keyboard + mouse state for Golden Boot Derby.
// Produces one input snapshot per tick: movement keys, sprint, shoot, pass
// (X key, or a click that passes toward the cursor), and the menu keys.

import { PITCH_X, PITCH_Y } from './render.js';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'shoot',
  KeyX: 'pass',
  KeyP: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  Enter: 'kickoff',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'shoot', 'pass'].includes(action)) e.preventDefault();
    if (!e.repeat) pressed.add(action);
    held.add(action);
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) held.delete(action);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  // One snapshot per tick. Edge-triggered actions (shoot/pass/menu keys)
  // are consumed here so holding Space does not machine-gun shots.
  function snapshot() {
    const snap = {
      up: held.has('up'),
      down: held.has('down'),
      left: held.has('left'),
      right: held.has('right'),
      sprint: held.has('sprint'),
      shoot: pressed.has('shoot'),
      pass: pressed.has('pass') || mouse.clicked,
      passX: undefined,
      passY: undefined,
      pause: pressed.has('pause'),
      mute: pressed.has('mute'),
      restart: pressed.has('restart'),
      kickoff: pressed.has('kickoff'),
    };
    if (mouse.clicked) {
      snap.passX = mouse.clickX - PITCH_X;
      snap.passY = mouse.clickY - PITCH_Y;
    } else if (pressed.has('pass')) {
      snap.passX = mouse.x - PITCH_X;
      snap.passY = mouse.y - PITCH_Y;
    }
    pressed.clear();
    mouse.clicked = false;
    return snap;
  }

  return { snapshot, mouse: () => mouse };
}

// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, caught and escaped.
//
// ?seed=N fixes the random pattern. ?shot=start|play|caught|escaped (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot. window.__game exposes the live state for play-testing.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  EVENT_CLEAR,
  EVENT_CORN,
  EVENT_FARMER_CLOSE,
  EVENT_GOLD,
  EVENT_HEAL,
  EVENT_HIT,
  EVENT_JUMP,
  EVENT_LAND,
  EVENT_OVER,
  EVENT_WIN,
  createWorld,
  readBest,
  saveBest,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_JUMP,
  ACTION_LEFT,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RIGHT,
  ACTION_SLIDE,
  createInput,
} from './input.js';
import {
  SCREEN_CAUGHT,
  SCREEN_ESCAPED,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** A fixed clock for staged screenshots, so the clouds and windmill never drift. */
const SHOT_NOW = 8;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  // A handle for the screenshot driver: the staged screen and the final state.
  window.__shot = { screen: scene.screen, best: scene.best, state: world.state };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { now: SHOT_NOW, muted: true });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.gobble();
    audio.startMusic();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Three hearts. Run for the forest.');
  }

  function finishGame(won) {
    audio.stopMusic();
    const distance = Math.floor(world.state.distance);
    if (distance > best) {
      best = distance;
      saveBest(best);
    }
    if (won) {
      screen = SCREEN_ESCAPED;
      audio.win();
      announce(`Escaped! Score ${world.state.score}. Best distance ${best} metres.`);
    } else {
      screen = SCREEN_CAUGHT;
      audio.lose();
      announce(`Caught. Score ${world.state.score}. Best distance ${best} metres.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_CAUGHT || screen === SCREEN_ESCAPED) {
      if (actions & (ACTION_CONFIRM | ACTION_JUMP | ACTION_LEFT | ACTION_RIGHT)) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // SCREEN_PLAY: pause, or pass the steering to the world below.
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    worldStepActions = actions & (ACTION_LEFT | ACTION_RIGHT | ACTION_JUMP | ACTION_SLIDE);
  }

  let worldStepActions = 0;

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, true);
      return;
    }
    const events = world.step(STEP, worldStepActions, false);
    worldStepActions = 0;
    if (events & EVENT_JUMP) audio.jump();
    if (events & EVENT_LAND) audio.land();
    if (events & EVENT_CORN) audio.pickup(world.state.combo);
    if (events & EVENT_GOLD) audio.gold();
    if (events & EVENT_HEAL) audio.heal();
    if (events & EVENT_CLEAR) audio.clear();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(world.state.hearts === 1 ? 'Hit. 1 heart left. The farmer is close!' : `Hit. ${world.state.hearts} hearts left.`);
    }
    if (events & EVENT_FARMER_CLOSE) {
      audio.farmerClose();
      announce('The farmer is right behind you!');
    }
    if (events & EVENT_WIN) finishGame(true);
    else if (events & EVENT_OVER) finishGame(false);
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    accumulator += Math.min((nowMs - last) / 1000, MAX_FRAME);
    last = nowMs;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { now: nowMs / 1000, muted });
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch up unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  // A click anywhere unlocks sound (and starts the game from the title screen).
  canvas.addEventListener('pointerdown', () => audio.unlock(), { passive: true });

  // A handle for play-testing: the live state, the screen, and a way to start.
  window.__game = {
    get state() {
      return world.state;
    },
    screen() {
      return screen;
    },
    best() {
      return best;
    },
    start: startGame,
  };

  announce('Turkey Run. Press Enter or tap to run for the forest.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

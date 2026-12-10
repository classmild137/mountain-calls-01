// Boot and the one loop: the game is turn-based, so the loop only reads input and paints;
// each keypress is one turn of the world. The game moves between four screens: title,
// play, paused and game over.
//
// ?seed=N fixes the pass. ?shot=start|play|return|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE_DEAD, PHASE_WON } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    // The first climb uses the URL seed; every climb after a run ends is a new mountain.
    if (screen === SCREEN_OVER) {
      const fresh = Math.floor(Math.random() * 4294967296);
      world = createWorld(createRandom(fresh), fresh);
    } else {
      world = createWorld(createRandom(seed), seed);
    }
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.questType}. ${world.state.clue}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.phase === PHASE_WON && (best === 0 || world.state.turns < best)) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.state.outcome || 'The run is over.');
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      const turn = input.takeTurn();
      if (turn) {
        world.step(turn);
        if (world.state.phase === PHASE_DEAD || world.state.phase === PHASE_WON) endGame();
      }
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting it sit.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Space to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

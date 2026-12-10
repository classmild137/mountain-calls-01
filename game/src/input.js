// Keyboard input for a turn-based roguelike: each keypress is one turn, queued as an
// action and taken once by the loop, so a press between two frames is never lost and
// never counted twice. Arrows, WASD and HJKL move; T torches, E eats a herb, . waits.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const MOVES = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const USE_TORCH = new Set(['KeyT']);
const USE_HERB = new Set(['KeyE']);
const WAIT = new Set(['Period', 'NumpadDecimal']);

export function createInput() {
  const queue = [];
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVES[event.code]) {
      const [dx, dy] = MOVES[event.code];
      queue.push({ dx, dy });
    } else if (USE_TORCH.has(event.code)) queue.push({ use: 'torch' });
    else if (USE_HERB.has(event.code)) queue.push({ use: 'herb' });
    else if (WAIT.has(event.code)) queue.push({ wait: true });
    else if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => { queue.length = 0; });

  /** The next queued turn action, or null. */
  function takeTurn() { return queue.shift() ?? null; }
  /** One-shot flags (start, restart, pause), taken once. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }
  return { takeTurn, takeActions };
}

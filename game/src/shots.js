// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real rules
// forward from a fresh world, steered by the same autopilot a run uses, so the frame is
// what a real game looks like and the same seed always gives the same frame.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { driveStep, driveTo, playFullRun, playToQuest } from './auto.js';

function adjacentFoe(world) {
  const p = world.state.player;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const foe = world.enemyAt(p.x + dx, p.y + dy);
    if (foe && foe.kind !== 'beast') return foe;
  }
  return null;
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const { state } = world;
  if (name === 'play') {
    // Walk out geared, in trail order (the rope comes before the sword: the chasm
    // stands between them), then close with the nearest ordinary foe and stop next
    // to it: the encounter, with its real choice, is the frame — not the quest done.
    const wanted = ['torch', 'rope', 'cloak', 'sword'];
    for (const kind of wanted) {
      const item = state.items.find((it) => it.kind === kind);
      if (item) driveTo(world, item.x, item.y);
    }
    for (let round = 0; round < 12 && state.phase === 'play'; round += 1) {
      if (adjacentFoe(world) && world.hasGear('torch')) break;
      if (state.quest.done) break;
      // The nearest ordinary foe, and the floor tile beside it nearest the climber.
      const p = state.player;
      let best = null;
      for (const foe of state.enemies) {
        if (foe.kind === 'beast') continue;
        const d = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
        if (best === null || d < best.d) best = { foe, d };
      }
      if (best === null) break;
      let target = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = best.foe.x + dx; const ny = best.foe.y + dy;
        const t = world.tileAt(nx, ny);
        if (t === '#' || t === '^' || t === 'R' || t === 'x') continue;
        const d = Math.abs(nx - p.x) + Math.abs(ny - p.y);
        if (target === null || d < target.d) target = { x: nx, y: ny, d };
      }
      if (target === null) break;
      const before = state.turns;
      driveTo(world, target.x, target.y, 60);
      if (state.turns === before) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    // Finish the quest, then walk a little of the way home: the pass has changed
    // (rockfall, storm, fresh wraiths) and the log bar says so.
    playToQuest(world);
    if (state.phase === 'play') {
      let steps = 0;
      while (state.phase === 'play' && steps < 14) {
        driveStep(world, state.trailhead.x, state.trailhead.y);
        steps += 1;
      }
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // A whole run, quest and home: the run's end with its outcome.
    const result = playFullRun(world);
    return { screen: SCREEN_OVER, best: result.phase === 'won' ? result.turns : 0 };
  }
  // start: the title over the fresh pass, quest and clue on screen.
  return { screen: SCREEN_TITLE, best: 0 };
}

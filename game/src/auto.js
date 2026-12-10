// The screenshot autopilot: drives the real game with a breadth-first pathfinder, so every
// staged screenshot is a position a real run reaches by the real rules. No drawing here,
// so a node smoke test can import this file and play whole runs.
import { MAP, TERRAIN } from './config.js';
import { EVENT_OVER, EVENT_QUEST, EVENT_WIN } from './world.js';

/** Breadth-first path from (sx,sy) to (tx,ty) through tiles the player can walk, treating
 *  foes as walls (the driver fights them instead of walking through them), unless
 *  `throughFoes` is set, in which case foes are passable — used to see the direct route. */
export function bfsPath(world, sx, sy, tx, ty, throughFoes = false) {
  const { state } = world;
  const key = (x, y) => y * MAP.cols + x;
  const prev = new Map();
  const queue = [[sx, sy]];
  prev.set(key(sx, sy), null);
  const blocked = (x, y) => {
    if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return true;
    const t = state.tiles[y][x];
    if (t === TERRAIN.wall || t === TERRAIN.pine || t === TERRAIN.rockfall) return true;
    if (t === TERRAIN.cracked && !world.hasGear('pick')) return true;
    if (t === TERRAIN.chasm && !world.hasGear('rope')) return true;
    // The cursed shrine bars the way until the climber carries the Sun Charm.
    if (state.questType === 'curse' && !state.quest.done && x === state.quest.x && y === state.quest.y
      && !world.hasGear('charm')) return true;
    if (!throughFoes && world.enemyAt(x, y)) return true;
    return false;
  };
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (x === tx && y === ty) {
      const steps = [];
      let cur = [x, y];
      while (prev.get(key(cur[0], cur[1]))) {
        const p = prev.get(key(cur[0], cur[1]));
        steps.unshift([cur[0] - p[0], cur[1] - p[1]]);
        cur = p;
      }
      return steps;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx; const ny = y + dy;
      if (prev.has(key(nx, ny)) || blocked(nx, ny)) continue;
      prev.set(key(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** One driven turn toward (tx,ty): use the torch to scatter a closing foe, use a herb when
 *  hurt, fight a foe that truly blocks the route, else walk around it. With `bulldoze`
 *  set, the driver stops routing around foes and walks the direct route, fighting what
 *  stands on it — the answer to a foe shadowing the climber and flipping the route. */
export function driveStep(world, tx, ty, opts = {}) {
  const { state, step } = world;
  const p = state.player;
  if (state.phase !== 'play') return 0;
  if (p.hp <= 8 && p.herbs > 0) return step({ use: 'herb' });

  const adjacentFoes = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const foe = world.enemyAt(p.x + dx, p.y + dy);
    if (foe && !foe.flee) adjacentFoes.push([foe, dx, dy]);
  }
  const hasTorch = world.hasGear('torch');
  const oneHit = 3 + (world.hasGear('sword') ? 2 : 0) + 1;
  // The ordinary encounter's choice, made well: a foe you can drop in one hit, fight;
  // anything tougher, scare off with the torch rather than trade blows with it.
  for (const [foe, dx, dy] of adjacentFoes) {
    if (foe.kind === 'beast') continue;
    if (foe.hp <= oneHit) return step({ dx, dy });
    if (hasTorch) return step({ use: 'torch' });
  }
  // The torch is the answer to a bad fight: scatter a closing foe instead of trading hits.
  // It does not scare the beast — the beast is fought, never torched.
  const nonBeast = adjacentFoes.filter(([foe]) => foe.kind !== 'beast');
  const scary = nonBeast.some(([foe]) => foe.kind === 'wraith');
  if (hasTorch && nonBeast.length > 0 && (scary || adjacentFoes.length >= 2 || p.hp <= 12)) {
    return step({ use: 'torch' });
  }
  for (const [foe, dx, dy] of adjacentFoes) {
    if (foe.kind === 'beast') return step({ dx, dy });
  }
  // A foe standing on the direct route, within three steps, is fought, not walked around:
  // a chasing foe shadows the climber forever if the driver only ever sidesteps it — but
  // only when walking around it costs more than a short detour.
  const direct = bfsPath(world, p.x, p.y, tx, ty, true);
  const around = opts.bulldoze ? null : bfsPath(world, p.x, p.y, tx, ty, false);
  if (direct && direct.length > 0 && (!around || around.length > direct.length + 4)) {
    let fx = p.x; let fy = p.y;
    for (let i = 0; i < Math.min(3, direct.length); i += 1) {
      fx += direct[i][0]; fy += direct[i][1];
      const foe = world.enemyAt(fx, fy);
      if (foe && !foe.flee) {
        const d = Math.abs(fx - p.x) + Math.abs(fy - p.y);
        if (d === 1) return step({ dx: fx - p.x, dy: fy - p.y });
        if (hasTorch && d === 2 && p.hp <= 14) return step({ use: 'torch' });
        return step({ dx: direct[0][0], dy: direct[0][1] });
      }
    }
  }
  // A foe next to us on the way: fight it rather than walk around it.
  for (const [foe, dx, dy] of adjacentFoes) {
    if (!around || (around.length > 0 && around[0][0] === dx && around[0][1] === dy)) {
      return step({ dx, dy });
    }
  }
  if (around && around.length > 0) return step({ dx: around[0][0], dy: around[0][1] });
  // No way around the blocker: advance down the direct route until it is in reach.
  // (A foe can park in a one-wide corridor — the only answer is to go and meet it.)
  if (direct && direct.length > 0) return step({ dx: direct[0][0], dy: direct[0][1] });
  // No route at all (a foe sits in a one-wide corridor): attack an adjacent foe, else wait.
  if (adjacentFoes.length > 0) {
    const [, dx, dy] = adjacentFoes[0];
    return step({ dx, dy });
  }
  // No route and no foe in reach: step toward the target anyway — a blocked step costs
  // no turn, so the caller's stall guard ends the drive instead of waiting forever.
  const gx = Math.sign(tx - p.x);
  const gy = Math.sign(ty - p.y);
  if (gx !== 0) return step({ dx: gx, dy: 0 });
  if (gy !== 0) return step({ dx: 0, dy: gy });
  return step({ wait: true });
}

/** Drive until the player stands on (tx,ty) or the run ends. Returns turns spent. */
export function driveTo(world, tx, ty, maxTurns = 400) {
  let spent = 0;
  let stalled = 0;
  let bulldoze = false;
  const visited = new Set();
  while (spent < maxTurns && world.state.phase === 'play') {
    const p = world.state.player;
    if (p.x === tx && p.y === ty) break;
    // A shortest route never revisits a tile: a repeat means a foe is shadowing the
    // climber and flipping the route — stop routing around it and walk straight through.
    const here = `${p.x},${p.y}`;
    if (visited.has(here)) bulldoze = true;
    visited.add(here);
    const before = `${p.x},${p.y},${world.state.turns}`;
    driveStep(world, tx, ty, { bulldoze });
    spent += 1;
    const after = `${p.x},${p.y},${world.state.turns}`;
    if (before === after) { stalled += 1; if (stalled >= 20) break; }
    else stalled = 0;
  }
  return spent;
}

/** Play from the start until the quest is done (or the run ends). */
export function playToQuest(world, maxTurns = 900) {
  const { state } = world;
  let spent = 0;
  // Gear first, in trail order — and armed before dangerous ground: the sword comes
  // before anything that lies past the beast's ground.
  const wanted = ['torch', 'rope', 'cloak', 'sword', 'shield', 'pick', 'charm'];
  for (const kind of wanted) {
    if (state.phase !== 'play' || state.quest.done) break;
    // Hurt? Detour for the nearest herb before pressing on.
    if (state.player.hp <= 12 && state.player.herbs === 0) {
      const herb = state.items.find((it) => it.kind === 'herb');
      if (herb) spent += driveTo(world, herb.x, herb.y);
    }
    const item = state.items.find((it) => it.kind === kind);
    if (!item) continue;
    spent += driveTo(world, item.x, item.y);
  }
  if (state.phase === 'play' && !state.quest.done) {
    spent += driveTo(world, state.quest.x, state.quest.y, maxTurns - spent);
    // A beast does not die by walking into it once: keep striking until it falls.
    let guard = 0;
    while (state.phase === 'play' && !state.quest.done && guard < 60) {
      driveStep(world, state.quest.x, state.quest.y);
      guard += 1; spent += 1;
    }
  }
  return spent;
}

/** After the quest, walk home to the trailhead. */
export function playHome(world, maxTurns = 900) {
  const { state } = world;
  return driveTo(world, state.trailhead.x, state.trailhead.y, maxTurns);
}

/** A whole run: quest, then home. Returns the final phase and turn count. */
export function playFullRun(world) {
  playToQuest(world);
  if (world.state.phase === 'play') playHome(world);
  return { phase: world.state.phase, turns: world.state.turns };
}

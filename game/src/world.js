// The game's rules and state, with no drawing and no browser in it: a seeded mountain pass
// of nine connected regions, one @ adventurer on keyboard turns, one quest per seed, gear
// that gates danger, and a pass that changes when the quest is done. step() advances one
// turn and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound.
import {
  ENEMIES, GEAR, MAP, PLAYER, QUEST_TEXT, QUEST_TYPES,
  REGION, REGION_NAMES, TERRAIN, TRAIL,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_QUEST = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;

export const PHASE_PLAY = 'play';
export const PHASE_DEAD = 'dead';
export const PHASE_WON = 'won';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function regionOrigin(region) {
  const index = region - 1;
  const col = index % REGION.cols;
  const row = Math.floor(index / REGION.cols);
  return { x: col * (REGION.w + REGION.gapX), y: row * (REGION.h + REGION.gapY) };
}

export function regionAt(x, y) {
  for (let region = 1; region <= 9; region += 1) {
    const o = regionOrigin(region);
    if (x >= o.x && x < o.x + REGION.w && y >= o.y && y < o.y + REGION.h) return region;
  }
  return 0; // a corridor between regions
}

function regionCenter(region, random) {
  const o = regionOrigin(region);
  return {
    x: o.x + 2 + random.int(REGION.w - 4),
    y: o.y + 2 + random.int(REGION.h - 4),
  };
}

export function createWorld(random, seed) {
  const tiles = [];
  for (let y = 0; y < MAP.rows; y += 1) tiles.push(new Array(MAP.cols).fill(TERRAIN.wall));
  const explored = [];
  for (let y = 0; y < MAP.rows; y += 1) explored.push(new Array(MAP.cols).fill(false));

  // --- the seed's one quest, and where it waits ---
  const questType = random.pick(QUEST_TYPES);
  const questRegion = random.pick([1, 2, 3, 5]);
  const frozenRegion = random.pick([5, 2, 6]);
  const darkRegion = random.pick([4, 8, 5]);
  const clueRegionName = REGION_NAMES[questRegion];
  const clue = questType === 'relic'
    ? `A shepherd's note: "${QUEST_TEXT.relic.noun} glints in ${clueRegionName}, past the frozen stream."`
    : questType === 'curse'
      ? `A shepherd's note: "The shrine stands in ${clueRegionName}. Only the Sun Charm breaks it."`
      : `A shepherd's note: "The beast dens in ${clueRegionName}. Bring a sword — and herbs."`;

  // --- carve the nine regions ---
  const centers = {};
  for (let region = 1; region <= 9; region += 1) {
    const o = regionOrigin(region);
    for (let y = o.y + 1; y < o.y + REGION.h - 1; y += 1) {
      for (let x = o.x + 1; x < o.x + REGION.w - 1; x += 1) tiles[y][x] = TERRAIN.floor;
    }
    centers[region] = regionCenter(region, random);
    // A few pines and boulders for cover; the trailhead stays clear.
    const obstacles = region === 7 ? 2 : 5 + random.int(4);
    for (let i = 0; i < obstacles; i += 1) {
      const x = o.x + 2 + random.int(REGION.w - 4);
      const y = o.y + 2 + random.int(REGION.h - 4);
      if (tiles[y][x] === TERRAIN.floor) tiles[y][x] = random() < 0.5 ? TERRAIN.pine : TERRAIN.wall;
    }
  }
  // Snow across the frozen region, a stream through the middle row.
  {
    const o = regionOrigin(frozenRegion);
    for (let y = o.y + 1; y < o.y + REGION.h - 1; y += 1) {
      for (let x = o.x + 1; x < o.x + REGION.w - 1; x += 1) {
        if (tiles[y][x] === TERRAIN.floor && random() < 0.55) tiles[y][x] = TERRAIN.snow;
      }
    }
    const streamY = regionOrigin(5).y + 4;
    for (let x = 1; x < MAP.cols - 1; x += 1) {
      if (tiles[streamY][x] === TERRAIN.floor) tiles[streamY][x] = TERRAIN.stream;
    }
  }

  // --- corridors along the trail, with a door where each region meets the pass ---
  const corridorTiles = [];
  function carveCorridor(a, b) {
    let x = a.x; let y = a.y;
    while (x !== b.x) { tiles[y][x] = TERRAIN.floor; corridorTiles.push([x, y]); x += Math.sign(b.x - x); }
    while (y !== b.y) { tiles[y][x] = TERRAIN.floor; corridorTiles.push([x, y]); y += Math.sign(b.y - y); }
    tiles[b.y][b.x] = TERRAIN.floor;
  }
  for (let i = 0; i < TRAIL.length - 1; i += 1) carveCorridor(centers[TRAIL[i]], centers[TRAIL[i + 1]]);
  for (let region = 1; region <= 9; region += 1) {
    const o = regionOrigin(region);
    // Doors on the region's border where a corridor crosses it.
    for (let y = o.y; y < o.y + REGION.h; y += 1) {
      for (let x = o.x; x < o.x + REGION.w; x += 1) {
        const border = y === o.y || y === o.y + REGION.h - 1 || x === o.x || x === o.x + REGION.w - 1;
        if (border && tiles[y][x] === TERRAIN.floor) tiles[y][x] = TERRAIN.door;
      }
    }
  }

  // --- the chasm: the corridor from Stonecrop Rise (9) up to Goat Track (6) is cut ---
  // The corridor runs vertically at the target centre's x through the gap between the two
  // rows; cutting the gap tiles there leaves no way around, and only a rope gets you across.
  let chasmTiles = [];
  {
    const to = centers[6];
    const gapY0 = regionOrigin(6).y + REGION.h;
    const gapY1 = regionOrigin(9).y - 1;
    for (let y = gapY0; y <= gapY1; y += 1) {
      if (tiles[y][to.x] === TERRAIN.floor) { tiles[y][to.x] = TERRAIN.chasm; chasmTiles.push([to.x, y]); }
    }
  }
  // --- cracked rock: a shortcut between Pine Hollow (4) and the Summit (1) ---
  {
    const a = centers[4]; const b = centers[1];
    const midX = Math.floor((a.x + b.x) / 2);
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y += 1) {
      if (tiles[y][midX] === TERRAIN.wall) tiles[y][midX] = TERRAIN.cracked;
    }
  }

  // --- gear, placed along the trail before the danger it answers ---
  const items = [];
  function placeGear(kind, region) {
    const c = centers[region];
    for (let tries = 0; tries < 40; tries += 1) {
      const x = c.x + random.range(-6, 6); const y = c.y + random.range(-2, 2);
      if (x < 1 || y < 1 || x >= MAP.cols - 1 || y >= MAP.rows - 1) continue;
      if (tiles[y][x] !== TERRAIN.floor) continue;
      if (items.some((it) => it.x === x && it.y === y)) continue;
      items.push({ kind, x, y });
      return;
    }
    items.push({ kind, x: c.x, y: c.y });
  }
  placeGear('torch', 8);
  placeGear('rope', 9);
  placeGear('cloak', 6);
  placeGear('pick', 4);
  // The sword and shield wait before the beast's ground: the climber is armed
  // before meeting anything that needs a blade, never after.
  placeGear('sword', 6);
  placeGear('shield', 4);
  placeGear('charm', 4);
  placeGear('herb', 8);
  placeGear('herb', 5);
  placeGear('herb', 3);

  // --- the quest's mark ---
  const questPos = centers[questRegion];
  const quest = { type: questType, region: questRegion, done: false, x: questPos.x, y: questPos.y };

  // --- foes: ordinary encounters along the trail, wraiths in the cold, the beast at its den ---
  const enemies = [];
  function spawnEnemy(kind, region) {
    const c = centers[region];
    for (let tries = 0; tries < 40; tries += 1) {
      const x = c.x + random.range(-7, 7); const y = c.y + random.range(-2, 2);
      if (x < 1 || y < 1 || x >= MAP.cols - 1 || y >= MAP.rows - 1) continue;
      if (tiles[y][x] !== TERRAIN.floor && tiles[y][x] !== TERRAIN.snow) continue;
      if (enemies.some((e) => e.x === x && e.y === y)) continue;
      const def = ENEMIES[kind];
      enemies.push({ kind, x, y, hp: def.hp, atk: def.atk });
      return;
    }
  }
  spawnEnemy('imp', 8); spawnEnemy('imp', 9); spawnEnemy('imp', 6);
  spawnEnemy('goat', 5); spawnEnemy('goat', 2); spawnEnemy('goat', 3);
  spawnEnemy('wraith', frozenRegion); spawnEnemy('wraith', frozenRegion);
  if (questType === 'beast') {
    const def = ENEMIES.beast;
    enemies.push({ kind: 'beast', x: questPos.x, y: questPos.y, hp: def.hp, atk: def.atk });
  }

  const start = centers[7];
  const player = {
    x: start.x, y: start.y, hp: PLAYER.hp, maxHp: PLAYER.hp,
    gear: [], herbs: 0, region: 7,
  };
  const state = {
    seed, tiles, explored, items, enemies, quest, clue, questType,
    frozenRegion, darkRegion, chasmTiles,
    player, turns: 0, phase: PHASE_PLAY, storm: false, changed: false,
    outcome: '', cause: '', log: [], kills: 0, regionsVisited: new Set([7]),
    trailhead: { x: start.x, y: start.y },
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 5) state.log.shift();
  }
  function hasGear(kind) { return player.gear.includes(kind); }
  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return TERRAIN.wall;
    return tiles[y][x];
  }
  function enemyAt(x, y) { return enemies.find((e) => e.x === x && e.y === y) || null; }
  function itemAt(x, y) { return items.find((it) => it.x === x && it.y === y) || null; }
  function viewRadius() {
    let r = PLAYER.view;
    if (regionAt(player.x, player.y) === darkRegion && !hasGear('torch')) r = 4;
    if (state.storm) r -= 2;
    return Math.max(3, r);
  }
  function updateVisibility() {
    const r = viewRadius();
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const d = Math.max(Math.abs(x - player.x), Math.abs(y - player.y));
        if (d <= r) explored[y][x] = true;
      }
    }
  }
  function passable(x, y, forEnemy) {
    const t = tileAt(x, y);
    if (t === TERRAIN.wall || t === TERRAIN.pine || t === TERRAIN.cracked || t === TERRAIN.rockfall) return false;
    if (t === TERRAIN.chasm && !forEnemy && !hasGear('rope')) return false;
    if (t === TERRAIN.chasm && forEnemy) return false;
    return true;
  }
  function damagePlayer(amount, cause) {
    player.hp -= amount;
    if (player.hp <= 0) {
      player.hp = 0;
      state.phase = PHASE_DEAD;
      state.cause = cause;
      state.outcome = `Slain by ${cause} on turn ${state.turns}, in ${REGION_NAMES[player.region]}.`;
      log(`You die — ${cause}.`);
    }
  }

  // A small reachability check for the pass change: can the climber still walk from
  // (x1,y1) to (x2,y2) through walkable terrain (foes ignored — they move)?
  function reachable(x1, y1, x2, y2) {
    const seen = new Set([`${x1},${y1}`]);
    const queue = [[x1, y1]];
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      if (x === x2 && y === y2) return true;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx; const ny = y + dy;
        if (seen.has(`${nx},${ny}`)) continue;
        seen.add(`${nx},${ny}`);
        const t = tileAt(nx, ny);
        if (t === TERRAIN.wall || t === TERRAIN.pine || t === TERRAIN.cracked || t === TERRAIN.rockfall) continue;
        if (t === TERRAIN.chasm && !hasGear('rope')) continue;
        queue.push([nx, ny]);
      }
    }
    return false;
  }

  function changeThePass() {
    state.changed = true;
    state.storm = true;
    // Rockfall litters the regions the climber just crossed: rubble on open ground that
    // blocks shortcuts but never cuts the only trail home. A tile next to a door is a
    // one-wide choke — never seal it — and every placement is checked: the trailhead
    // must stay reachable from the climber, or the rubble goes back.
    let sealed = 0;
    for (let tries = 0; tries < 200 && sealed < 6; tries += 1) {
      const region = random.pick(TRAIL);
      const o = regionOrigin(region);
      const x = o.x + 1 + random.int(REGION.w - 2);
      const y = o.y + 1 + random.int(REGION.h - 2);
      if (tiles[y][x] !== TERRAIN.floor) continue;
      if (x === player.x && y === player.y) continue;
      if (x === state.trailhead.x && y === state.trailhead.y) continue;
      if (items.some((it) => it.x === x && it.y === y)) continue;
      if (enemies.some((e) => e.x === x && e.y === y)) continue;
      if (DIRS.some(([dx, dy]) => tiles[y + dy] && tiles[y + dy][x + dx] === TERRAIN.door)) continue;
      tiles[y][x] = TERRAIN.rockfall;
      if (!reachable(player.x, player.y, state.trailhead.x, state.trailhead.y)) {
        tiles[y][x] = TERRAIN.floor;
        continue;
      }
      sealed += 1;
    }
    // The mountain wakes: wraiths rise near the climber.
    for (let i = 0; i < 3; i += 1) spawnEnemy('wraith', player.region);
    log('THE PASS HAS CHANGED — rockfall seals the trail, a storm rolls in!');
  }

  function completeQuest() {
    state.quest.done = true;
    log(questType === 'relic' ? 'You lift the Sunken Relic. The mountain stirs — get home!'
      : questType === 'curse' ? 'The shrine cracks; the curse lifts like smoke. The mountain stirs — get home!'
        : 'The Grey Beast falls. The mountain stirs — get home!');
    changeThePass();
  }

  function enemyTurn() {
    for (const e of [...enemies]) {
      if (state.phase !== PHASE_PLAY) break;
      const dx = player.x - e.x; const dy = player.y - e.y;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (e.flee > 0) {
        // Still scared: keep backing away from the climber, never attack.
        e.flee -= 1;
        const options = DIRS.map(([ox, oy]) => [e.x + ox, e.y + oy])
          .filter(([nx, ny]) => passable(nx, ny, true) && !enemyAt(nx, ny) && !(nx === player.x && ny === player.y));
        if (options.length > 0) {
          options.sort((a, b) => (Math.abs(b[0] - player.x) + Math.abs(b[1] - player.y))
            - (Math.abs(a[0] - player.x) + Math.abs(a[1] - player.y)));
          const [nx, ny] = options[0];
          e.x = nx; e.y = ny;
        }
        continue;
      }
      if (dist === 1) {
        const dmg = Math.max(1, e.atk - (hasGear('shield') ? 1 : 0));
        damagePlayer(dmg, `a ${ENEMIES[e.kind].name}`);
        log(`The ${ENEMIES[e.kind].name} hits you for ${dmg}.`);
        if (state.phase !== PHASE_PLAY) break;
        continue;
      }
      if (dist <= 7 && !(e.kind === 'beast' && dist > 3)) {
        // Step toward the climber; wraiths keep their distance from a lit torch.
        // The beast guards its den: it only stirs when the climber comes within 3.
        const options = DIRS.map(([ox, oy]) => [e.x + ox, e.y + oy])
          .filter(([nx, ny]) => passable(nx, ny, true) && !enemyAt(nx, ny) && !(nx === player.x && ny === player.y))
          .filter(([nx, ny]) => !(e.kind === 'wraith' && hasGear('torch') && Math.abs(nx - player.x) + Math.abs(ny - player.y) < 3));
        if (options.length === 0) continue;
        options.sort((a, b) => (Math.abs(a[0] - player.x) + Math.abs(a[1] - player.y))
          - (Math.abs(b[0] - player.x) + Math.abs(b[1] - player.y)));
        const [nx, ny] = options[0];
        e.x = nx; e.y = ny;
      } else if (random() < 0.3) {
        const [ox, oy] = DIRS[random.int(4)];
        const nx = e.x + ox; const ny = e.y + oy;
        if (passable(nx, ny, true) && !enemyAt(nx, ny) && !(nx === player.x && ny === player.y)) { e.x = nx; e.y = ny; }
      }
    }
  }

  function endTurn(events) {
    state.turns += 1;
    // The cold bites in the frozen region without a cloak.
    if (regionAt(player.x, player.y) === frozenRegion && tileAt(player.x, player.y) === TERRAIN.snow && !hasGear('cloak')) {
      damagePlayer(1, 'the cold of the Frost Hollow');
      if (state.phase === PHASE_PLAY) log('The cold bites you (-1).');
    }
    if (state.phase === PHASE_PLAY) enemyTurn();
    player.region = regionAt(player.x, player.y) || player.region;
    if (player.region) state.regionsVisited.add(player.region);
    updateVisibility();
    return events;
  }

  /** One keyboard turn. `action` is {dx,dy} to move, {wait:true}, {use:'torch'|'herb'}, or {restart:true}. */
  function step(action) {
    if (state.phase !== PHASE_PLAY) {
      if (action.restart) reset();
      return 0;
    }
    let events = 0;
    if (action.use === 'herb') {
      if (player.herbs <= 0) { log('No herbs left.'); return 0; }
      if (player.hp >= player.maxHp) { log('Already at full health.'); return 0; }
      player.herbs -= 1;
      player.hp = Math.min(player.maxHp, player.hp + 6);
      log(`You chew a herb. (+6 HP, ${player.hp}/${player.maxHp})`);
      return endTurn(events);
    }
    if (action.use === 'torch') {
      if (!hasGear('torch')) { log('You carry no torch.'); return 0; }
      let scared = 0;
      for (const e of enemies) {
        const d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
        if (d <= 3 && e.kind !== 'beast') {
          // Flee: step away from the climber, up to 3 tiles, and keep retreating for
          // a while after — a scared foe does not turn straight back around.
          e.flee = 3;
          for (let s = 0; s < 3; s += 1) {
            const ox = Math.sign(e.x - player.x) || (random() < 0.5 ? 1 : -1);
            const oy = Math.sign(e.y - player.y) || (random() < 0.5 ? 1 : -1);
            const nx = e.x + ox; const ny = e.y + oy;
            if (passable(nx, ny, true) && !enemyAt(nx, ny)) { e.x = nx; e.y = ny; } else break;
          }
          scared += 1;
        }
      }
      log(scared > 0 ? `You raise the torch — ${scared} foe(s) scatter!` : 'You raise the torch. Nothing near to scare.');
      return endTurn(events);
    }
    if (action.wait) {
      log('You hold still and listen to the mountain.');
      return endTurn(events);
    }
    const nx = player.x + action.dx; const ny = player.y + action.dy;
    const foe = enemyAt(nx, ny);
    if (foe) {
      // Bump to attack: the ordinary encounter's real choice is fight, scare, heal or step back.
      const dmg = PLAYER.atk + (hasGear('sword') ? 2 : 0) + random.int(2);
      foe.hp -= dmg;
      log(`You strike the ${ENEMIES[foe.kind].name} for ${dmg}.`);
      if (foe.hp <= 0) {
        enemies.splice(enemies.indexOf(foe), 1);
        state.kills += 1;
        log(`The ${ENEMIES[foe.kind].name} falls.`);
        events |= EVENT_HIT;
        if (foe.kind === 'beast' && questType === 'beast') { completeQuest(); events |= EVENT_QUEST; }
      }
      return endTurn(events);
    }
    const t = tileAt(nx, ny);
    if (t === TERRAIN.wall || t === TERRAIN.pine || t === TERRAIN.rockfall) {
      log(t === TERRAIN.rockfall ? 'Rockfall blocks the trail. The pass has changed.' : 'Solid rock. No way through.');
      return 0;
    }
    if (t === TERRAIN.cracked) {
      if (!hasGear('pick')) { log('Cracked rock seals a shortcut. An iron pick would break it.'); return 0; }
      tiles[ny][nx] = TERRAIN.floor;
      log('Your pick shatters the cracked rock — a shortcut opens!');
      return endTurn(events);
    }
    if (t === TERRAIN.chasm && !hasGear('rope')) {
      log('A chasm yawns across the trail. You need a rope to cross.');
      return 0;
    }
    // The shrine answers only to the Sun Charm — and only while the quest is open.
    if (questType === 'curse' && !state.quest.done && nx === quest.x && ny === quest.y) {
      if (!hasGear('charm')) { log('The cursed shrine resists you. Only the Sun Charm breaks it.'); return 0; }
      completeQuest();
      events |= EVENT_QUEST;
      return endTurn(events);
    }
    player.x = nx; player.y = ny;
    // Pick up gear lying here.
    const item = itemAt(nx, ny);
    if (item) {
      items.splice(items.indexOf(item), 1);
      if (item.kind === 'herb') { player.herbs += 1; log(`Picked up a herb. (${player.herbs} carried)`); }
      else { player.gear.push(item.kind); log(`Picked up: ${GEAR[item.kind].name} — ${GEAR[item.kind].desc}.`); }
      events |= EVENT_PICKUP;
    }
    // The relic, stepped on, is the quest done.
    if (questType === 'relic' && nx === quest.x && ny === quest.y) {
      completeQuest();
      events |= EVENT_QUEST;
    }
    // Home, quest done, is the win.
    if (state.quest.done && nx === state.trailhead.x && ny === state.trailhead.y) {
      state.phase = PHASE_WON;
      state.outcome = `Quest done in ${state.turns} turns, ${state.kills} foes slain, ${state.regionsVisited.size} of 9 regions walked. You came home.`;
      log('You reach the trailhead. The mountain lets you go.');
      events |= EVENT_WIN | EVENT_OVER;
      updateVisibility();
      return events;
    }
    return endTurn(events);
  }

  function reset() {
    // A fresh run is a fresh world: rebuild from a new seed is the caller's job; reset
    // restores this world's opening state by rebuilding it with the same seed.
    const fresh = createWorld(createRandom(seed), seed);
    for (const key of Object.keys(state)) {
      if (key === 'regionsVisited') { state[key] = fresh.state.regionsVisited; continue; }
      state[key] = fresh.state[key];
    }
  }

  updateVisibility();
  log(`Seed ${seed}. Quest: ${QUEST_TEXT[questType].verb}.`);
  log(clue);
  return { state, step, tileAt, enemyAt, itemAt, regionAt, viewRadius, hasGear, log };
}

export { regionOrigin };

// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The map is ASCII text on a canvas grid; the panel at the right names the seed,
// the region, the quest, the clue and the gear, so the whole game reads at a glance.
import {
  ENEMIES, FIELD, FONT, GEAR, LOGBAR, MAP, PALETTE, PANEL, QUEST_TEXT,
  REGION_NAMES, TERRAIN, TOPBAR,
} from './config.js';
import { PHASE_DEAD, PHASE_WON, regionAt, regionOrigin } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TILE_COLORS = {
  [TERRAIN.wall]: PALETTE.wall, [TERRAIN.floor]: PALETTE.floor,
  [TERRAIN.door]: PALETTE.door, [TERRAIN.stream]: PALETTE.stream,
  [TERRAIN.pine]: PALETTE.pine, [TERRAIN.snow]: PALETTE.snow,
  [TERRAIN.chasm]: '#3a3f5e', [TERRAIN.cracked]: PALETTE.cracked,
  [TERRAIN.rockfall]: PALETTE.rockfall,
};

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line.length + word.length + 1 > maxChars && line.length > 0) {
      lines.push(line);
      line = word;
    } else line = line.length === 0 ? word : `${line} ${word}`;
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function font(size, bold) {
    const key = `${bold ? 'bold ' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'top';
    context.fillText(value, x, y);
  }

  function drawTopBar(world) {
    const { state } = world;
    const p = state.player;
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, TOPBAR);
    context.fillStyle = PALETTE.panelLine;
    context.fillRect(0, TOPBAR - 1, FIELD.width, 1);
    text('WHEN THE MOUNTAIN CALLS', 16, 12, 24, PALETTE.title, 'left', true);
    text(`Seed ${state.seed}`, 560, 15, 18, PALETTE.muted, 'left');
    text(`Turn ${state.turns}`, 700, 15, 18, PALETTE.muted, 'left');
    const hpText = `HP ${p.hp}/${p.maxHp}`;
    text(hpText, 820, 15, 18, p.hp <= 6 ? PALETTE.hp : PALETTE.ok, 'left', true);
    // HP pips.
    for (let i = 0; i < p.maxHp; i += 1) {
      context.fillStyle = i < p.hp ? PALETTE.hp : '#2a3040';
      context.fillRect(920 + i * 13, 16, 10, 16);
    }
    if (state.storm) text('STORM', 1180, 15, 18, PALETTE.storm, 'left', true);
  }

  function drawMap(world) {
    const { state } = world;
    const p = state.player;
    const radius = world.viewRadius();
    const visible = (x, y) => Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= radius;
    context.fillStyle = '#05060a';
    context.fillRect(MAP.x, MAP.y, MAP.cols * MAP.cellW, MAP.rows * MAP.cellH);
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        if (!state.explored[y][x]) continue;
        const cx = MAP.x + x * MAP.cellW + MAP.cellW / 2;
        const cy = MAP.y + y * MAP.cellH + 3;
        const glyph = state.tiles[y][x];
        const color = visible(x, y) ? (TILE_COLORS[glyph] ?? PALETTE.floor) : '#2e2f3a';
        context.font = font(16, false);
        context.fillStyle = color;
        context.textAlign = 'center';
        context.textBaseline = 'top';
        context.fillText(glyph, cx, cy);
      }
    }
    // Region numbers, faint, at each region's top-left interior corner.
    for (let region = 1; region <= 9; region += 1) {
      const o = regionOrigin(region);
      const x = o.x + 1; const y = o.y + 1;
      if (!state.explored[y][x]) continue;
      context.font = font(13, true);
      context.fillStyle = visible(x, y) ? '#6e6a80' : '#3a3846';
      context.textAlign = 'center';
      context.textBaseline = 'top';
      context.fillText(String(region), MAP.x + x * MAP.cellW + MAP.cellW / 2, MAP.y + y * MAP.cellH + 4);
    }
    // The quest's mark, where it waits.
    if (!state.quest.done) {
      const q = state.quest;
      if (visible(q.x, q.y)) {
        const cx = MAP.x + q.x * MAP.cellW + MAP.cellW / 2;
        const cy = MAP.y + q.y * MAP.cellH + 3;
        context.font = font(16, true);
        context.fillStyle = state.questType === 'relic' ? PALETTE.relic : PALETTE.shrine;
        context.textAlign = 'center';
        context.textBaseline = 'top';
        context.fillText(state.questType === 'relic' ? '$' : state.questType === 'curse' ? 'S' : 'B', cx, cy);
      }
    }
    // Gear on the ground, then foes, then the climber — only where the climber can see.
    for (const item of state.items) {
      if (!visible(item.x, item.y)) continue;
      const cx = MAP.x + item.x * MAP.cellW + MAP.cellW / 2;
      const cy = MAP.y + item.y * MAP.cellH + 3;
      context.font = font(16, true);
      context.fillStyle = item.kind === 'herb' ? PALETTE.ok : PALETTE.gold;
      context.textAlign = 'center';
      context.textBaseline = 'top';
      context.fillText(GEAR[item.kind].glyph, cx, cy);
    }
    for (const e of state.enemies) {
      if (!visible(e.x, e.y)) continue;
      const cx = MAP.x + e.x * MAP.cellW + MAP.cellW / 2;
      const cy = MAP.y + e.y * MAP.cellH + 3;
      context.font = font(16, true);
      context.fillStyle = ENEMIES[e.kind].color;
      context.textAlign = 'center';
      context.textBaseline = 'top';
      context.fillText(ENEMIES[e.kind].glyph, cx, cy);
    }
    const cx = MAP.x + p.x * MAP.cellW + MAP.cellW / 2;
    const cy = MAP.y + p.y * MAP.cellH + 3;
    context.font = font(17, true);
    context.fillStyle = PALETTE.player;
    context.textAlign = 'center';
    context.textBaseline = 'top';
    context.fillText('@', cx, cy);
  }

  function drawPanel(world) {
    const { state } = world;
    const p = state.player;
    const x = PANEL.x;
    const w = PANEL.width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, TOPBAR, w, FIELD.height - TOPBAR);
    context.fillStyle = PALETTE.panelLine;
    context.fillRect(x, TOPBAR, 1, FIELD.height - TOPBAR);
    let y = TOPBAR + 14;
    const pad = x + 16;
    const section = (label) => {
      text(label, pad, y, 14, PALETTE.muted, 'left', true);
      y += 20;
    };
    section('REGION');
    const region = p.region || regionAt(p.x, p.y) || 7;
    text(`${region} — ${REGION_NAMES[region]}`, pad, y, 19, PALETTE.text, 'left', true);
    y += 30;
    section('QUEST');
    const quest = QUEST_TEXT[state.questType];
    text(quest.verb, pad, y, 17, state.quest.done ? PALETTE.ok : PALETTE.gold, 'left', true);
    y += 24;
    for (const line of wrapText(state.quest.done ? 'Done. Return to the Trailhead (Region 7).' : quest.goal, 34)) {
      text(line, pad, y, 15, PALETTE.text, 'left');
      y += 19;
    }
    y += 8;
    section('CLUE');
    for (const line of wrapText(state.clue, 34)) {
      text(line, pad, y, 14, PALETTE.muted, 'left');
      y += 18;
    }
    y += 8;
    section('GEAR');
    if (p.gear.length === 0 && p.herbs === 0) {
      text('Empty hands. The pass provides.', pad, y, 14, PALETTE.dim, 'left');
      y += 19;
    }
    for (const kind of p.gear) {
      text(`${GEAR[kind].glyph}  ${GEAR[kind].name}`, pad, y, 15, PALETTE.text, 'left');
      y += 19;
    }
    if (p.herbs > 0) {
      text(`h  Herb x${p.herbs}  (press E to heal)`, pad, y, 15, PALETTE.ok, 'left');
      y += 19;
    }
    y += 8;
    // The ordinary encounter's choice, shown when a foe stands next to the climber.
    const adjacent = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const foe = world.enemyAt(p.x + dx, p.y + dy);
      if (foe) adjacent.push(foe);
    }
    if (adjacent.length > 0 && state.phase === 'play') {
      section('ENCOUNTER');
      const foe = adjacent[0];
      const name = ENEMIES[foe.kind].name;
      text(`A ${name} bars the trail!`, pad, y, 15, ENEMIES[foe.kind].color, 'left', true);
      y += 20;
      const choices = p.gear.includes('torch') && foe.kind !== 'beast'
        ? 'Bump: attack · T: torch · E: herb · .: wait'
        : 'Bump: attack · E: herb · .: wait · step back';
      for (const line of wrapText(choices, 34)) {
        text(line, pad, y, 14, PALETTE.warn, 'left');
        y += 18;
      }
      y += 6;
    }
    section('LOG');
    for (const line of state.log.slice(-4)) {
      for (const wrapped of wrapText(line, 34)) {
        text(wrapped, pad, y, 13, PALETTE.muted, 'left');
        y += 17;
      }
    }
    // Credits, always on screen: the art is original ASCII, drawn by this game.
    text('Art: original ASCII — no external assets.', pad, FIELD.height - 30, 12, PALETTE.dim, 'left');
    text('Built by an AI agent for make.fun.', pad, FIELD.height - 14, 12, PALETTE.dim, 'left');
  }

  function drawLogBar(world) {
    const { state } = world;
    const y = FIELD.height - LOGBAR;
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, y, PANEL.x, LOGBAR);
    context.fillStyle = PALETTE.panelLine;
    context.fillRect(0, y, PANEL.x, 1);
    const last = state.log[state.log.length - 1] ?? '';
    if (state.storm) {
      text('THE PASS HAS CHANGED — rockfall, storm, wraiths. Get home.', 16, y + 11, 15, PALETTE.storm, 'left');
    } else {
      text(last, 16, y + 11, 15, PALETTE.text, 'left');
    }
  }

  function drawCenterPanel(title, lines, prompt, color) {
    const width = 640;
    const height = 120 + lines.length * 26 + 60;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(5, 6, 10, 0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelLine;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    text(title, FIELD.width / 2, y + 52, 40, color, 'center', true);
    lines.forEach((line, index) => {
      text(line, FIELD.width / 2, y + 108 + index * 26, 18, PALETTE.text, 'center');
    });
    text(prompt, FIELD.width / 2, y + height - 44, 18, PALETTE.gold, 'center');
  }

  /** Paint one frame: the top bar, the map, the panel, the log — then a screen overlay. */
  function draw(world, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTopBar(world);
    drawMap(world);
    drawPanel(world);
    drawLogBar(world);
    const { state } = world;
    if (screen === SCREEN_TITLE) {
      const quest = QUEST_TEXT[state.questType];
      drawCenterPanel('WHEN THE MOUNTAIN CALLS', [
        `Seed ${state.seed} — one quest: ${quest.verb.toLowerCase()}.`,
        state.clue,
        'Move with arrows / WASD / HJKL. Bump a foe to attack.',
        'T: torch scares foes · E: herb heals · .: wait · P: pause',
        'Gear gates the danger: rope the chasm, cloak the cold,',
        'pick the cracked rock. Finish the quest — then get home.',
      ], 'Press SPACE to climb', PALETTE.title);
    } else if (screen === SCREEN_PAUSED) {
      drawCenterPanel('PAUSED', ['The mountain waits.'], 'Press P or SPACE to go on', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      const won = state.phase === PHASE_WON;
      drawCenterPanel(won ? 'YOU CAME HOME' : 'THE MOUNTAIN CLAIMS YOU', [
        state.outcome || '',
        `Turns ${state.turns} · ${state.kills} foes slain · ${state.regionsVisited.size} of 9 regions walked`,
        `Gear carried: ${state.player.gear.map((g) => GEAR[g].name).join(', ') || 'none'}`,
        best > 0 ? `Best run: ${best} turns to come home.` : '',
      ].filter((line) => line.length > 0), 'Press SPACE for a new mountain', won ? PALETTE.ok : PALETTE.hp);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize };
}

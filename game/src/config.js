// Every tuning number, colour, name and text string in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size.
export const FIELD = { width: 1280, height: 720 };

// The ASCII map: 64 columns x 30 rows, drawn in the left 960 px; the right 320 px is the
// dossier panel (seed, region, quest, clue, gear, log). One cell is 15 x 21 px.
export const MAP = { cols: 64, rows: 30, cellW: 15, cellH: 21, x: 0, y: 48 };
export const PANEL = { x: 960, width: 320 };
export const TOPBAR = 48;
export const LOGBAR = 42;

// The pass is a 3x3 grid of regions. Region size 20x8 with 2-wide vertical gaps and
// 3-tall horizontal gaps: 3*20 + 2*2 = 64 columns, 3*8 + 2*3 = 30 rows.
export const REGION = { w: 20, h: 8, gapX: 2, gapY: 3, cols: 3, rows: 3 };
// Trail order through the pass (the snake a climber walks): trailhead 7, up to summit 3.
export const TRAIL = [7, 8, 9, 6, 5, 4, 1, 2, 3];
export const REGION_NAMES = {
  1: 'Summit Crags', 2: "Eagle's Roost", 3: 'The Old Watch',
  4: 'Pine Hollow', 5: 'Frost Hollow', 6: 'Goat Track',
  7: 'Trailhead', 8: 'Boulder Field', 9: 'Stonecrop Rise',
};

export const QUEST_TYPES = ['relic', 'curse', 'beast'];
export const QUEST_TEXT = {
  relic: { verb: 'RECOVER THE RELIC', noun: 'the Sunken Relic', goal: 'Find the relic and carry it home' },
  curse: { verb: 'BREAK THE CURSE', noun: 'the Cursed Shrine', goal: 'Break the shrine with the Sun Charm' },
  beast: { verb: 'DRIVE OUT THE BEAST', noun: 'the Grey Beast', goal: 'Slay the beast in its lair' },
};

export const GEAR = {
  torch: { glyph: 't', name: 'Torch', desc: 'Lights the dark; scares wraiths' },
  rope: { glyph: 'r', name: 'Rope', desc: 'Cross the chasm' },
  cloak: { glyph: 'c', name: 'Warm Cloak', desc: 'No cold in the Frost Hollow' },
  pick: { glyph: 'p', name: 'Iron Pick', desc: 'Break cracked rock (bump it)' },
  sword: { glyph: 's', name: 'Sword', desc: '+2 attack' },
  shield: { glyph: 'd', name: 'Shield', desc: '-1 damage taken' },
  charm: { glyph: 'u', name: 'Sun Charm', desc: 'Breaks the cursed shrine' },
  herb: { glyph: 'h', name: 'Herb', desc: 'Heal 6 (press E)' },
};

export const PLAYER = { hp: 20, atk: 3, view: 9 };

export const ENEMIES = {
  imp: { glyph: 'i', name: 'rock imp', hp: 5, atk: 2, color: '#e5534b' },
  wraith: { glyph: 'w', name: 'snow wraith', hp: 7, atk: 3, color: '#7fd4ff' },
  goat: { glyph: 'g', name: 'mountain goat', hp: 6, atk: 2, color: '#c98f4e' },
  beast: { glyph: 'B', name: 'Grey Beast', hp: 14, atk: 3, color: '#d07fd4' },
};

// Terrain glyphs. '#' wall, '.' floor, '+' door, '~' stream, '^' pine (blocks),
// '*' snow (cold without cloak), '=' chasm (needs rope), 'R' cracked rock (needs pick),
// 'x' rockfall (appears on the way back, blocks forever).
export const TERRAIN = {
  wall: '#', floor: '.', door: '+', stream: '~', pine: '^',
  snow: '*', chasm: '=', cracked: 'R', rockfall: 'x',
};

export const PALETTE = {
  backdrop: '#0d0f14', panel: '#141821', panelLine: '#2a3040',
  text: '#e8e4d8', muted: '#9a94a8', dim: '#5c5a6e', gold: '#f2c94c',
  hp: '#e5534b', ok: '#7fd48a', warn: '#f2a94c',
  floor: '#8a8fa3', wall: '#4a4f63', door: '#c98f4e', stream: '#4f9fd4',
  pine: '#5da864', snow: '#cfd8e8', chasm: '#1a1a22', cracked: '#b08a5a',
  rockfall: '#6e5a44', player: '#ffd94c', relic: '#ffd94c', shrine: '#c77fd4',
  title: '#ffd94c', storm: '#8fa3c7',
};

export const FONT = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best';

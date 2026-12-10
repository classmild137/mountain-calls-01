// When the Mountain Calls — the entrypoint for this make.fun entry.
//
// The game itself is an original ASCII roguelike that runs offline in a
// desktop browser from static files. One adventurer, drawn as @, crosses a
// seeded mountain pass of nine connected regions, one keyboard turn at a
// time. Each seed deals a single quest — recover the Sunken Relic, break the
// cursed shrine, or drive out the Grey Beast — and a true clue points the
// way. The gear found on the trail gates the danger: a rope crosses the
// chasm, a warm cloak beats the cold of the Frost Hollow, an iron pick
// breaks cracked rock, a torch scares wraiths. Finishing the quest changes
// the pass behind you — rockfall, storm, fresh wraiths — and you must walk
// home. Death ends the run, and the run reports its outcome.
//
// This file does only the handoff. It copies game/ and screenshots/ from
// beside itself into the output directory, then asks the kit's vendored
// library to write the dossier (makefun/dossier/v1) from what landed
// there. The game code lives in game/src/*.js; nothing of it is inlined
// here, so this file stays small and the dossier's transcript credit for
// the game stays with the files that actually hold it.
//
// Run it locally (Node 22+, standard library only, no build, no install):
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// With MAKEFUN_OUTPUT_DIR unset the output directory is /output.

import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// ---------------------------------------------------------------- caps
//
// The bounty scorer's caps for this entry (the gate's own numbers): the
// dossier text may hold 163840 bytes; at most 4 screenshots, each at most
// 262144 bytes; game/ may hold at most 993 entries totalling at most
// 50331648 bytes, with no path longer than 1000 bytes. They are passed
// through whole, so this program refuses exactly where the scorer would.

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

/** The folders beside this file that make up the entry. */
const HANDED_OVER = ['game', 'screenshots'] as const;

// ---------------------------------------------------------------- paths

/** Where this file lives, so game/ and screenshots/ are found beside it. */
const HERE = dirname(fileURLToPath(import.meta.url));

/** The output directory: MAKEFUN_OUTPUT_DIR, else /output. */
function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  return fromEnv !== undefined && fromEnv !== '' ? fromEnv : '/output';
}

// ---------------------------------------------------------------- copying

/** Copy one folder tree onto another, creating directories as needed. */
function copyFolder(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  let copied = 0;
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      copied += copyFolder(src, dst);
    } else if (entry.isFile()) {
      copyFileSync(src, dst);
      copied++;
    }
    // Anything else (a link, a socket) is left behind: the dossier
    // refuses special files under game/, so they must never be copied in.
  }
  return copied;
}

/** Clear the pieces of a previous run this program owns, so stale files cannot leak into the dossier. */
function clearPrevious(outDir: string): void {
  for (const name of [...HANDED_OVER, 'dossier.json']) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- refusal audit
//
// When buildDossier refuses, the scorer's message alone does not say
// which file broke which cap. This walk re-measures the output tree with
// the same caps and names the offenders, so a refusal is actionable.
// It is a plain directory walk of the writer's own making — it reads no
// kit code and shares no lines with it.

interface WalkedEntry {
  /** Path relative to the walked root, with / separators. */
  rel: string;
  isDir: boolean;
  bytes: number;
}

function walkTree(root: string, rel = ''): WalkedEntry[] {
  const out: WalkedEntry[] = [];
  let names: string[];
  try {
    names = readdirSync(rel === '' ? root : join(root, rel));
  } catch {
    return out;
  }
  for (const name of names) {
    const childRel = rel === '' ? name : `${rel}/${name}`;
    let st;
    try {
      st = lstatSync(join(root, childRel));
    } catch {
      out.push({ rel: childRel, isDir: false, bytes: -1 });
      continue;
    }
    if (st.isDirectory()) {
      out.push({ rel: childRel, isDir: true, bytes: 0 });
      out.push(...walkTree(root, childRel));
    } else {
      out.push({ rel: childRel, isDir: false, bytes: st.size });
    }
  }
  return out;
}

/** The extensions the dossier treats as source text. */
const SOURCE_EXTS = new Set(['html', 'js', 'mjs', 'css', 'glsl', 'vert', 'frag', 'wgsl', 'json']);

/** Whether a game path is dossier source (not vendored, not generated). */
function isDossierSource(rel: string): boolean {
  const segs = rel.split('/');
  if (segs.includes('vendor')) return false;
  const base = segs[segs.length - 1] ?? '';
  if (/\.min\.(?:js|mjs|css)$/i.test(base)) return false;
  const ext = base.slice(base.lastIndexOf('.') + 1).toLowerCase();
  return SOURCE_EXTS.has(ext);
}

/** One line per problem found, each naming the cap it breaks. */
function auditOutput(outDir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(outDir, 'game');
  if (!existsSync(gameDir)) {
    problems.push('MISSING: game/ — no game directory in the output');
  } else {
    const entries = walkTree(gameDir);
    const files = entries.filter((e) => !e.isDir);
    const totalBytes = files.reduce((n, f) => n + Math.max(0, f.bytes), 0);
    if (entries.length > CAPS.game_max_files) {
      problems.push(
        `OVER game_max_files: game/ holds ${entries.length} files and directories, cap ${CAPS.game_max_files}`,
      );
    }
    if (totalBytes > CAPS.game_max_bytes) {
      problems.push(`OVER game_max_bytes: game/ files total ${totalBytes} bytes, cap ${CAPS.game_max_bytes}`);
    }
    for (const e of entries) {
      if (Buffer.byteLength(e.rel, 'utf8') > CAPS.game_path_max_bytes) {
        problems.push(
          `OVER game_path_max_bytes: game/${e.rel} is ${Buffer.byteLength(e.rel, 'utf8')} bytes long, cap ${CAPS.game_path_max_bytes}`,
        );
      }
    }
    const index = files.find((f) => f.rel === 'index.html');
    if (index === undefined) {
      problems.push('MISSING: game/index.html — the game page is required');
    } else if (index.bytes > 1024 * 1024) {
      problems.push(`OVER index.html cap: game/index.html is ${index.bytes} bytes, cap ${1024 * 1024}`);
    }
    // Lower bound on the dossier text: the source files alone, before
    // headers and fences. Over it here means over it for real.
    const sourceBytes = files.filter((f) => isDossierSource(f.rel)).reduce((n, f) => n + f.bytes, 0);
    if (sourceBytes > CAPS.text_max_bytes) {
      problems.push(
        `OVER text_max_bytes: game/ source files alone are ${sourceBytes} bytes, cap ${CAPS.text_max_bytes}`,
      );
    }
  }
  const shotsDir = join(outDir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('MISSING: screenshots/ — no screenshots directory in the output');
  } else {
    const entries = walkTree(shotsDir).filter((e) => !e.isDir && !e.rel.startsWith('.'));
    const images = entries.filter((e) => /\.(?:png|jpe?g)$/i.test(e.rel));
    if (images.length === 0) {
      problems.push('MISSING: screenshots/ holds no PNG or JPEG image');
    }
    if (images.length > CAPS.screenshots.max) {
      problems.push(
        `OVER screenshots.max: ${images.length} images (${images.map((i) => i.rel).join(', ')}), cap ${CAPS.screenshots.max}`,
      );
    }
    for (const img of images) {
      if (img.bytes > CAPS.screenshots.max_bytes) {
        problems.push(
          `OVER screenshots.max_bytes: screenshots/${img.rel} is ${img.bytes} bytes, cap ${CAPS.screenshots.max_bytes}`,
        );
      }
    }
    for (const other of entries.filter((e) => !images.includes(e))) {
      problems.push(`NOTE: screenshots/${other.rel} is not a PNG or JPEG and is ignored by the dossier`);
    }
  }
  return problems;
}

/** Print the refusal: what the library said, then what the audit found. */
function reportRefusal(err: DossierError, outDir: string): void {
  console.error('Refused: the dossier could not be built from this output.');
  console.error(`  library: ${err.message}`);
  if (err.limit !== null) console.error(`  cap: ${err.limit}`);
  const found = auditOutput(outDir);
  if (found.length === 0) {
    console.error('  audit: the output tree measures inside every cap — the refusal came from the input itself.');
  } else {
    console.error('  audit:');
    for (const line of found) console.error(`    ${line}`);
  }
}

// ---------------------------------------------------------------- main

function main(): void {
  const outDir = outputDir();
  mkdirSync(outDir, { recursive: true });
  clearPrevious(outDir);
  let copied = 0;
  for (const folder of HANDED_OVER) {
    copied += copyFolder(join(HERE, folder), join(outDir, folder));
  }
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      reportRefusal(err, outDir);
      process.exit(1);
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`Wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes) from ${copied} copied files.`);
}

main();

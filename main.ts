// GOBBLE & GO! — the hand-in program for turkey-run-game-01.
//
// The playable game is not built here and has no build step: it is the static
// tree in ./game, fifteen ES modules plus one index.html, loaded straight by the
// browser. Everything the game draws is painted at run time with Canvas 2D and
// every sound is synthesised with Web Audio, so there are no image, font or
// audio files to ship and nothing is fetched from the network.
//
// What this file does, in order:
//   1. works out where the entry should land (/output in the grader's container,
//      or whatever MAKEFUN_OUTPUT_DIR points at when run by hand);
//   2. refuses to continue if the playable files are not where they should be,
//      so a broken tree fails loudly here instead of producing an empty entry;
//   3. copies game/ and screenshots/ into that directory;
//   4. checks the copy really arrived, then writes dossier.json — the summary of
//      the entry that the judge reads — using the vendored make.fun library.
//
// Run it by hand with:  MAKEFUN_OUTPUT_DIR=out node main.ts
// The game itself is served locally with:  node serve.ts  (http://localhost:8080)

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** This repository's root: everything below is resolved from it, not from cwd. */
const root = fileURLToPath(new URL('.', import.meta.url));

/** Where the entry is assembled. /output inside the grader, overridable locally. */
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The files that must exist for an entry to be worth handing in at all. */
const REQUIRED = ['game/index.html', 'game/src/main.js', 'screenshots'];

/**
 * The dossier's own limits, passed straight through to the vendored builder so a
 * file it would refuse is refused here first. Only text_max_bytes shapes the
 * output; the rest are the caps the builder enforces on the images and on game/.
 */
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** A .jpg, .jpeg or .png, which is all the screenshot field accepts. */
const SHOT = /\.(jpe?g|png)$/i;

function fail(message) {
  process.stderr.write(`main.ts: ${message}\n`);
  process.exit(1);
}

// --- 1. Everything the entry needs must be present before anything is copied ---
for (const relative of REQUIRED) {
  if (!existsSync(join(root, relative))) fail(`missing ${relative} — is this the repository root?`);
}

// A stale dossier left in the output directory would be handed in beside the
// freshly built one, so it is removed first. This matters when someone runs the
// program twice into the same MAKEFUN_OUTPUT_DIR while iterating.
if (existsSync(join(outDir, 'dossier.json'))) rmSync(join(outDir, 'dossier.json'));

// The screenshots are the entry's face to the judge, so an empty folder is a
// defect worth stopping for rather than shipping.
const shots = readdirSync(join(root, 'screenshots')).filter((name) => SHOT.test(name));
if (shots.length === 0) fail('screenshots/ holds no .jpg or .png — the entry needs 3 or 4 real frames');
if (shots.length > CAPS.screenshots.max) {
  fail(`screenshots/ holds ${shots.length} images; the cap is ${CAPS.screenshots.max}`);
}

// --- 2. Assemble the entry ---------------------------------------------------
mkdirSync(outDir, { recursive: true });

// game/ is copied whole: index.html, its modules and nothing else. There is no
// node_modules, no map file and no generated asset to exclude.
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });

mkdirSync(join(outDir, 'screenshots'), { recursive: true });
for (const name of shots) {
  cpSync(join(root, 'screenshots', name), join(outDir, 'screenshots', name));
}

// --- 3. Prove the copy landed before writing anything that describes it -------
for (const relative of ['game/index.html', 'game/src/main.js', 'game/src/app.js']) {
  if (!existsSync(join(outDir, relative))) fail(`the copy did not produce ${relative}`);
}
if (readdirSync(join(outDir, 'screenshots')).filter((name) => SHOT.test(name)).length !== shots.length) {
  fail('the copied screenshots do not match what is in screenshots/');
}

// --- 4. The dossier, built from the assembled tree ---------------------------
// The builder walks out/game to list the source, embeds the screenshots (the
// first by name is the cover) and truncates its text at the byte cap above, so
// it has to run after the copy, over the copy.
const dossier = buildDossier(outDir, CAPS);
writeFileSync(join(outDir, 'dossier.json'), dossier);

process.stdout.write(
  `main.ts: entry assembled in ${outDir} — ${shots.length} screenshots, dossier ${dossier.byteLength} bytes\n`,
);

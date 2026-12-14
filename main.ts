// EMBERLEDGER — Spend Momentum, Redraw the Battlefield.
// Hand-in entry for the make.fun turn-based tactics bounty (Node 22, stdlib only).
//
// The game itself is static: game/index.html plus its ES modules, no libraries,
// no network, playable offline in a desktop browser. This file does no gameplay;
// it stages game/ and screenshots/ into the output folder and writes the
// dossier.json summary the judge reads, via the vendored make.fun helper.
//
// Output folder: /output in the grader. Locally, point MAKEFUN_OUTPUT_DIR at a
// scratch folder to rehearse the hand-in, e.g.
//   MAKEFUN_OUTPUT_DIR=/tmp/ember-out node main.ts
// and check /tmp/ember-out/dossier.json before submitting.
//
// EMBERLEDGER in one line: earn Momentum from kills, spend it to raise, flood or
// ignite tiles and redraw the battlefield mid-battle, with every foe intent
// forecast in order — 12 battles, 24 unit types, 84 collection entries.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// Anchor every path to this file's folder so the result does not depend on the
// caller's working directory.
const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fresh staging copy of the playable tree.
mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });

// Screenshots get their folder even if the repo copy is absent, so the dossier
// step reports the missing cover instead of this script crashing first.
const shotsTarget = join(outDir, 'screenshots');
mkdirSync(shotsTarget, { recursive: true });
const shotsSource = join(here, 'screenshots');
if (existsSync(shotsSource)) {
  cpSync(shotsSource, shotsTarget, { recursive: true });
}

// Scorer limits for this bounty. text_max_bytes sizes the dossier text; the
// rest mirror refusals the scorer would make anyway: at most 4 screenshots of
// 256 KiB each, a bounded game tree, and no path under game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log(`EMBERLEDGER dossier written to ${join(outDir, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    // Refused entries exit non-zero with the reason, and leave no dossier
    // behind to be mistaken for a valid hand-in.
    console.error(`EMBERLEDGER entry refused, no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

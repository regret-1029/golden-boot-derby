// main.ts — Golden Boot Derby's hand-in program (Node 22, standard library only).
// It proves the game is deterministic, then copies game/ and screenshots/
// beside this file to /output and writes /output/dossier.json with the
// vendored make.fun library, as the kit starter's main.ts does.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';
import { playScriptedMatch } from './game/src/simulation.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- verification: the scripted match must replay identically ----

function summaryHash(summary) {
  return createHash('sha256').update(JSON.stringify(summary)).digest('hex');
}

function verifyDeterminism() {
  const first = playScriptedMatch(7);
  const second = playScriptedMatch(7);
  const h1 = summaryHash(first.summary);
  const h2 = summaryHash(second.summary);
  if (h1 !== h2) {
    throw new Error(`seed-7 scripted match is not deterministic: ${h1} vs ${h2}`);
  }
  if (first.summary.phase !== 'end' || first.summary.ticks > 20000) {
    throw new Error(`seed-7 scripted match did not finish: ${JSON.stringify(first.summary)}`);
  }
  if (first.summary.scoreBlue + first.summary.scoreRed === 0) {
    throw new Error('seed-7 scripted match ended 0-0: no goal happened');
  }
  // The other check seeds must also finish with a result.
  for (const seed of [42, 99]) {
    const run = playScriptedMatch(seed);
    if (run.summary.phase !== 'end') {
      throw new Error(`seed-${seed} scripted match did not finish: ${JSON.stringify(run.summary)}`);
    }
    if (run.summary.scoreBlue + run.summary.scoreRed === 0) {
      throw new Error(`seed-${seed} scripted match ended 0-0: no goal happened`);
    }
    console.log(`seed ${seed}: BLUE ${run.summary.scoreBlue}–${run.summary.scoreRed} RED (${run.summary.ticks} ticks)`);
  }
  console.log(`seed 7: BLUE ${first.summary.scoreBlue}–${first.summary.scoreRed} RED (${first.summary.ticks} ticks, summary sha256 ${h1})`);
  console.log('determinism: seed-7 replay identical across both runs');
}

// ---- hand-in: copy the game and write the dossier ----

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

verifyDeterminism();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

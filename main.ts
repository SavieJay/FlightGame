// Halcyon Isles hand-in (Node 22, standard library only). The game is the static site in game/
// (index.html, its ES modules and the vendored three.js build), and the screenshots are in
// screenshots/. This program copies both into the output folder and writes dossier.json with
// the kit's unchanged make.fun library, so the judge reads exactly what ships.
//
//   Play locally:  node serve.ts   then open http://localhost:8080
//   Hand in:       mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Copy one folder of the repository into the output, failing loudly if it is missing. */
function handIn(folder: string): void {
  const source = join(repoRoot, folder);
  if (!existsSync(source)) throw new Error(`missing ${folder}/ beside main.ts`);
  cpSync(source, join(outputDir, folder), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
handIn('game');
handIn('screenshots');

const shots = readdirSync(join(outputDir, 'screenshots')).filter((name) => !name.startsWith('.'));
if (shots.length < 3 || shots.length > 4) throw new Error(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);

// The scorer's caps: the dossier text is cut at 160 KiB, at most 4 screenshots of 256 KiB each,
// and game/ within 993 entries, 48 MiB and 1000-byte paths.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

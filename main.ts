// rubiks-cube-solver entry: reads every /input/<id>/cube.txt and writes each /output/<id>/solution.txt, a move
// string that solves it, as short as this entry can make it in this run's node budget. Everything it runs is in
// this repository, and it is deterministic: the search counts nodes, never the clock, and reads nothing but /input.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { moveName } from './model.mjs';
import { solveFacelets } from './solver.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// The whole set shares one wall budget, so each cube gets the same node budget and the search stops at it,
// never at the clock: the same input gives the same answer on every run.
const PER_CUBE = Number(process.env.MAKEFUN_PER_CUBE ?? 2000000);

for (const id of readdirSync(INPUT_DIR).sort()) {
  const text = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8');
  const answer = solveFacelets(text, { budget: PER_CUBE });
  const moves = answer.moves;
  if (moves === null) throw new Error(`${id}: no solution was found at all`);
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}

// Fill in box dimensions ("size": [length, width, depth] in inches, largest first)
// from BoardGameGeek edition pages. Used by the shelf planner.
//   node scripts/fetch-sizes.mjs          # games without a size
//   node scripts/fetch-sizes.mjs --all    # re-check every linked game
import { loadGames, saveGames, bggGameSize } from "./lib.mjs";

const all = process.argv.includes("--all");
const games = await loadGames();
const todo = games.filter((g) => g.bggId && !g.sizeLocked && (all || !g.size));
let found = 0;
for (const g of todo) {
  const hit = await bggGameSize(g.bggId);
  if (hit) {
    g.size = hit.size;
    found++;
    console.log(`✓ ${g.name}: ${hit.size.join(" × ")}″ (${hit.edition})`);
  } else if (!g.size) console.log(`  ${g.name}: no dimensions on BGG`);
}
await saveGames(games);
console.log(`\n${found} sizes added; ${games.filter((g) => !g.size).length} games without a size (the shelf planner estimates those).`);

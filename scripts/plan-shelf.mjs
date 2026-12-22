// Plan where every game goes on the shelf, and write each game's "cubby" (e.g. "B2").
//   node scripts/plan-shelf.mjs
//
// The shelf is described in data/shelf.json: a grid of cubbies (columns × rows, A = top row),
// each cubbyWidth × cubbyHeight inches, and an ordered list of sections. Sections fill
// cubbies in reading order (top-left first). The kids section always goes on the bottom row.
//
// Boxes stand on edge like books, so each box uses its thickness of shelf width. A cubby is
// "full" when the boxes' thicknesses add up to fillLimit × its width; fillLimit is a little
// over 1 because a few small boxes end up lying flat on top. It was measured on the real
// shelf (Nov 2026): rows packed tight held 1.0–1.25″ of box thickness per inch.
// Games without a BGG size get an estimate by style.
//
// "fullCubbies" in shelf.json lists cubbies that are full in real life whatever the numbers
// say; new games skip them (a --fresh re-sort ignores the list, so clear it after re-shelving).
//
// When the shelf runs out, the rest go to the section with "overflow": true (the back bedroom
// closet). They get its "cubby" id but keep their own section, so --fresh can shelve them again.
// A section with "offShelf": true (the card bin, the less-used games) is stored elsewhere;
// its games get that section's "cubby" id (e.g. "OFF") instead of a real cubby.
// A section with "genre" collects every game of that genre (e.g. Legacy).
//
// Overrides in games.json: "shelfSection" puts a game in a named section;
// "size": [l, w, d] in inches fixes a wrong or missing size;
// "behind": true means the box sits behind the others in its cubby and takes no width.
import { readFile, writeFile } from "node:fs/promises";
import { loadGames, saveGames, GAMES_FILE } from "./lib.mjs";

const shelf = JSON.parse(await readFile(GAMES_FILE.replace("games.json", "shelf.json"), "utf8"));
const games = await loadGames();

const ESTIMATES = { // typical box [l, w, d] by style when BGG has no dimensions
  Card: [6, 4, 1.5], Dice: [8, 8, 2.5], Word: [10, 10, 2.5], Trivia: [10, 10, 3], Party: [10, 10, 3],
  Drawing: [11, 11, 3], Dexterity: [11, 11, 3], Puzzle: [9, 9, 2.5], Tile: [11, 11, 3], Board: [12, 12, 3],
  Audio: [10, 7, 2], Accessory: [6, 4, 2],
};
const sizeOf = (g) => g.size ?? ESTIMATES[g.style] ?? [11, 11, 3];

const binSection = shelf.sections.find((s) => s.bin)?.name;
const offShelf = new Set(shelf.sections.filter((s) => s.offShelf).map((s) => s.name));
const overflow = shelf.sections.find((s) => s.overflow);
if (!overflow?.cubby) throw new Error('shelf.json needs a section with "overflow": true and a "cubby" id');
const genreSections = shelf.sections.filter((s) => s.genre);
/** Inches of shelf width a box uses: its thickness, stood on edge like a book. */
function widthUsed(g) {
  if (g.behind) return 0; // lies behind the row, so it takes no width
  const [, w, d] = sizeOf(g);
  // Too tall to stand up (wider than the cubby is high): it lies flat, stacked with others.
  return w > shelf.cubbyHeight ? (w * d) / shelf.cubbyHeight : d;
}

// Rough replacement cost, so pricey or out-of-print games stay out of small children's reach.
// Only "low" games go on the bottom row. An unknown publisher is not assumed to be cheap.
// Override per game with "value": "low" | "mid" | "high".
const MASS_MARKET = /hasbro|mattel|spin master|endless|university games|buffalo|big g creative|pressman|playmonster|jax|goliath|cardinal|what do you meme|big potato|out of the box|winning moves|wonder forge|learning resources|traditional|set enterprises|looney labs|exploding kittens|milton bradley|carma|briarpatch|mindware|fat brain|the op|usaopoly|game development group/i;
export function valueOf(g) {
  if (g.value) return g.value;
  const [l, w, d] = sizeOf(g);
  const volume = l * w * d;
  if (g.difficulty === "Hard" || g.genres.includes("Legacy") || g.genres.includes("Miniatures")) return "high";
  if (MASS_MARKET.test(g.publisher)) return "low";
  if (volume >= 12 * 12 * 3.5 || (g.difficulty === "Medium" && g.maxTime >= 60)) return "high";
  if (volume <= 8 * 8 * 2.5) return "low";
  return "mid";
}

const isKids = (g) => g.genres.includes("Kids") || g.genres.includes("Educational") || g.minAge <= 5;
function sectionOf(g) {
  if (g.shelfSection) return g.shelfSection;
  const G = g.genres;
  if (g.minAge >= 17 || G.includes("Adult")) return "Grown-ups only";
  if (isKids(g)) return "Kids";
  const bySection = genreSections.find((s) => G.includes(s.genre));
  if (bySection) return bySection.name;
  if (binSection && g.style === "Card" && sizeOf(g)[0] <= 8) return binSection;
  if (g.difficulty === "Hard" || (g.difficulty === "Medium" && g.maxTime >= 60) || G.includes("Legacy")) return "Strategy & campaigns";
  if (G.includes("Cooperative")) return "Co-op";
  if (g.maxPlayers === 2) return "Two-player";
  if (["Party", "Trivia", "Drawing", "Word"].includes(g.style) || G.includes("Party")) return "Party, word & trivia";
  return "Family";
}

// Group things that live together: a shared box, a "series" (Pandemic, Carcassonne…),
// or a base game and its expansions.
const byName = new Map(games.map((g) => [g.name, g]));
const rootOf = (g) => (g.expands && byName.has(g.expands) ? rootOf(byName.get(g.expands)) : g);
const unitKey = (g) => g.box ?? rootOf(g).series ?? rootOf(g).name;
const units = new Map();
for (const g of games) (units.get(unitKey(g)) ?? units.set(unitKey(g), []).get(unitKey(g))).push(g);
for (const u of units.values()) u.sort((a, b) => (a.expands ? 1 : 0) - (b.expands ? 1 : 0) || a.name.localeCompare(b.name));
// A unit goes in the section any of its games names, else that of its first base game.
const sections = new Map(shelf.sections.map((s) => [s.name, []]));
const RANK = { low: 0, mid: 1, high: 2 };
for (const [key, u] of units) {
  const s = u.find((g) => g.shelfSection)?.shelfSection ?? sectionOf(u.find((g) => !g.expands) ?? u[0]);
  if (!sections.has(s)) throw new Error(`Unknown shelfSection "${s}" on ${key}`);
  const value = u.map(valueOf).sort((a, b) => RANK[b] - RANK[a])[0];
  sections.get(s).push({ key, games: u, value, width: u.reduce((t, g) => t + widthUsed(g), 0) });
}
const title = (k) => k.replace(/^(the|a|an) /i, "");
for (const list of sections.values()) list.sort((a, b) => title(a.key).localeCompare(title(b.key)));
// A bin is one container: keep its whole section together as a single unit.
if (binSection && sections.get(binSection).length) {
  const list = sections.get(binSection);
  sections.set(binSection, [{ key: binSection, games: list.flatMap((u) => u.games), width: list.reduce((t, u) => t + u.width, 0) }]);
}
// Off-shelf sections are stored elsewhere: they take no cubby space.
for (const name of offShelf) {
  for (const u of sections.get(name)) for (const g of u.games) Object.assign(g, { cubby: shelf.sections.find((s) => s.name === name).cubby ?? "OFF", section: name });
  sections.set(name, []);
}

const need = [...sections].filter(([n]) => !offShelf.has(n)).map(([n, l]) => [n, l.reduce((t, u) => t + u.width, 0)]);
const capacity = shelf.columns * shelf.rows * shelf.cubbyWidth * shelf.fillLimit;
console.log(`Space needed: ${need.map(([n, w]) => `${n} ${w.toFixed(0)}″`).join(", ")}`);
console.log(`Total ${need.reduce((t, [, w]) => t + w, 0).toFixed(0)}″ of ${capacity.toFixed(0)}″ usable`);

// Cubby ids: row letter (A = top) + column number.
const cap = shelf.cubbyWidth * shelf.fillLimit;
const cubbies = [];
for (let r = 0; r < shelf.rows; r++)
  for (let c = 0; c < shelf.columns; c++) cubbies.push({ id: `${String.fromCharCode(65 + r)}${c + 1}`, row: r, used: 0, sections: new Set(), units: [] });

const bottom = shelf.rows - 1;
const kidsName = shelf.kidsSection;
// Only cheap games go on the bottom row, so kids games that aren't low-value go up with the
// family games. Done for both modes, so a plain run agrees with what --fresh decided.
{
  const kids = sections.get(kidsName);
  const up = kids.filter((u) => u.value !== "low");
  if (up.length && sections.has("Family")) {
    sections.set(kidsName, kids.filter((u) => u.value === "low"));
    sections.get("Family").push(...up);
    sections.get("Family").sort((a, b) => title(a.key).localeCompare(title(b.key)));
  }
}
// Kids fill the bottom row from the left; everything else fills reading order, skipping
// whatever bottom-row space the kids section took.
const notPlaced = [];
function place(sectionName, list, slots) {
  let i = 0;
  for (const unit of list) {
    while (i < slots.length && slots[i].used + unit.width > cap && slots[i].used > 0) i++;
    if (i >= slots.length) {
      notPlaced.push(unit);
      for (const g of unit.games) { delete g.cubby; g.section = sectionName; }
      continue;
    }
    const c = slots[i];
    c.used += unit.width;
    c.sections.add(sectionName);
    c.units.push(unit);
    for (const g of unit.games) Object.assign(g, { cubby: c.id, section: sectionName });
  }
}
const byId = new Map(cubbies.map((c) => [c.id, c]));
const fresh = process.argv.includes("--fresh") || !games.some((g) => byId.has(g.cubby));

if (fresh) {
  // Full re-sort. Only cheap, easy-to-replace games ("value": "low") go on the bottom row,
  // since small children can reach it: the kids section first, then low-value games from
  // the other sections (last sections first, so the top rows keep the earlier sections).
  // Kids games that aren't low-value go up with the family games.
  const bottomRow = cubbies.filter((c) => c.row === bottom);
  const upper = cubbies.filter((c) => c.row !== bottom);
  const kids = sections.get(kidsName);
  const upperNeed = (list) => list.reduce((t, u) => t + u.width, 0);
  const order = shelf.sections.map((x) => x.name).filter((n) => n !== kidsName && !offShelf.has(n));
  // How much won't fit up top? Move that much (plus whatever fits) of low-value games down.
  let lowRoom = bottomRow.length * cap - upperNeed(kids.filter((u) => u.value === "low"));
  const down = new Map(); // section -> units moved to the bottom row
  for (const name of [...order].reverse()) {
    for (const u of sections.get(name)) {
      if (u.value !== "low" || u.width > lowRoom) continue;
      (down.get(name) ?? down.set(name, []).get(name)).push(u);
      lowRoom -= u.width;
    }
  }
  const downSet = new Set([...down.values()].flat());
  place(kidsName, kids.filter((u) => u.value === "low"), bottomRow);
  let bi = bottomRow.findIndex((c) => c.used < cap);
  for (const name of order) if (down.has(name)) place(name, down.get(name), bottomRow.slice(Math.max(0, bi)));
  let cursor = 0;
  for (const name of order) {
    place(name, sections.get(name).filter((u) => !downSet.has(u)), upper.slice(cursor));
    const last = upper.findLastIndex((c) => c.sections.has(name));
    if (last >= 0) cursor = last;
  }
} else {
  // Keep everything where it is; only place games that have no cubby yet.
  const newUnits = [];
  for (const [sectionName, list] of sections)
    for (const unit of list) {
      // A unit stays put unless its section changed (then it's placed again, like a new game).
      const moved = unit.games.some((g) => g.section && g.section !== sectionName);
      const home = moved ? null : unit.games.map((g) => byId.get(g.cubby)).find(Boolean);
      if (moved) for (const g of unit.games) { console.log(`↻ ${g.name} changed section (${g.section} → ${sectionName})`); delete g.cubby; delete g.section; }
      // Already planned but left off the shelf for lack of room: it's in the overflow closet, so
      // leave it there (with any new expansions) rather than squeezing it into a gap.
      if (!home && !moved && (unit.games.some((g) => g.cubby === overflow.cubby) || unit.games.every((g) => g.section))) {
        for (const g of unit.games) g.section ??= sectionName;
        notPlaced.push(unit);
        continue;
      }
      if (!home) { newUnits.push([sectionName, unit]); continue; }
      home.used += unit.width;
      home.units.push(unit);
      for (const g of unit.games) {
        if (!byId.has(g.cubby)) console.log(`+ ${g.name} → ${home.id} (with ${unit.games[0].name})`);
        g.cubby = home.id;
        g.section ??= sectionName;
        home.sections.add(g.section);
      }
    }
  for (const [sectionName, unit] of newUnits) {
    const allowed = cubbies.filter((c) => (sectionName === kidsName) === (c.row === bottom) || (sectionName !== kidsName && c.row === bottom && valueOf(unit.games[0]) === "low"));
    const full = new Set(shelf.fullCubbies ?? []);
    const fits = (c) => !full.has(c.id) && c.used + unit.width <= cap;
    const pick = allowed.filter((c) => c.sections.has(sectionName) && fits(c)).sort((a, b) => a.used - b.used)[0]
      ?? allowed.filter(fits).sort((a, b) => a.used - b.used)[0];
    if (!pick) {
      notPlaced.push(unit);
      for (const g of unit.games) { delete g.cubby; g.section = sectionName; }
      continue;
    }
    place(sectionName, [unit], [pick]);
    console.log(`+ ${unit.key} → ${pick.id} (${sectionName}${pick.sections.size > 1 && ![...pick.sections].every((s) => s === sectionName) ? ", sharing" : ""})`);
  }
}

// Whatever didn't fit is kept in the overflow closet.
for (const u of notPlaced) for (const g of u.games) g.cubby = overflow.cubby;

await saveGames(games);
await writeFile(GAMES_FILE.replace("games.json", "shelf-plan.json"), JSON.stringify({
  cubbies: cubbies.map((c) => ({ id: c.id, sections: [...c.sections], fill: Math.round((c.used / cap) * 100) })),
}, null, 2) + "\n");
const risky = cubbies.filter((c) => c.row === bottom).flatMap((c) => c.units.flatMap((u) => u.games)).filter((g) => valueOf(g) === "high");
if (risky.length) console.log("⚠ High-value games on the bottom row: " + risky.map((g) => g.name).join(", "));
for (const c of cubbies) {
  const pct = Math.round((c.used / cap) * 100);
  console.log(`${c.id} [${[...c.sections].join(" + ") || "empty"}] ${pct}% full, ${c.units.reduce((t, u) => t + u.games.length, 0)} games`);
}
for (const name of offShelf) {
  const id = shelf.sections.find((s) => s.name === name).cubby ?? "OFF";
  const off = games.filter((g) => g.cubby === id);
  if (off.length) console.log(`Stored off the shelf (${name}): ${off.length} games${off.length <= 8 ? ": " + off.map((g) => g.name).join(", ") : ""}`);
}
const left = notPlaced.flatMap((u) => u.games);
if (left.length) console.log(`No room on the shelf, so in the ${overflow.label ?? overflow.name}: ${left.length} games, ${notPlaced.reduce((t, u) => t + u.width, 0).toFixed(0)}″: ${left.map((g) => g.name).join(", ")}`);

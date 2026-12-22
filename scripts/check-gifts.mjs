// Check data/gift-ideas.json, and find BoardGameGeek ids (from Wikidata) and covers (from Wikipedia)
// for any idea without them.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { notOwned } from "../gift/names.js";
import { loadGames, norm, bggIdsFromWikidata, lookupWikipediaMany, sameGame } from "./lib.mjs";

const FILE = fileURLToPath(new URL("../data/gift-ideas.json", import.meta.url));
const ALLOWED = {
  box: ["small", "medium", "large"],
  kinds: ["family", "party", "two", "strategy", "once", "addon"],
};

const ideas = JSON.parse(await readFile(FILE, "utf8"));
const games = await loadGames();
const owned = new Set(games.map((g) => g.name));
const problems = [];

const seen = new Set();
for (const x of ideas) {
  const bad = (msg) => problems.push(`${x.name}: ${msg}`);
  if (seen.has(norm(x.name))) bad("listed twice");
  seen.add(norm(x.name));
  for (const [key, values] of Object.entries(ALLOWED)) {
    const got = [x[key] ?? []].flat();
    if (!got.length || got.some((v) => !values.includes(v))) bad(`${key} must be one of ${values.join(", ")}`);
  }
  for (const key of ["minPlayers", "maxPlayers", "minAge", "minTime", "maxTime"]) if (!(x[key] > 0)) bad(`${key} is missing`);
  if (!x.why) bad("why is missing");
  if (!(x.price > 0)) bad("price must be a number in US dollars");
  if (!URL.canParse(x.priceFrom ?? "")) bad("priceFrom must be the page the price came from");
  if (!/^\d{4}-\d\d-\d\d$/.test(x.priceChecked ?? "")) bad("priceChecked must be a date like 2026-12-22");
  if (!/^[A-Z0-9]{10}$/.test(x.asin ?? "")) bad("asin must be the 10-character code from the Amazon page");
  if (ideas.some((y) => y !== x && y.asin === x.asin)) bad("asin is used twice");
  for (const name of x.because ?? []) if (!owned.has(name)) bad(`"${name}" isn't in games.json`);
}

const noId = ideas.filter((x) => !x.bggId).map((x) => x.name);
if (noId.length) {
  console.log(`Looking up ${noId.length} BoardGameGeek ids...`);
  // Exact names only. Wikidata's fuzzy search returns the base game for an expansion,
  // and that id would hide the idea as something we own.
  const ids = await bggIdsFromWikidata(noId);
  for (const x of ideas) if (ids.has(x.name)) x.bggId = ids.get(x.name);
}
const noCover = ideas.filter((x) => !x.image).map((x) => x.name);
if (noCover.length) {
  console.log(`Looking up ${noCover.length} covers...`);
  const covers = await lookupWikipediaMany(noCover);
  for (const x of ideas) {
    const cover = covers.get(x.name);
    if (!cover) continue;
    // An expansion's title can redirect to its base game's article, which shows the wrong box.
    const article = decodeURIComponent(cover.imageCredit.split("/wiki/")[1]).replace(/_/g, " ");
    if (sameGame(x.name, article)) Object.assign(x, cover);
  }
}
for (const x of ideas) if (!x.image) problems.push(`${x.name}: no cover`);
// One request at a time per site: they refuse bursts.
const bySite = Object.values(Object.groupBy(ideas.filter((x) => x.image), (x) => new URL(x.image).host));
await Promise.all(bySite.map(async (group) => {
  for (const x of group) {
    let res;
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await fetch(x.image, { headers: { "User-Agent": "game-chooser/1.0" }, signal: AbortSignal.timeout(20000) }).catch((e) => ({ status: e.name }));
      await res.body?.cancel();
      if (res.status !== 429) break;
      await new Promise((r) => setTimeout(r, 5000));
    }
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) problems.push(`${x.name}: cover didn't load (${res.status})`);
    await new Promise((r) => setTimeout(r, 300));
  }
}));
await writeFile(FILE, JSON.stringify(ideas, null, 2) + "\n", "utf8");

const shown = new Set(notOwned(ideas, games));
for (const x of ideas) if (!shown.has(x)) console.log(`Hidden, we own it: ${x.name}`);
console.log(`${shown.size} ideas shown, ${ideas.filter((x) => x.bggId).length} with an id, ${ideas.filter((x) => x.image).length} with a cover.`);
if (problems.length) {
  console.error(`\nProblems:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exitCode = 1;
}

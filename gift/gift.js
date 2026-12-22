// The gift page: suggests games from data/gift-ideas.json that aren't in data/games.json.
// The two choices live in the URL (/gift/?budget=under-25&kind=party), so they can be shared.

import { watchForUpdates } from "/update.js";
import { notOwned } from "/gift/names.js";

const $ = (id) => document.getElementById(id);
const PAGE_SIZE = 3;
const AMAZON_TAG = "aworldchanger-20"; // our Amazon Associates tag

const CHOICES = {
  budget: [
    { id: "", label: "Any" },
    { id: "under-25", label: "Under $25", fits: (price) => price < 25 },
    { id: "25-50", label: "$25–50", fits: (price) => price >= 25 && price <= 50 },
    { id: "over-50", label: "Over $50", fits: (price) => price > 50 },
  ],
  kind: [
    { id: "", label: "Surprise me" },
    { id: "family", label: "Family night", emoji: "🎲" },
    { id: "party", label: "Party", emoji: "🎉" },
    { id: "two", label: "Two players", emoji: "👥" },
    { id: "strategy", label: "Big strategy", emoji: "♟️" },
    { id: "once", label: "Play-once mystery", emoji: "🔎",
      hint: `We've played a lot of these, and each one works only once. If you find a different one, check it against the <a href="/#q=EXIT&extras=1">EXIT</a> and <a href="/#q=Unlock&extras=1">Unlock!</a> games we've done.` },
    { id: "addon", label: "Add-on for a game we have", emoji: "➕",
      hint: `These need a game we already own. If you find a different one, check it against <a href="/#extras=1">everything we have</a>.` },
  ],
};
const dollars = (price) => `$${Number.isInteger(price) ? price : price.toFixed(2)}`;
const storeName = (url) => new URL(url).hostname.replace(/^www\./, "");
const emoji = (g) => CHOICES.kind.find((k) => k.id === g.kinds[0]).emoji;

// Our shelf is full, so games in smaller boxes tend to come up first.
const BOX_WEIGHT = { small: 2, medium: 1.4, large: 1 };
const shuffled = (ideas) =>
  ideas.map((g) => ({ g, rank: Math.random() ** (1 / BOX_WEIGHT[g.box]) }))
    .sort((a, b) => b.rank - a.rank)
    .map((x) => x.g);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const range = (a, b) => (a === b ? `${a}` : `${a}–${b}`);
const hue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);

function placeholderHtml(g) {
  const h = hue(g.name);
  return `<div class="placeholder" style="background:linear-gradient(135deg,hsl(${h} 45% 42%),hsl(${(h + 40) % 360} 50% 30%))" aria-hidden="true">${emoji(g)}</div>`;
}

function giftHtml(g) {
  const q = encodeURIComponent(/\bgame\b/i.test(g.name) ? g.name : `${g.name} board game`);
  const players = range(g.minPlayers, g.maxPlayers);
  return `<article class="gift">
    <div class="cover">${g.image ? `<img src="${esc(g.image)}" alt="" referrerpolicy="no-referrer">` : placeholderHtml(g)}</div>
    <div class="gift-body">
      <h2>${esc(g.name)}</h2>
      <div class="facts">
        <span>👥 ${players} players</span>
        <span>⏱ ${range(g.minTime, g.maxTime)} min</span>
        <span>Ages ${g.minAge}+</span>
      </div>
      <div class="price"><strong>${dollars(g.price)}</strong> <a href="${esc(g.priceFrom)}" target="_blank" rel="noopener">at ${esc(storeName(g.priceFrom))}</a>${g.box === "small" ? ` <span class="tag">Small box</span>` : ""}</div>
      <p class="why">${esc(g.why)}</p>
      <a class="btn buy" href="https://www.amazon.com/dp/${esc(g.asin)}?tag=${AMAZON_TAG}" target="_blank" rel="sponsored noopener">Buy on Amazon ↗</a>
      <div class="stores">
        <a href="https://www.target.com/s?searchTerm=${q}" target="_blank" rel="noopener">Target ↗</a>
        <a href="https://www.google.com/maps/search/board+game+store" target="_blank" rel="noopener">Game stores nearby ↗</a>
      </div>
    </div>
  </article>`;
}

let ideas = [];
let pool = [];
let start = 0;

const chosen = (name) => CHOICES[name].find((c) => c.id === document.querySelector(`input[name="${name}"]:checked`).value);

function choose() {
  const budget = chosen("budget"), kind = chosen("kind");
  pool = shuffled(ideas.filter((g) => (!budget.id || budget.fits(g.price)) && (!kind.id || g.kinds.includes(kind.id))));
  start = 0;
  const p = new URLSearchParams();
  if (budget.id) p.set("budget", budget.id);
  if (kind.id) p.set("kind", kind.id);
  history.replaceState(null, "", location.pathname + (p.size ? `?${p}` : ""));
  $("hint").innerHTML = kind.hint ?? "";
  render();
}

function render() {
  const picks = pool.slice(start, start + PAGE_SIZE);
  $("count").textContent = !pool.length
    ? "Nothing on our list fits both choices. Try another budget."
    : pool.length <= PAGE_SIZE
      ? `${pool.length} ${pool.length === 1 ? "idea" : "ideas"}`
      : `Ideas ${range(start + 1, start + picks.length)} of ${pool.length}`;
  $("gifts").innerHTML = picks.map(giftHtml).join("");
  $("gifts").querySelectorAll("img").forEach((img, i) => {
    const g = picks.filter((x) => x.image)[i];
    img.addEventListener("error", () => { img.parentElement.innerHTML = placeholderHtml(g); });
  });
  $("more").hidden = pool.length <= PAGE_SIZE;
}

async function share() {
  try {
    await navigator.clipboard.writeText(location.href);
    $("share").textContent = "Link copied";
  } catch {
    $("share").textContent = "Couldn't copy. Use the address bar instead.";
  }
  setTimeout(() => { $("share").textContent = "Copy a link to these choices"; }, 3000);
}

async function init() {
  const [list, games] = await Promise.all(["/data/gift-ideas.json", "/data/games.json"].map(async (url) => {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    return res.json();
  }));
  ideas = notOwned(list, games);
  const oldest = list.map((g) => g.priceChecked).sort()[0];
  $("checked").textContent = new Date(`${oldest}T12:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const params = new URLSearchParams(location.search);
  for (const [name, options] of Object.entries(CHOICES)) {
    const wanted = options.some((o) => o.id === params.get(name)) ? params.get(name) : "";
    $(name).insertAdjacentHTML("beforeend", options.map((o) =>
      `<label><input type="radio" name="${name}" value="${o.id}"${o.id === wanted ? " checked" : ""}><span>${o.label}</span></label>`).join(""));
    $(name).addEventListener("change", choose);
  }
  $("more").addEventListener("click", () => {
    start = start + PAGE_SIZE < pool.length ? start + PAGE_SIZE : 0;
    render();
  });
  $("share").addEventListener("click", share);
  choose();
}

init().catch((err) => {
  $("count").textContent = `Couldn't load the gift ideas (${err.message}).`;
  $("more").hidden = $("share").hidden = true;
}).finally(() => watchForUpdates([
  location.pathname, "/gift/gift.js", "/gift/gift.css", "/gift/names.js", "/update.js", "/styles.css", "/data/games.json", "/data/gift-ideas.json",
]));

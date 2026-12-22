# Game Chooser

A browsable catalog of our board games. Filter by player count, age, time, difficulty,
style, genre, theme or publisher; group and sort the results; or hit **Pick one for me**.

**Live site:** https://games.ryangano.com/

It's a static site: `index.html`, `styles.css` and `app.js` with no build step. All
the game data lives in [`data/games.json`](data/games.json).

Open pages offer a **Refresh** button when the site changes. `update.js` does this by comparing
the files the page loaded with the live ones, every 10 minutes and whenever you return to the
tab. If you add a file the site loads, add it to `FILES` there.

## Adding a game

### Easiest: the add-game script

Requires [Node.js](https://nodejs.org) 18 or newer.

```bash
node scripts/add-game.mjs "Wingspan"
```

It asks a few questions. Paste the game's BoardGameGeek link when it asks, and it fills
in players, ages, play time, publisher and the box cover for you. Press Enter to accept
each suggested answer.

Then it does the rest: it fetches the box size from BoardGameGeek, finds the game a cubby
without moving anything else, and tells you where it goes (for example
`📍 Wingspan goes in cubby A2 (Family)`). Finally it offers to commit and push. Say yes
and the site updates about a minute later.

### By hand

Copy an existing entry in `data/games.json` and change it. Only `name` is strictly
needed, but the filters work best when everything is filled in:

```json
{
  "name": "Wingspan",
  "publisher": "Stonemaier Games",
  "type": "Base game",
  "minPlayers": 1,
  "maxPlayers": 5,
  "minAge": 10,
  "minTime": 40,
  "maxTime": 70,
  "difficulty": "Medium",
  "style": "Board",
  "genres": ["Engine building", "Strategy"],
  "theme": "Nature & Animals",
  "description": "Attract birds to your wildlife preserves.",
  "bggId": 266192
}
```

Then run `node scripts/find-covers.mjs` to fetch the cover (or set `"image"` to any
image URL yourself).

### Field reference

| Field | Values |
| --- | --- |
| `type` | `Base game`, `Standalone`, `Collection`, `Expansion` (also set `expands` to the base game's exact name), `Accessory` |
| `difficulty` | `Easy`, `Medium`, `Hard` |
| `style` | The kind of game: `Board`, `Card`, `Dice`, `Tile`, `Party`, `Word`, `Trivia`, `Drawing`, `Dexterity`, `Puzzle`, `Jigsaw`, `Audio`, `Accessory` |
| `genres` | List; reuse existing ones where possible (`Cooperative`, `Strategy`, `Deck-building`, `Bluffing`…) |
| `theme` | One setting, e.g. `Fantasy`, `Space`, `Disney`, `Trains` |
| `box` | Name of a box that holds several games (e.g. `AEG Black Box`); those games are listed separately but shelved together |
| `series` | Games of one family (e.g. `Pandemic`, `Carcassonne`); they're always shelved side by side. Set `shelfSection` on each if they'd otherwise land in different sections |
| `bggId` | The number in the game's BoardGameGeek URL |
| `image` | Cover image URL, or a file in this repo such as `images/act-your-wage.jpg`. Add `"imageLocked": true` to stop scripts replacing it |
| `cubby`, `section` | Where it lives on the shelf. Written by `plan-shelf`; edit `cubby` by hand to move a game |
| `shelfSection` | Puts a game in a named shelf section, overriding the automatic choice |
| `size` | Box `[length, width, depth]` in inches. Add `"sizeLocked": true` if BGG's size is wrong |
| `behind` | `true` if the box sits behind the others in its cubby (e.g. Take Off on the top row), so it takes no shelf width |
| `retired` | `true` for things we own but don't plan to play again (escape rooms, jigsaws). They're listed with a **one-time** tag, and **Pick one for me** skips them |
| `value` | `low`, `mid` or `high`: how hard the game is to replace, if the guess is wrong. Only `low` games (cheap, still in print) go on the bottom row, where small children can reach |
| `needsReview` | `true` marks details that are a best guess; the site shows a note |

Expansions and accessories are hidden unless **Show expansions & accessories** is ticked.

## Gift ideas

[games.ryangano.com/gift/](https://games.ryangano.com/gift/) suggests games we don't own to anyone
looking for a gift. Visitors pick a budget and a kind of game, and get three ideas at a time. Games in
smaller boxes tend to come up first, because the shelf is full.

The ideas are in [`data/gift-ideas.json`](data/gift-ideas.json). To drop one, delete its entry. An idea
disappears from the page by itself once the game is in `data/games.json`, matched by `bggId` or by name.

| Field | Values |
| --- | --- |
| `price` | Regular US price in dollars, from the publisher or a game store. Don't copy Amazon's: it only allows showing its prices through its own API |
| `priceFrom`, `priceChecked` | The page the price came from, and the date it was checked |
| `asin` | The 10-character code in the game's Amazon address, after `/dp/`. The page adds our Associates tag |
| `image`, `imageCredit` | The box picture, and the page it came from |
| `kinds` | One or more of `family`, `party`, `two`, `strategy`, `once` (can only be played once), `addon` (expands a game we own) |
| `box` | `small`, `medium` or `large` |
| `because` | Games we own that led to this idea, using their exact names. Not shown on the page |
| `why` | The reason shown to visitors |

After changing the list, run `node scripts/check-gifts.mjs`. It reports mistakes and covers
that don't load, and looks up missing ids on Wikidata and covers on Wikipedia.

## Scripts

| Command | What it does |
| --- | --- |
| `node scripts/add-game.mjs "Name"` | Add a game interactively |
| `node scripts/find-covers.mjs` | Link games without a cover to BoardGameGeek (via Wikidata) and fetch covers; Wikipedia is the fallback |
| `node scripts/find-covers.mjs --all` | Same, re-checking every game |

| `node scripts/fetch-sizes.mjs` | Fetch box sizes from BoardGameGeek for games that don't have one |
| `node scripts/plan-shelf.mjs` | Give new games a cubby, leaving everything else where it is |
| `node scripts/plan-shelf.mjs --fresh` | Re-sort the whole shelf from scratch |
| `node scripts/check-gifts.mjs` | Check the gift ideas, and find their ids and covers |

`find-covers` checks that BoardGameGeek's name for each ID matches ours and drops any
that don't. It also lists where BGG's player counts or times differ from ours, without
changing anything.

## The shelf

The site's **Group by → Shelf map** shows which cubby every game is in. The shelf is
described in `data/shelf.json`: 3 × 4 cubbies, each 32″ wide and 17″ tall, with rows A
(top) to D (bottom) and columns 1 to 3. Row A is the top of the bookcase. Games are grouped into sections, which fill the
shelf top-left first in the order listed there:

1. **Grown-ups only**: adult-content games, top shelf
2. **Strategy & campaigns**: longer, heavier games
3. **Co-op**
4. **Two-player**
5. **Family**
6. **Card game bin**: small card games, loose in a bin stored next to the shelf (cubby `OFF`)
7. **Legacy & less-used**: legacy games, which can only be played through once, stored
   away from the shelf with the less-used games (cubby `STORE`). Every game with the
   Legacy genre goes here (the section's `genre` in `shelf.json`). To send any game here,
   set its `shelfSection` to `Legacy & less-used`.
8. **Outdoor**: lawn and outdoor games, kept in the garage or basement (cubby `OUTDOOR`).
   Only games whose `shelfSection` is `Outdoor` go here.
9. **Legendary**: the Marvel Legendary sets, kept together in their own spot apart from
   everything else (cubby `LEGENDARY`).
10. **Upstairs closet**: escape rooms, mysteries and jigsaws we don't plan to play again, kept in
   the upstairs front closet (cubby `CLOSET`). Only games whose `shelfSection` is
   `Upstairs closet` go here.
11. **Back bedroom closet**: games that don't fit on the shelf (cubby `BACK-CLOSET`). To keep a
   game here even when there's room, set its `shelfSection` to `Back bedroom closet`.
12. **Party, word & trivia**
13. **Kids**: the bottom row

Only cheap, easy-to-replace games (`value` `low`) go on the bottom row: the kids' games
first, then low-value games from the other sections, party games first. Kids' games that
aren't cheap go up with the family games. Expansions sit with their base game, and games
that share a `box` or a `series` stay together.
Boxes stand on edge like books, so each one uses its thickness of shelf width. A cubby
counts as full when the thicknesses add up to 1.15 × its width (`fillLimit`), since a few
small boxes end up lying flat on top. That figure was measured on the real shelf. Games
with no BoardGameGeek size get a typical size for their style.

The collection is bigger than the shelf. Games that don't fit go in the back bedroom
closet, the section marked `overflow` in `shelf.json`. `fullCubbies` in the same file lists
cubbies that are full in real life, and new games are never put there.

Plain `plan-shelf` never moves a game that already has a cubby. Each new game goes in the
emptiest cubby that already holds its section. If none has room, the game goes in the
back bedroom closet. Games already in that closet stay there. `--fresh` re-sorts everything,
ignoring `fullCubbies`.

## Running locally

Any static file server works, for example:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

The original inventory spreadsheet is kept in `board_game_inventory_master.csv`.

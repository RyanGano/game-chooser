// Matching game names. Used by the gift page and the data scripts, so it can't import anything from Node.

/** Loose name comparison: case, punctuation, "The", editions and parentheses ignored. */
export const norm = (s) =>
  s.toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(the|a|second|2nd|edition|deluxe|game|board|card)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The gift ideas we don't already own, matched by BoardGameGeek id or by name. */
export function notOwned(ideas, games) {
  const ids = new Set(games.map((g) => g.bggId).filter(Boolean));
  const names = new Set(games.map((g) => norm(g.name)));
  return ideas.filter((x) => !ids.has(x.bggId) && !names.has(norm(x.name)));
}

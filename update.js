// Shows a "Refresh" note when the live site no longer matches what this page loaded.
// There's no build step to stamp a version, so it compares the files themselves.

const MAIN_PAGE_FILES = [location.pathname, "app.js", "update.js", "styles.css", "data/games.json", "data/shelf.json", "data/shelf-plan.json"];
const CHECK_EVERY_MS = 10 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000; // visibilitychange and focus often fire together

// A file's text, or undefined if it can't be read (offline, or mid-deploy).
async function read(file, cache) {
  try {
    const res = await fetch(file, { cache });
    return res.ok ? await res.text() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Call once the page has loaded its data, so the browser's cache holds what it's showing.
 * `files` is every file the page loads.
 */
export async function watchForUpdates(files = MAIN_PAGE_FILES) {
  // Made here, not in index.html: just after a deploy, a cached old index.html can run this script.
  const notice = document.createElement("div");
  notice.setAttribute("role", "status");
  document.body.prepend(notice);

  // "force-cache" returns the copy the page is using, even if that copy is already out of date.
  const loaded = await Promise.all(files.map((f) => read(f, "force-cache")));
  let checkedAt = -Infinity;
  let found = false;

  async function check() {
    if (found || document.visibilityState !== "visible" || Date.now() - checkedAt < MIN_GAP_MS) return;
    checkedAt = Date.now();
    // "no-cache" asks the server, and leaves the new copies in the cache for the reload to use.
    const live = await Promise.all(files.map((f) => read(f, "no-cache")));
    if (found || !live.some((text, i) => text !== undefined && loaded[i] !== undefined && text !== loaded[i])) return;
    found = true;
    clearInterval(timer);
    notice.innerHTML = `<div class="update-notice">
      <span>Game Chooser has been updated.</span>
      <button class="btn" type="button">Refresh</button>
      <button class="close" type="button" aria-label="Not now">✕</button>
    </div>`;
    notice.querySelector(".btn").addEventListener("click", () => location.reload());
    notice.querySelector(".close").addEventListener("click", () => { notice.innerHTML = ""; });
  }

  const timer = setInterval(check, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  check();
}

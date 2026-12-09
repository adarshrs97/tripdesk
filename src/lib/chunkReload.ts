/**
 * After a new release, an open tab still points at the old build's file names, which no longer exist.
 * Opening a page then fails with "Failed to fetch dynamically imported module". Reload once to pick up
 * the new build; a time-stamped flag stops a reload loop if the server itself is down.
 */
const KEY = 'starciti_chunk_reload_at';
const PATTERN = /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk .* failed|Unable to preload CSS/i;

export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  return PATTERN.test(msg);
}

/** Reloads the page unless it already did so in the last 30 seconds. Returns true if it reloaded. */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* storage blocked: still reload once */
  }
  window.location.reload();
  return true;
}

export function installChunkReload(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault();
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (isChunkLoadError(event.reason)) reloadForNewVersion();
  });
}

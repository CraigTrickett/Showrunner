import { lazy, type ComponentType } from 'react';

/**
 * Pages load on demand, from files whose names change with every release. Someone who still has the app
 * open from before a release then asks for a file that no longer exists, and the page fails to load
 * ("Failed to fetch dynamically imported module"). The fix is simply to load the new version, so this
 * reloads the page once. If it fails again straight away, something else is wrong, and the error is shown.
 */
const RELOADED_AT = 'showrunner_reloaded_for_update';
/** A second failure inside this window is not an old page: stop reloading and say so. */
export const RELOAD_WINDOW_MS = 30_000;

const CHUNK_ERROR = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload (css|module)|failed to load module script|loading (css )?chunk [\w-]+ failed/i;

/** True for the errors browsers raise when a lazily loaded file cannot be fetched. */
export function isChunkLoadError(err: unknown): boolean {
  const text = `${(err as { name?: string })?.name ?? ''}: ${(err as { message?: string })?.message ?? String(err ?? '')}`;
  return CHUNK_ERROR.test(text);
}

const read = () => {
  try {
    return Number(sessionStorage.getItem(RELOADED_AT)) || 0;
  } catch {
    return 0;
  }
};

/** Reloads the page, once in a while, for a new version. Returns false if it recently did, so the caller should show the error. */
export function reloadForUpdate(reload: () => void = () => window.location.reload(), now: number = Date.now()): boolean {
  if (now - read() < RELOAD_WINDOW_MS) return false;
  try {
    sessionStorage.setItem(RELOADED_AT, String(now));
  } catch {
    /* without storage there is no loop guard, so do not risk reloading forever */
    return false;
  }
  reload();
  return true;
}

/** React.lazy, but a file that has gone missing after a release reloads the page instead of failing. */
export function lazyWithRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>, reload?: () => void) {
  return lazy(async () => {
    try {
      return await load();
    } catch (err) {
      if (isChunkLoadError(err) && reloadForUpdate(reload)) return new Promise<{ default: T }>(() => {}); // the page is reloading
      throw err;
    }
  });
}

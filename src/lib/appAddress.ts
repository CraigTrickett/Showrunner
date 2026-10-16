/**
 * The address links to this app should open. Usually that is simply where the admin is. But Google AI
 * Studio's own preview of the app (ais-dev-... or ais-pre-...run.app) is private: it opens only for the
 * signed-in owner, and shows everyone else a 403. A link made there is useless to the person it is for. So
 * when the admin is in a private address, links use the published address instead, which they give once.
 */
const STORAGE_KEY = 'showrunner_public_url';

/** True for addresses only this person can open: AI Studio's private preview, and this machine. */
export function isPrivateAddress(origin: string): boolean {
  let host: string;
  try {
    host = new URL(origin).hostname;
  } catch {
    return true;
  }
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || /^ais-(dev|pre)-/i.test(host);
}

export type PublicAddressResult = { ok: true; origin: string } | { ok: false; error: string };

/** The origin of an address someone typed, or why it will not do. Must be public https. */
export function parsePublicAddress(input: string): PublicAddressResult {
  const raw = (input || '').trim();
  if (!raw) return { ok: false, error: 'Enter the address of the published app.' };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: 'That does not look like a web address.' };
  }
  if (url.protocol !== 'https:') return { ok: false, error: 'The published address starts with https://' };
  if (url.username || url.password) return { ok: false, error: 'Leave any name or password out of the address.' };
  if (!url.hostname.includes('.')) return { ok: false, error: 'That does not look like a web address.' };
  if (isPrivateAddress(url.origin)) {
    return { ok: false, error: 'That is a private preview address. Use the address of the published app instead.' };
  }
  return { ok: true, origin: url.origin };
}

const storage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function getStoredPublicOrigin(): string | null {
  const stored = storage()?.getItem(STORAGE_KEY);
  if (!stored) return null;
  const parsed = parsePublicAddress(stored);
  return parsed.ok === true ? parsed.origin : null;
}

export function setStoredPublicOrigin(input: string): PublicAddressResult {
  const parsed = parsePublicAddress(input);
  if (parsed.ok === true) {
    try {
      storage()?.setItem(STORAGE_KEY, parsed.origin);
    } catch {
      /* the address is still used for this session through the return value */
    }
  }
  return parsed;
}

export function clearStoredPublicOrigin(): void {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
}

export interface AppAddress {
  origin: string;
  /** True if this is a private address, so a link made from it will not open for other people. */
  private: boolean;
  /** True if the origin is a published address chosen instead of the one the admin is at. */
  configured: boolean;
}

/**
 * Where links should open. In a public address, there. In a private preview, the published address if one
 * is known (chosen here, or set in the build as VITE_PUBLIC_APP_URL), otherwise the preview, flagged
 * as private so the app can say so.
 */
export function getAppAddress(): AppAddress {
  const here = window.location.origin;
  if (!isPrivateAddress(here)) return { origin: here, private: false, configured: false };
  const fromBuild = parsePublicAddress(String(import.meta.env?.VITE_PUBLIC_APP_URL ?? ''));
  const chosen = getStoredPublicOrigin() ?? (fromBuild.ok === true ? fromBuild.origin : null);
  if (chosen) return { origin: chosen, private: false, configured: true };
  return { origin: here, private: true, configured: false };
}

/** A full address to a page of the app, such as "#/event/abc". */
export function buildAppUrl(hash: string): string {
  const { origin, configured } = getAppAddress();
  return `${origin}${configured ? '/' : window.location.pathname}${hash}`;
}

/** The same link, opening at a different address. The code in it does not depend on where it opens. */
export function rebaseLink(link: string, origin: string): string {
  try {
    const url = new URL(link);
    return `${origin}${url.pathname}${url.search}${url.hash}`;
  } catch {
    return link;
  }
}

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { buildAppUrl, clearStoredPublicOrigin, getAppAddress, getStoredPublicOrigin, isPrivateAddress, parsePublicAddress, rebaseLink, setStoredPublicOrigin } from './appAddress';

const PREVIEW = 'https://ais-dev-2kmtmfu25ymesrftde2ozw-531125998156.europe-west2.run.app';
const PUBLISHED = 'https://dimensions-expo.ai.studio';

const at = (origin: string, pathname = '/') => {
  const url = new URL(origin);
  vi.stubGlobal('window', { location: { origin: url.origin, pathname } });
};

beforeEach(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('which addresses only the owner can open', () => {
  it('AI Studio\'s dev and pre-release previews, and this machine', () => {
    for (const a of [PREVIEW, 'https://ais-pre-abc-123.europe-west2.run.app', 'http://localhost:3000', 'http://127.0.0.1:5173']) expect(isPrivateAddress(a), a).toBe(true);
  });
  it('a published app, or any ordinary site, is not', () => {
    for (const a of [PUBLISHED, 'https://showrunner.web.app', 'https://events.example.com']) expect(isPrivateAddress(a), a).toBe(false);
  });
  it('something that is not an address counts as private rather than being trusted', () => {
    expect(isPrivateAddress('not a url')).toBe(true);
  });
});

describe('parsePublicAddress', () => {
  it('keeps just the origin, and accepts it with or without https://', () => {
    expect(parsePublicAddress('https://dimensions-expo.ai.studio/#/users')).toEqual({ ok: true, origin: PUBLISHED });
    expect(parsePublicAddress('  dimensions-expo.ai.studio  ')).toEqual({ ok: true, origin: PUBLISHED });
  });
  it('refuses the private preview, so it can never be saved as the public address', () => {
    expect(parsePublicAddress(PREVIEW)).toEqual({ ok: false, error: 'That is a private preview address. Use the address of the published app instead.' });
    expect(parsePublicAddress('http://localhost:3000').ok).toBe(false);
  });
  it('refuses plain http, a name or password, and things that are not addresses', () => {
    for (const bad of ['', '   ', 'http://events.example.com', 'https://user:pw@events.example.com', 'javascript:alert(1)', 'localhost', 'not an address']) expect(parsePublicAddress(bad).ok, bad).toBe(false);
  });
});

describe('where links should open', () => {
  it('where the admin is, if that is a public address', () => {
    at(PUBLISHED);
    expect(getAppAddress()).toEqual({ origin: PUBLISHED, private: false, configured: false });
  });

  it('from the private preview, flags that links made here will not open for other people', () => {
    at(PREVIEW);
    expect(getAppAddress()).toEqual({ origin: PREVIEW, private: true, configured: false });
  });

  it('from the private preview, uses the published address once it has been given', () => {
    at(PREVIEW);
    expect(setStoredPublicOrigin('dimensions-expo.ai.studio')).toEqual({ ok: true, origin: PUBLISHED });
    expect(getStoredPublicOrigin()).toBe(PUBLISHED);
    expect(getAppAddress()).toEqual({ origin: PUBLISHED, private: false, configured: true });
  });

  it('can be set in the build instead', () => {
    at(PREVIEW);
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://showrunner.example.com');
    expect(getAppAddress()).toEqual({ origin: 'https://showrunner.example.com', private: false, configured: true });
  });

  it('what was chosen here wins over the build setting', () => {
    at(PREVIEW);
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://showrunner.example.com');
    setStoredPublicOrigin(PUBLISHED);
    expect(getAppAddress().origin).toBe(PUBLISHED);
  });

  it('is ignored when the admin is already at a public address, so a change of domain just works', () => {
    setStoredPublicOrigin(PUBLISHED);
    at('https://showrunner.example.com');
    expect(getAppAddress()).toEqual({ origin: 'https://showrunner.example.com', private: false, configured: false });
  });

  it('forgets a bad stored value, and can be cleared', () => {
    at(PREVIEW);
    localStorage.setItem('showrunner_public_url', PREVIEW);
    expect(getStoredPublicOrigin()).toBeNull();
    setStoredPublicOrigin(PUBLISHED);
    clearStoredPublicOrigin();
    expect(getAppAddress().private).toBe(true);
  });

  it('does not save an address that will not do', () => {
    at(PREVIEW);
    expect(setStoredPublicOrigin(PREVIEW).ok).toBe(false);
    expect(getStoredPublicOrigin()).toBeNull();
  });
});

describe('buildAppUrl and rebaseLink', () => {
  it('builds a page address at the right origin', () => {
    at(PUBLISHED, '/');
    expect(buildAppUrl('#/event/abc')).toBe(`${PUBLISHED}/#/event/abc`);
    at(PREVIEW, '/');
    setStoredPublicOrigin(PUBLISHED);
    expect(buildAppUrl('#/event/abc')).toBe(`${PUBLISHED}/#/event/abc`);
  });
  it('moves a link to another address, leaving its code and flags alone', () => {
    const link = `${PREVIEW}/?mode=resetPassword&oobCode=a%2Fb&invited=1`;
    expect(rebaseLink(link, PUBLISHED)).toBe(`${PUBLISHED}/?mode=resetPassword&oobCode=a%2Fb&invited=1`);
  });
  it('returns something that is not a link untouched', () => {
    expect(rebaseLink('nonsense', PUBLISHED)).toBe('nonsense');
  });
});

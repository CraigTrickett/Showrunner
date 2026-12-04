// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ADMIN_MODULES } from '@/data/adminModules';

vi.mock('@/lib/firebase', async (orig) => (await import('@/test/harness')).firebaseMock(await orig()));

import App from '@/App';
import { fb, makeEvent, resetDom } from '@/test/harness';

beforeEach(() => {
  resetDom();
  fb.events = [makeEvent('a', 'Alpha Summit')];
});
afterEach(() => cleanup());

const css = fs.readFileSync(path.join(__dirname, 'index.css'), 'utf8');

describe('every area page sits in a glass panel', () => {
  const routes = [...ADMIN_MODULES.filter((m) => m.id !== 'expo-booths').map((m) => [m.title, `#/hub/a/${m.id}`] as const), ['User manager', '#/users'] as const];
  it.each(routes)('%s', async (_title, hash) => {
    window.location.hash = hash;
    render(<App />);
    await screen.findByRole('heading', { level: 1 }, { timeout: 15000 });
    const panel = document.querySelector('.glass-panel');
    expect(panel, hash).toBeTruthy();
    expect(panel!.getAttribute('aria-labelledby')).toBeTruthy();
    expect(panel!.className).not.toMatch(/\bbg-white\b/); // an opaque white would hide the glass
  }, 30000);
});

describe('the glass panel styles', () => {
  const rule = (selector: string) => css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)) + 1);

  it('puts the frosted glass on a pseudo-element, so the panel is not a containing block for the dialogs inside it', () => {
    expect(rule('.glass-panel::before')).toMatch(/backdrop-filter:\s*blur\(/);
    expect(rule('.glass-panel {')).not.toMatch(/backdrop-filter/);
  });
  it('is tinted enough for text to stay readable straight on it', () => {
    const alpha = Number(/rgba\(255, 255, 255, ([\d.]+)\)/.exec(rule('.glass-panel::before'))![1]);
    expect(alpha).toBeGreaterThanOrEqual(0.72);
  });
  it('makes the header and body see-through, so the glass is what shows', () => {
    expect(css).toMatch(/\.glass-panel > \* \{\s*background-color: transparent;/);
  });
  it('goes opaque for people who ask for less transparency, and where backdrop blur is missing', () => {
    expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\)[\s\S]*?\.glass-panel::before[\s\S]*?background: #ffffff/);
    expect(css).toMatch(/@supports not[\s\S]*?\.glass-panel::before[\s\S]*?rgba\(255, 255, 255, 0\.9\d\)/);
  });
});

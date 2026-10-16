// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const reset = vi.hoisted(() => ({ verify: vi.fn(), complete: vi.fn() }));
vi.mock('@/lib/firebase', async (orig) => ({
  ...(await import('@/test/harness')).firebaseMock(await orig()),
  verifyResetCode: reset.verify,
  completePasswordReset: reset.complete,
}));

import App from '@/App';
import { fb, makeEvent, resetDom } from '@/test/harness';

const LINK = '/?mode=resetPassword&oobCode=CODE&invited=1';

beforeEach(() => {
  resetDom();
  window.history.pushState({}, '', '/');
  fb.events = [makeEvent('a', 'Alpha Summit')];
  fb.admin = null;
  reset.verify.mockReset().mockResolvedValue({ ok: true, email: 'new@example.com' });
  reset.complete.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
});

const visit = (url: string) => {
  window.history.pushState({}, '', url);
  render(<App />);
};

describe('opening an invitation link', () => {
  it('shows Showrunner\'s own page, with no sign-in needed first, because the person has no password yet', async () => {
    visit(`${LINK}#/`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Showrunner' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Admin Sign In' })).toBeNull();
    expect(reset.verify).toHaveBeenCalledWith('CODE');
  });

  it('is in the app\'s own look: its header and background, and none of the menu a stranger should not see', async () => {
    visit(LINK);
    await screen.findByRole('heading', { level: 1, name: 'Welcome to Showrunner' });
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Showrunner' })).toBeTruthy();
    expect(within(header).queryByRole('link', { name: 'Menu' })).toBeNull();
    expect(within(header).queryByRole('link', { name: /Events/ })).toBeNull();
    expect(document.querySelector('[data-testid="app-backdrop"]')).toBeTruthy();
  });

  it('says nothing about any other app', async () => {
    visit(LINK);
    await screen.findByLabelText('New password');
    expect(document.body.textContent).not.toMatch(/Google Chat|Export To Doc|Firebase/i);
  });

  it('works whatever page the address names after the #', async () => {
    visit(`${LINK}#/hub/a/budget`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Showrunner' })).toBeTruthy();
  });

  it('after the password is set, the code is gone from the address and they are asked to sign in', async () => {
    const u = userEvent.setup();
    visit(LINK);
    await u.type(await screen.findByLabelText('New password'), 'a good password');
    await u.type(screen.getByLabelText('Confirm password'), 'a good password');
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    await screen.findByRole('heading', { level: 1, name: 'Your password is set' });
    await u.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeTruthy();
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#/');
    expect(window.location.href).not.toContain('oobCode');
  });

  it('a link that has already been used says so, and leads on to sign in', async () => {
    const u = userEvent.setup();
    reset.verify.mockResolvedValue({ ok: false, error: 'This link has already been used, or it is not valid. If you have already set a password, sign in. Otherwise ask for a new link.' });
    visit(LINK);
    expect((await screen.findByRole('alert')).textContent).toMatch(/already been used/);
    await u.click(screen.getByRole('button', { name: 'Go to sign in' }));
    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeTruthy();
  });

  it('a reset by someone who already has a password is worded as a reset', async () => {
    visit('/?mode=resetPassword&oobCode=CODE');
    expect(await screen.findByRole('heading', { level: 1, name: 'Reset your Showrunner password' })).toBeTruthy();
  });

  it('is still shown to someone who happens to be signed in already', async () => {
    fb.admin = 'craig_trickett@trimble.com';
    visit(LINK);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Showrunner' })).toBeTruthy();
  });
});

describe('everything else is untouched', () => {
  it('an ordinary visit signed out is still the sign-in screen', async () => {
    visit('/#/');
    expect(await screen.findByRole('heading', { name: 'Admin Sign In' })).toBeTruthy();
    expect(reset.verify).not.toHaveBeenCalled();
  });

  it('other query strings, and other Firebase link kinds, are ignored', async () => {
    for (const q of ['/?utm_source=newsletter#/', '/?mode=verifyEmail&oobCode=X#/', '/?mode=resetPassword#/']) {
      visit(q);
      expect(await screen.findByRole('heading', { name: 'Admin Sign In' }), q).toBeTruthy();
      cleanup();
      window.history.pushState({}, '', '/');
    }
    expect(reset.verify).not.toHaveBeenCalled();
  });

  it('the public staff page is unaffected', async () => {
    visit('/#/event/pub_a');
    expect(await screen.findByRole('link', { name: 'Staff' })).toBeTruthy();
  });
});

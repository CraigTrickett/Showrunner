// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({ list: vi.fn(), grant: vi.fn(), revoke: vi.fn(), invite: vi.fn() }));
vi.mock('@/lib/firebase', () => ({
  listAdminUsers: api.list,
  grantAdminUser: api.grant,
  revokeAdminUser: api.revoke,
  createAdminInvite: api.invite,
  sendAdminPasswordReset: vi.fn(async () => true),
}));

import { UserManagerPage } from './UserManagerPage';
import * as firebase from '@/lib/firebase';
import { ToastContainer, toast } from '@/components/common/Toast';
import { describeViolations, runAxe } from '@/test/axe';

const ME = 'craig_trickett@trimble.com';
const LINK = 'https://app.example.com/?mode=resetPassword&oobCode=CODE&invited=1';
let admins: { email: string; addedBy: string; addedAt: string }[];

beforeEach(() => {
  toast.clear();
  admins = [];
  api.list.mockImplementation(async () => ({ ok: true, data: { owners: [ME, 'craigtrickett@gmail.com'], admins: [...admins] } }));
  api.grant.mockImplementation(async (email: string) => {
    admins.push({ email, addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' });
    return { ok: true, data: { email, alreadyAdmin: false, accountCreated: true } };
  });
  api.revoke.mockImplementation(async (email: string) => {
    admins = admins.filter((a) => a.email !== email);
    return { ok: true, data: { email } };
  });
  api.invite.mockReset().mockImplementation(async (email: string) => ({ ok: true, data: { email, link: LINK, accountCreated: false } }));
});
afterEach(() => cleanup());

const open = async () => {
  render(<><UserManagerPage currentEmail={ME} /><ToastContainer /></>);
  await screen.findByText('Cannot be revoked', { selector: 'span' }).catch(() => {});
  await screen.findAllByText('Owner');
};
const grant = async (u: ReturnType<typeof userEvent.setup>, email: string) => {
  await u.type(screen.getByLabelText('Email address'), email);
  await u.click(screen.getByRole('button', { name: /Grant admin access/ }));
};

describe('inviting a new admin', () => {
  it('no longer relies on Firebase\'s one-time email: it makes an invitation link on the spot', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const panel = await screen.findByRole('region', { name: 'Invitation for new@example.com' });
    expect((within(panel).getByLabelText('Invitation link for new@example.com') as HTMLInputElement).value).toBe(LINK);
    expect(api.invite).toHaveBeenCalledWith('new@example.com');
    expect(vi.mocked(firebase.sendAdminPasswordReset)).not.toHaveBeenCalled();
  });

  it('copies the link', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    await u.click(await screen.findByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toBe(LINK);
    expect(await screen.findByText('Link copied.')).toBeTruthy();
  });

  it('opens Gmail in a NEW tab with the message already written, so it cannot be blocked inside the app\'s frame', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const mail = (await screen.findByRole('link', { name: 'Email invitation' })) as HTMLAnchorElement;
    expect(mail.target).toBe('_blank');
    expect(mail.rel).toContain('noopener');
    const url = new URL(mail.href);
    expect(url.origin + url.pathname).toBe('https://mail.google.com/mail/');
    expect(url.searchParams.get('to')).toBe('new@example.com');
    expect(url.searchParams.get('su')).toBe('You have been given access to Showrunner');
    const body = url.searchParams.get('body')!;
    expect(body).toContain(LINK);
    expect(body).toContain(`${ME} has given you admin access to Showrunner`);
    expect(body + url.href).not.toMatch(/Google Chat|Firebase/);
  });

  it('keeps a plain mail app option, also opened in a new tab', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const other = (await screen.findByRole('link', { name: 'Other mail app' })) as HTMLAnchorElement;
    expect(other.target).toBe('_blank');
    expect(other.getAttribute('href')!.startsWith('mailto:new%40example.com?subject=')).toBe(true);
    expect(decodeURIComponent(other.getAttribute('href')!)).toContain(LINK);
  });

  it('warns that the link is a credential and expires', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const panel = await screen.findByRole('region', { name: /Invitation for/ });
    expect(panel.textContent).toMatch(/Send this only to new@example.com/);
    expect(panel.textContent).toMatch(/works once and stops working after a short time/);
  });

  it('the helper text no longer promises an email', async () => {
    await open();
    expect(screen.getByText(/one is created and you get a link to send them/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/they are emailed a link/);
  });

  it('can be closed', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    await u.click(await screen.findByRole('button', { name: 'Close the invitation' }));
    expect(screen.queryByRole('region', { name: /Invitation for/ })).toBeNull();
  });
});

describe('sending the invitation again', () => {
  it('every admin and owner row has a Send invite button', async () => {
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    expect(screen.getByRole('button', { name: `Send an invitation to ${ME}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send an invitation to craigtrickett@gmail.com' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send an invitation to later@example.com' })).toBeTruthy();
  });

  it('makes a fresh link on request, as often as needed', async () => {
    const u = userEvent.setup();
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    await u.click(screen.getByRole('button', { name: 'Send an invitation to later@example.com' }));
    expect(await screen.findByRole('region', { name: 'Invitation for later@example.com' })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Close the invitation' }));
    await u.click(screen.getByRole('button', { name: 'Send an invitation to later@example.com' }));
    expect(await screen.findByRole('region', { name: 'Invitation for later@example.com' })).toBeTruthy();
    expect(api.invite).toHaveBeenCalledTimes(2);
  });

  it('revoke then grant the same person again: they get a link, which is what failed before', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'again@example.com');
    await screen.findByRole('region', { name: 'Invitation for again@example.com' });
    await u.click(screen.getByRole('button', { name: 'Close the invitation' }));

    await u.click(await screen.findByRole('button', { name: 'Revoke admin access for again@example.com' }));
    const confirmRow = screen.getByText('Revoke access?').closest('tr') as HTMLElement;
    await u.click(within(confirmRow).getByRole('button', { name: /^(Confirm|Revoke)/ })); // the confirmation replaces the row's button
    await screen.findByText('No one else has admin access yet.');

    // The account exists now, so the server says it was not created. No automatic link, but one is a click away.
    api.grant.mockImplementationOnce(async (email: string) => {
      admins.push({ email, addedBy: ME, addedAt: '2026-10-16T09:05:00.000Z' });
      return { ok: true, data: { email, alreadyAdmin: false, accountCreated: false } };
    });
    await grant(u, 'again@example.com');
    expect(await screen.findByText(/They can sign in with their existing account, or use Send invite/)).toBeTruthy();
    await u.click(await screen.findByRole('button', { name: 'Send an invitation to again@example.com' }));
    expect(await screen.findByRole('region', { name: 'Invitation for again@example.com' })).toBeTruthy();
  });

  it('says so if the link could not be made, and keeps the page usable', async () => {
    const u = userEvent.setup();
    api.invite.mockResolvedValue({ ok: false, error: 'Could not reach the server. Please try again.' });
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    await u.click(screen.getByRole('button', { name: 'Send an invitation to later@example.com' }));
    expect(await screen.findByText('Could not reach the server. Please try again.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Invitation for/ })).toBeNull();
    expect((screen.getByRole('button', { name: 'Send an invitation to later@example.com' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('accessibility', () => {
  it('has no axe violations with an invitation showing', async () => {
    const u = userEvent.setup();
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    expect(describeViolations(await runAxe())).toBe('');
    await u.click(screen.getByRole('button', { name: 'Send an invitation to later@example.com' }));
    await screen.findByRole('region', { name: /Invitation for/ });
    expect(describeViolations(await runAxe())).toBe('');
  });

  it('moves focus to the invitation when it appears', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const panel = await screen.findByRole('region', { name: 'Invitation for new@example.com' });
    await vi.waitFor(() => expect(document.activeElement).toBe(panel));
  });
});


describe('a link made in AI Studio\'s private preview', () => {
  const PREVIEW_LINK = 'https://ais-dev-2kmtmfu25ymesrftde2ozw-531125998156.europe-west2.run.app/?mode=resetPassword&oobCode=CODE&invited=1';
  beforeEach(() => {
    localStorage.clear();
    api.invite.mockImplementation(async (email: string) => ({ ok: true, data: { email, link: PREVIEW_LINK, accountCreated: false } }));
  });

  it('is not offered for copying or emailing: it would show everyone else a 403', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const panel = await screen.findByRole('region', { name: 'Invitation for new@example.com' });
    expect(within(panel).getByText(/You are in AI Studio.s private preview/)).toBeTruthy();
    expect(within(panel).getByText(/shows everyone else a 403 error/)).toBeTruthy();
    expect(within(panel).queryByRole('button', { name: 'Copy link' })).toBeNull();
    expect(within(panel).queryByRole('link', { name: 'Email invitation' })).toBeNull();
    expect(within(panel).queryByLabelText(/Invitation link for/)).toBeNull();
  });

  it('asks for the published address, then moves the link there and offers it', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const panel = await screen.findByRole('region', { name: 'Invitation for new@example.com' });
    await u.type(within(panel).getByLabelText('Published app address'), 'dimensions-expo.ai.studio');
    await u.click(within(panel).getByRole('button', { name: 'Use this address' }));
    const link = (await within(panel).findByLabelText('Invitation link for new@example.com')) as HTMLInputElement;
    expect(link.value).toBe('https://dimensions-expo.ai.studio/?mode=resetPassword&oobCode=CODE&invited=1');
    expect(within(panel).getByText('https://dimensions-expo.ai.studio', { selector: 'span' })).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Copy link' })).toBeTruthy();
    expect(within(panel).queryByText(/private preview/)).toBeNull();
    await u.click(within(panel).getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toBe(link.value);
  });

  it('will not take the preview address, or something that is not an address, as the published one', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const panel = await screen.findByRole('region', { name: 'Invitation for new@example.com' });
    const field = within(panel).getByLabelText('Published app address');
    await u.type(field, 'https://ais-dev-abc.europe-west2.run.app');
    await u.click(within(panel).getByRole('button', { name: 'Use this address' }));
    expect((await within(panel).findByRole('alert')).textContent).toMatch(/private preview address/);
    await u.clear(field);
    await u.type(field, 'http://events.example.com');
    await u.click(within(panel).getByRole('button', { name: 'Use this address' }));
    expect((await within(panel).findByRole('alert')).textContent).toMatch(/https:\/\//);
    expect(within(panel).queryByRole('button', { name: 'Copy link' })).toBeNull();
  });

  it('does not submit the grant form behind it when the address is submitted', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const before = api.grant.mock.calls.length;
    const panel = await screen.findByRole('region', { name: 'Invitation for new@example.com' });
    await u.type(within(panel).getByLabelText('Published app address'), 'dimensions-expo.ai.studio{Enter}');
    await within(panel).findByLabelText('Invitation link for new@example.com');
    expect(api.grant.mock.calls.length).toBe(before);
  });

  it('can change the address afterwards', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    const panel = await screen.findByRole('region', { name: 'Invitation for new@example.com' });
    await u.type(within(panel).getByLabelText('Published app address'), 'dimensions-expo.ai.studio');
    await u.click(within(panel).getByRole('button', { name: 'Use this address' }));
    await u.click(await within(panel).findByRole('button', { name: 'Change' }));
    await u.type(within(panel).getByLabelText('Published app address'), 'showrunner.example.com');
    await u.click(within(panel).getByRole('button', { name: 'Use this address' }));
    expect(((await within(panel).findByLabelText('Invitation link for new@example.com')) as HTMLInputElement).value).toBe('https://showrunner.example.com/?mode=resetPassword&oobCode=CODE&invited=1');
  });

  it('has no axe violations asking for the address', async () => {
    const u = userEvent.setup();
    await open();
    await grant(u, 'new@example.com');
    await screen.findByLabelText('Published app address');
    expect(describeViolations(await runAxe())).toBe('');
  });
});


describe('the buttons in each row', () => {
  const rowOf = (who: RegExp | string) =>
    screen.getByRole('rowheader', { name: typeof who === 'string' ? new RegExp(`^${who.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) : who }).closest('tr') as HTMLElement;

  it('every row has Send invite and Revoke side by side, in that order, with no text left over', async () => {
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    for (const who of [ME, 'craigtrickett@gmail.com', 'later@example.com']) {
      const buttons = within(rowOf(who)).getAllByRole('button');
      expect(buttons.map((b) => b.textContent)).toEqual(['Send invite', 'Revoke']);
    }
    expect(document.body.textContent).not.toMatch(/Cannot be revoked|You cannot revoke yourself/);
  });

  it('an owner\'s Revoke is greyed out, says why, and does nothing when pressed', async () => {
    const u = userEvent.setup();
    await open();
    const revoke = within(rowOf(ME)).getByRole('button', { name: /Revoke admin access for/ });
    expect(revoke.getAttribute('aria-disabled')).toBe('true');
    expect(revoke.getAttribute('title')).toBe('Owners cannot be revoked.');
    expect(revoke.getAttribute('aria-label')).toContain('Owners cannot be revoked.');
    expect(revoke.className).toContain('cursor-not-allowed');
    await u.click(revoke);
    expect(screen.queryByText('Revoke access?')).toBeNull();
    expect(api.revoke).not.toHaveBeenCalled();
  });

  it('can still be reached from the keyboard, so the reason can be read', async () => {
    const u = userEvent.setup();
    await open();
    const row = rowOf(ME);
    await u.tab();
    const stops: string[] = [];
    for (let i = 0; i < 12 && !stops.includes('revoke'); i++) {
      if (row.contains(document.activeElement) && /^Revoke/.test((document.activeElement as HTMLElement).textContent || '')) stops.push('revoke');
      else await u.tab();
    }
    expect(stops).toContain('revoke');
  });

  it('your own row, if you are a granted admin, gets a disabled Revoke too', async () => {
    admins = [{ email: 'me@example.com', addedBy: 'x', addedAt: '2026-10-16T09:00:00.000Z' }];
    render(<><UserManagerPage currentEmail="me@example.com" /><ToastContainer /></>);
    await screen.findAllByText('Owner');
    const revoke = within(rowOf(/me@example.com/)).getByRole('button', { name: /Revoke admin access for/ });
    expect(revoke.getAttribute('aria-disabled')).toBe('true');
    expect(revoke.getAttribute('title')).toBe('You cannot revoke your own access.');
  });

  it('a real Revoke still works, and the other people\'s rows are unaffected', async () => {
    const u = userEvent.setup();
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    const revoke = within(rowOf('later@example.com')).getByRole('button', { name: 'Revoke admin access for later@example.com' });
    expect(revoke.getAttribute('aria-disabled')).toBeNull();
    await u.click(revoke);
    expect(await screen.findByText('Revoke access?')).toBeTruthy();
  });

  it('all the Revoke buttons, enabled or not, and all the Send invite buttons, are the same size, so the columns line up', async () => {
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    const size = (b: HTMLElement) => b.className.split(' ').filter((c) => /^(min-w|px|py)-|^text-\[11px\]$/.test(c)).sort().join(' ');
    const revokes = screen.getAllByRole('button', { name: /^Revoke admin access for/ });
    const invites = screen.getAllByRole('button', { name: /^Send an invitation to/ });
    expect(revokes.length).toBe(3);
    expect(new Set(revokes.map(size)).size).toBe(1);
    expect(new Set(invites.map(size)).size).toBe(1);
  });

  it('has no axe violations with the disabled buttons', async () => {
    admins = [{ email: 'later@example.com', addedBy: ME, addedAt: '2026-10-16T09:00:00.000Z' }];
    await open();
    expect(describeViolations(await runAxe())).toBe('');
  });
});

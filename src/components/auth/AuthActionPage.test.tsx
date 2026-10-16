// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({ verify: vi.fn(), complete: vi.fn() }));
vi.mock('@/lib/firebase', () => ({ verifyResetCode: api.verify, completePasswordReset: api.complete }));

import { AuthActionPage } from './AuthActionPage';
import { describeViolations, runAxe } from '@/test/axe';

beforeEach(() => {
  api.verify.mockReset().mockResolvedValue({ ok: true, email: 'new@example.com' });
  api.complete.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => cleanup());

const invited = { mode: 'resetPassword' as const, oobCode: 'CODE', invited: true };
const reset = { ...invited, invited: false };
const fill = async (u: ReturnType<typeof userEvent.setup>, pw = 'a good password', again = pw) => {
  await u.type(await screen.findByLabelText('New password'), pw);
  await u.type(screen.getByLabelText('Confirm password'), again);
};

describe('the set-password page, for a new person', () => {
  it('welcomes them to Showrunner by name, and says whose account it is for', async () => {
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Showrunner' })).toBeTruthy();
    expect(screen.getByText('new@example.com')).toBeTruthy();
    expect(screen.getByText(/finish setting up your Showrunner account/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Set password' })).toBeTruthy();
  });

  it('checks the link before showing a form, and says it is doing so', async () => {
    api.verify.mockReturnValue(new Promise(() => {}));
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toMatch(/Checking your link/);
    expect(screen.queryByLabelText('New password')).toBeNull();
    expect(api.verify).toHaveBeenCalledWith('CODE');
  });

  it('never uses the name of any other app', async () => {
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await screen.findByLabelText('New password');
    expect(document.body.textContent).not.toMatch(/Google Chat|Export To Doc|Firebase/i);
  });
});

describe('the same page, for a reset', () => {
  it('says reset, not welcome', async () => {
    render(<AuthActionPage action={reset} onDone={vi.fn()} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Reset your Showrunner password' })).toBeTruthy();
    expect(screen.getByText(/Choose a new password for/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save password' })).toBeTruthy();
  });
});

describe('choosing a password', () => {
  it('refuses one that is too short, or that does not match, without asking the server', async () => {
    const u = userEvent.setup();
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await fill(u, 'short');
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    expect(screen.getByRole('alert').textContent).toBe('Use at least 8 characters.');
    await u.clear(screen.getByLabelText('New password'));
    await u.clear(screen.getByLabelText('Confirm password'));
    await fill(u, 'a good password', 'a good passworD');
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    expect(screen.getByRole('alert').textContent).toBe('The two passwords do not match.');
    expect(api.complete).not.toHaveBeenCalled();
  });

  it('saves a good one, then offers to sign in, and the password is not kept on screen', async () => {
    const u = userEvent.setup();
    const done = vi.fn();
    render(<AuthActionPage action={invited} onDone={done} />);
    await fill(u);
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    expect(api.complete).toHaveBeenCalledWith('CODE', 'a good password');
    expect(await screen.findByRole('heading', { level: 1, name: 'Your password is set' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/sign in to Showrunner with new@example.com/);
    expect(screen.queryByLabelText('New password')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('shows and hides what was typed', async () => {
    const u = userEvent.setup();
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    const field = (await screen.findByLabelText('New password')) as HTMLInputElement;
    expect(field.type).toBe('password');
    await u.click(screen.getByRole('button', { name: 'Show passwords' }));
    expect(field.type).toBe('text');
    expect((screen.getByLabelText('Confirm password') as HTMLInputElement).type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide passwords' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps the form, with a message, when the server refuses something that can be fixed', async () => {
    const u = userEvent.setup();
    api.complete.mockResolvedValue({ ok: false, error: 'Choose a stronger password of at least 8 characters.' });
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await fill(u);
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/stronger password/);
    expect(screen.getByLabelText('New password')).toBeTruthy();
  });

  it('does not save twice if pressed twice', async () => {
    const u = userEvent.setup();
    api.complete.mockReturnValue(new Promise(() => {}));
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await fill(u);
    const button = screen.getByRole('button', { name: 'Set password' });
    await u.click(button);
    await u.click(button);
    expect(api.complete).toHaveBeenCalledTimes(1);
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('a link that does not work', () => {
  it.each([
    ['expired', 'This link has expired. Ask the person who invited you to send a new one.'],
    ['already used', 'This link has already been used, or it is not valid. If you have already set a password, sign in. Otherwise ask for a new link.'],
  ])('says so plainly when it is %s, and offers a way on instead of a form', async (_name, message) => {
    api.verify.mockResolvedValue({ ok: false, error: message });
    const done = vi.fn();
    const u = userEvent.setup();
    render(<AuthActionPage action={invited} onDone={done} />);
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(screen.queryByLabelText('New password')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Go to sign in' }));
    expect(done).toHaveBeenCalled();
  });

  it('a link that goes stale while the form is open ends the form, since it cannot be retried', async () => {
    const u = userEvent.setup();
    api.complete.mockResolvedValue({ ok: false, error: 'This link has expired. Ask the person who invited you to send a new one.' });
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await fill(u);
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/expired/);
    expect(screen.queryByLabelText('New password')).toBeNull();
  });
});

describe('accessibility of every state', () => {
  it('has no axe violations while checking, ready, invalid, or saved', async () => {
    const u = userEvent.setup();
    api.verify.mockReturnValueOnce(new Promise(() => {}));
    const { unmount } = render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    expect(await runAxe(), 'checking').toEqual([]);
    unmount();

    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await screen.findByLabelText('New password');
    expect(describeViolations(await runAxe())).toBe('');
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    expect(describeViolations(await runAxe())).toBe(''); // with the error showing
    cleanup();

    api.verify.mockResolvedValue({ ok: false, error: 'This link has expired.' });
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await screen.findByRole('alert');
    expect(describeViolations(await runAxe())).toBe('');
    cleanup();

    api.verify.mockResolvedValue({ ok: true, email: 'new@example.com' });
    render(<AuthActionPage action={invited} onDone={vi.fn()} />);
    await fill(u);
    await u.click(screen.getByRole('button', { name: 'Set password' }));
    await screen.findByRole('heading', { name: 'Your password is set' });
    expect(describeViolations(await runAxe())).toBe('');
  });
});

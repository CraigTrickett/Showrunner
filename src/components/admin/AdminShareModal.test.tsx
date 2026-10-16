// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminShareModal } from './AdminShareModal';
import { describeViolations, runAxe } from '@/test/axe';
import type { EventConfig } from '@/types';

const config = { id: 'e1', title: 'Summit', publicKey: 'pub_abc', adminKey: 'adm_xyz' } as EventConfig;
const show = () => render(<AdminShareModal isOpen onClose={vi.fn()} config={config} />);

// jsdom runs at http://localhost:3000, which is a private address, like AI Studio's preview.
beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

describe('the share modal, from a private address', () => {
  it('says so, and until the published address is given the links are the private ones', () => {
    show();
    expect(screen.getByText(/You are in AI Studio.s private preview/)).toBeTruthy();
    expect((screen.getAllByDisplayValue(/#\/event\/pub_abc$/)[0] as HTMLInputElement).value).toBe('http://localhost:3000/#/event/pub_abc');
  });

  it('gives staff the published address once it has been entered', async () => {
    const u = userEvent.setup();
    show();
    await u.type(screen.getByLabelText('Published app address'), 'dimensions-expo.ai.studio');
    await u.click(screen.getByRole('button', { name: 'Use this address' }));
    expect((screen.getAllByDisplayValue(/#\/event\/pub_abc$/)[0] as HTMLInputElement).value).toBe('https://dimensions-expo.ai.studio/#/event/pub_abc');
    expect((screen.getAllByDisplayValue(/#\/admin\/adm_xyz$/)[0] as HTMLInputElement).value).toBe('https://dimensions-expo.ai.studio/#/admin/adm_xyz');
    expect(screen.queryByLabelText('Published app address')).toBeNull();
  });

  it('copies the published link, not the private one', async () => {
    const u = userEvent.setup();
    show();
    await u.type(screen.getByLabelText('Published app address'), 'dimensions-expo.ai.studio');
    await u.click(screen.getByRole('button', { name: 'Use this address' }));
    await u.click(screen.getAllByRole('button', { name: /copy/i })[0]);
    expect(await navigator.clipboard.readText()).toBe('https://dimensions-expo.ai.studio/#/event/pub_abc');
  });

  it('remembers the address next time', async () => {
    const u = userEvent.setup();
    const first = show();
    await u.type(screen.getByLabelText('Published app address'), 'dimensions-expo.ai.studio');
    await u.click(screen.getByRole('button', { name: 'Use this address' }));
    first.unmount();
    show();
    expect(screen.queryByLabelText('Published app address')).toBeNull();
    expect((screen.getAllByDisplayValue(/#\/event\/pub_abc$/)[0] as HTMLInputElement).value).toBe('https://dimensions-expo.ai.studio/#/event/pub_abc');
  });

  it('has no axe violations', async () => {
    show();
    expect(describeViolations(await runAxe())).toBe('');
  });
});

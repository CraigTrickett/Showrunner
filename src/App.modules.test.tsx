// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/firebase', async (orig) => (await import('@/test/harness')).firebaseMock(await orig()));

import App from '@/App';
import { ADMIN_MODULES } from '@/data/adminModules';
import { describeViolations, runAxe } from '@/test/axe';
import { fb, makeEvent, resetDom } from '@/test/harness';

const TASKS = {
  data: {
    tasks: [
      { id: 't1', title: 'Send sponsor logos', moduleId: 'sponsorship', status: 'open', createdAt: '2026-01-01T00:00:00.000Z', dueDate: '2020-01-01' },
      { id: 't2', title: 'Print badges', moduleId: 'badging-registration', status: 'open', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 't3', title: 'A general task' , status: 'open', createdAt: '2026-01-01T00:00:00.000Z' },
    ],
  },
  updatedAt: '2099-01-01T00:00:00.000Z',
};

beforeEach(() => {
  resetDom();
  fb.events = [makeEvent('a', 'Alpha Summit')];
  localStorage.setItem('boothduty_module_a_tasks', JSON.stringify(TASKS));
});
afterEach(() => cleanup());

const menu = async () => {
  window.location.hash = '#/hub/a';
  const view = render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Alpha Summit' });
  return view;
};
const overview = async () => {
  window.location.hash = '#/hub/a/overview';
  const view = render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Overview' });
  return view;
};
const card = (title: string) => {
  const found = screen.getAllByRole('link').filter((a) => within(a).queryByText(title, { exact: true }));
  if (found.length !== 1) throw new Error(`Expected one card titled "${title}", found ${found.length}`);
  return found[0];
};
const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!.textContent!;
const markNotRequired = async (u: ReturnType<typeof userEvent.setup>, ...titles: string[]) => {
  await u.click(screen.getByRole('button', { name: 'Manage modules' }));
  for (const t of titles) await u.click(await screen.findByRole('checkbox', { name: new RegExp(`^${t}`) }));
};

describe('the menu', () => {
  it('has a Manage modules button, and nothing is marked to begin with', async () => {
    await menu();
    expect(screen.getByRole('button', { name: 'Manage modules' })).toBeTruthy();
    expect(screen.queryByText('Not required')).toBeNull();
  });

  it('Manage modules opens the panel, with every area ticked, and it can be closed', async () => {
    const u = userEvent.setup();
    await menu();
    const button = screen.getByRole('button', { name: 'Manage modules' });
    await u.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Uncheck a module to mark it not required. Its data stays available.')).toBeTruthy();
    expect((await screen.findAllByRole('checkbox')).every((b) => (b as HTMLInputElement).checked)).toBe(true);
    await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('unticking an area puts a red Not required badge on its card, and the card still opens it', async () => {
    const u = userEvent.setup();
    await menu();
    await markNotRequired(u, 'Sponsorship', 'Social Event');
    const sponsorship = card('Sponsorship');
    const badge = within(sponsorship).getByText('Not required');
    expect(badge.className).toContain('text-[#9e1b16]');
    expect(within(card('Social Event')).getByText('Not required')).toBeTruthy();
    expect(within(card('Budget')).queryByText('Not required')).toBeNull();
    expect(sponsorship.getAttribute('href')).toBe('#/hub/a/sponsorship'); // its data stays available
  });

  it('the blue icon turns red on a card that is not required, and the faint icon behind it too', async () => {
    const u = userEvent.setup();
    await menu();
    const tile = (title: string) => card(title).querySelector('.glass-card__layer span.rounded-xl') as HTMLElement;
    expect(tile('Sponsorship').className).toContain('bg-[#0063a3]');
    expect(card('Sponsorship').className).not.toContain('glass-card--off');
    await markNotRequired(u, 'Sponsorship');
    expect(tile('Sponsorship').className).toContain('bg-[#b3261e]');
    expect(tile('Sponsorship').className).not.toContain('bg-[#0063a3]');
    expect(card('Sponsorship').className).toContain('glass-card--off');
    expect(tile('Budget').className).toContain('bg-[#0063a3]'); // the others stay blue
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    expect(tile('Sponsorship').className).toContain('bg-[#0063a3]'); // and it goes back
  });

  it('Not required wins over Not built yet on a card that is both', async () => {
    const u = userEvent.setup();
    await menu();
    const unbuilt = ADMIN_MODULES.find((m) => m.status !== 'active' && m.id !== 'overview')!;
    expect(within(card(unbuilt.title)).getByText('Not built yet')).toBeTruthy();
    await markNotRequired(u, unbuilt.title);
    expect(within(card(unbuilt.title)).getByText('Not required')).toBeTruthy();
    expect(within(card(unbuilt.title)).queryByText('Not built yet')).toBeNull();
  });

  it('unticking again takes the badge off', async () => {
    const u = userEvent.setup();
    await menu();
    await markNotRequired(u, 'Sponsorship');
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    expect(within(card('Sponsorship')).queryByText('Not required')).toBeNull();
  });

  it('keeps the choice when the page is opened again', async () => {
    const u = userEvent.setup();
    const first = await menu();
    await markNotRequired(u, 'Sponsorship');
    first.unmount();
    await menu();
    expect(within(card('Sponsorship')).getByText('Not required')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('boothduty_module_a_module-settings')!).data).toEqual({ notRequired: ['sponsorship'] });
  });

  it('is per event: another event is unaffected', async () => {
    const u = userEvent.setup();
    fb.events = [makeEvent('a', 'Alpha Summit'), makeEvent('b', 'Beta Expo')];
    const first = await menu();
    await markNotRequired(u, 'Sponsorship');
    first.unmount();
    window.location.hash = '#/hub/b';
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Beta Expo' });
    expect(within(card('Sponsorship')).queryByText('Not required')).toBeNull();
  });
});

describe('the overview', () => {
  it('has the panel closed, and counts every area to begin with', async () => {
    await overview();
    expect(screen.getByRole('button', { name: /Modules for this event/ }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Not required for this event')).toBeNull();
    expect(stat('Areas needing attention')).toContain(`of ${ADMIN_MODULES.length - 1}`);
    expect(screen.getByRole('button', { name: new RegExp(`^All ${ADMIN_MODULES.length - 1}`) })).toBeTruthy();
  });

  it('moves a not-required area out of the counts and into its own section, saying its data is kept', async () => {
    const u = userEvent.setup();
    await overview();
    const total = ADMIN_MODULES.length - 1;
    await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    await u.click(screen.getByRole('checkbox', { name: /^Social Event/ }));

    expect(stat('Areas needing attention')).toContain(`of ${total - 2}`);
    expect(screen.getByRole('button', { name: new RegExp(`^All ${total - 2}`) })).toBeTruthy();

    const section = screen.getByRole('region', { name: 'Not required for this event' });
    expect(within(section).getByText('Sponsorship')).toBeTruthy();
    expect(within(section).getByText('Social Event')).toBeTruthy();
    expect(within(section).getAllByText('Data retained; excluded from event progress.')).toHaveLength(2);
    expect(within(section).getAllByText('Not required')).toHaveLength(2);

    // and they are no longer among the live areas
    for (const t of ['Sponsorship', 'Social Event']) expect(screen.getAllByText(t, { selector: 'span' }).every((el) => section.contains(el) || el.closest('label'))).toBe(true);
  });

  it('leaves the filter chips adding up to the total', async () => {
    const u = userEvent.setup();
    await overview();
    await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    const n = (label: RegExp) => Number(screen.getByRole('button', { name: label }).querySelector('span')!.textContent);
    const all = n(/^All/);
    expect(n(/^Needs attention/) + n(/^In progress/) + n(/^Complete/) + n(/^Not started/)).toBe(all);
    expect(all).toBe(ADMIN_MODULES.length - 2);
  });

  it('leaves a not-required area\'s tasks out of Open and Overdue, and counts them again when switched back on', async () => {
    const u = userEvent.setup();
    await overview();
    expect(stat('Open tasks')).toContain('3');
    expect(stat('Overdue tasks')).toContain('1');
    await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    expect(stat('Open tasks')).toContain('2');
    expect(stat('Overdue tasks')).toContain('0');
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    expect(stat('Open tasks')).toContain('3');
    expect(stat('Overdue tasks')).toContain('1');
    // the task itself was never touched
    expect(JSON.parse(localStorage.getItem('boothduty_module_a_tasks')!).data.tasks).toHaveLength(3);
  });

  it('a not-required row still opens its area', async () => {
    const u = userEvent.setup();
    await overview();
    await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    const row = within(screen.getByRole('region', { name: 'Not required for this event' })).getByRole('button', { name: /Sponsorship/ });
    await u.click(row);
    expect(window.location.hash).toBe('#/hub/a/sponsorship');
  });

  it('shares the same choice as the menu', async () => {
    const u = userEvent.setup();
    const first = await menu();
    await markNotRequired(u, 'Catering & Hospitality');
    first.unmount();
    await overview();
    await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
    expect((screen.getByRole('checkbox', { name: /^Catering/ }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByRole('region', { name: 'Not required for this event' })).toBeTruthy();
  });
});

describe('accessibility', () => {
  it('menu with the panel open and some marked, and the overview with its new section, have no violations', async () => {
    const u = userEvent.setup();
    const first = await menu();
    await markNotRequired(u, 'Sponsorship');
    expect(describeViolations(await runAxe())).toBe('');
    first.unmount();
    await overview();
    await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
    expect(describeViolations(await runAxe())).toBe('');
  }, 30000);
});

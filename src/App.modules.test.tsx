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

const overview = async () => {
  window.location.hash = '#/hub/a/overview';
  const view = render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Overview' });
  return view;
};
const nav = () => screen.getByLabelText('Navigation');
const navLink = (title: string) => within(nav()).getByRole('link', { name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
const menu = overview;
const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!.textContent!;
const markNotRequired = async (u: ReturnType<typeof userEvent.setup>, ...titles: string[]) => {
  await u.click(screen.getByRole('button', { name: /Modules for this event/ }));
  for (const t of titles) await u.click(await screen.findByRole('checkbox', { name: new RegExp(`^${t}`) }));
};

describe('the navigation panel', () => {
  it('marks nothing as not required to begin with', async () => {
    await menu();
    expect(within(nav()).queryByText('Not required')).toBeNull();
  });

  it('Modules for this event opens a panel with every area ticked, and it can be closed', async () => {
    const u = userEvent.setup();
    await menu();
    const button = screen.getByRole('button', { name: /Modules for this event/ });
    await u.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Uncheck a module to mark it not required. Its data stays available.')).toBeTruthy();
    expect((await screen.findAllByRole('checkbox')).every((b) => (b as HTMLInputElement).checked)).toBe(true);
    await u.click(button);
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('unticking an area tags its link Not required, and the link still opens it', async () => {
    const u = userEvent.setup();
    await menu();
    await markNotRequired(u, 'Sponsorship', 'Social Event');
    const sponsorship = navLink('Sponsorship');
    expect(within(sponsorship).getByText('Not required')).toBeTruthy();
    expect(within(navLink('Social Event')).getByText('Not required')).toBeTruthy();
    expect(within(navLink('Budget')).queryByText('Not required')).toBeNull();
    expect(sponsorship.getAttribute('href')).toBe('#/hub/a/sponsorship'); // its data stays available
  });

  it('Not required wins over Soon on a link that is both', async () => {
    const u = userEvent.setup();
    await menu();
    const unbuilt = ADMIN_MODULES.find((m) => m.status !== 'active' && m.id !== 'overview')!;
    expect(within(navLink(unbuilt.title)).getByText('Soon')).toBeTruthy();
    await markNotRequired(u, unbuilt.title);
    expect(within(navLink(unbuilt.title)).getByText('Not required')).toBeTruthy();
    expect(within(navLink(unbuilt.title)).queryByText('Soon')).toBeNull();
  });

  it('unticking again takes the tag off', async () => {
    const u = userEvent.setup();
    await menu();
    await markNotRequired(u, 'Sponsorship');
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    expect(within(navLink('Sponsorship')).queryByText('Not required')).toBeNull();
  });

  it('keeps the choice when the page is opened again', async () => {
    const u = userEvent.setup();
    const first = await menu();
    await markNotRequired(u, 'Sponsorship');
    first.unmount();
    await menu();
    expect(within(navLink('Sponsorship')).getByText('Not required')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('boothduty_module_a_module-settings')!).data).toEqual({ notRequired: ['sponsorship'] });
  });

  it('is per event: another event is unaffected', async () => {
    const u = userEvent.setup();
    fb.events = [makeEvent('a', 'Alpha Summit'), makeEvent('b', 'Beta Expo')];
    const first = await menu();
    await markNotRequired(u, 'Sponsorship');
    first.unmount();
    window.location.hash = '#/hub/b/overview';
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    expect(within(navLink('Sponsorship')).queryByText('Not required')).toBeNull();
  });
});

describe('picking a module that is not required', () => {
  it('asks first; Cancel closes the dialog and stays put', async () => {
    const u = userEvent.setup();
    await menu();
    await markNotRequired(u, 'Sponsorship');
    await u.click(navLink('Sponsorship'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/currently disabled for this event/)).toBeTruthy();
    await u.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.location.hash).toBe('#/hub/a/overview');
  });

  it('Edit Event Modules goes to the modules section on the Overview and opens it', async () => {
    const u = userEvent.setup();
    await menu();
    await markNotRequired(u, 'Sponsorship');
    await u.click(navLink('Sponsorship'));
    await u.click(await screen.findByRole('button', { name: 'Edit Event Modules' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.location.hash).toBe('#/hub/a/overview?modules');
    expect(screen.getByRole('button', { name: /Modules for this event/ }).getAttribute('aria-expanded')).toBe('true');
  });

  it('the Modules for this event section sits just above Not required for this event', async () => {
    const u = userEvent.setup();
    await menu();
    await markNotRequired(u, 'Sponsorship');
    const panel = screen.getByRole('button', { name: /Modules for this event/ });
    const skipped = await screen.findByRole('heading', { name: /Not required for this event/ });
    expect(panel.compareDocumentPosition(skipped) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Badging & Registration and Other sit in the list with the other modules', async () => {
    await menu();
    const links = within(nav()).getAllByRole('link').map((l) => l.textContent ?? '');
    const idx = (t: string) => links.findIndex((x) => x.startsWith(t));
    expect(idx('Badging & Registration')).toBeGreaterThan(-1);
    expect(idx('Other')).toBeGreaterThan(idx('Badging & Registration'));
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
    for (const t of ['Sponsorship', 'Social Event']) expect(screen.getAllByText(t, { selector: 'span' }).every((el) => section.contains(el) || el.closest('label') || el.closest('aside'))).toBe(true);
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

  it('shares the same choice as the navigation panel', async () => {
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
  it('the overview with the panel open and some areas marked has no violations', async () => {
    const u = userEvent.setup();
    await overview();
    await markNotRequired(u, 'Sponsorship');
    expect(describeViolations(await runAxe())).toBe('');
  }, 30000);
});

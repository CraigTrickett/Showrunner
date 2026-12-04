// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/firebase', async (orig) => (await import('@/test/harness')).firebaseMock(await orig()));

import App from '@/App';
import { toast } from '@/components/common/Toast';
import { ADMIN_MODULES } from '@/data/adminModules';
import { fb, makeEvent, resetDom } from '@/test/harness';

const A = makeEvent('a', 'Alpha Summit', { updatedAt: '2099-05-01T00:00:00.000Z' });
const B = makeEvent('b', 'Beta Summit');

beforeEach(() => {
  resetDom();
  toast.clear();
  fb.events = [A, B];
});
afterEach(() => cleanup());

const open = async (hash: string) => {
  window.location.hash = hash;
  render(<App />);
};
const header = () => screen.getByRole('banner');

const nav = () => screen.getByLabelText('Navigation');
const navLink = (title: string) => within(nav()).getByRole('link', { name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });

describe('opening the app', () => {
  it('opens on All Events, as a page, with no menu in between', async () => {
    await open('');
    expect(await screen.findByRole('heading', { level: 1, name: 'Events' })).toBeTruthy();
    expect(window.location.hash).toBe('');
    expect(await screen.findByRole('link', { name: 'Open Alpha Summit' })).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Open Beta Summit' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('picking an event opens its Overview', async () => {
    const u = userEvent.setup();
    await open('');
    await u.click(await screen.findByRole('link', { name: 'Open Beta Summit' }));
    expect(window.location.hash).toBe('#/hub/b/overview');
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
  });

  it('an event\'s bare address goes to its Overview', async () => {
    await open('#/hub/a');
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
    expect(window.location.hash).toBe('#/hub/a/overview');
  });

  it('is not the create-event page: that is at #/new, behind a New event button', async () => {
    await open('');
    await screen.findByRole('heading', { level: 1, name: 'Events' });
    expect(screen.queryByText('Create Expo Schedule')).toBeNull();
    for (const l of screen.getAllByRole('link', { name: /New event/ })) expect(l.getAttribute('href')).toBe('#/new');
    cleanup();
    await open('#/new');
    expect(await screen.findByRole('heading', { level: 1, name: 'Create Expo Schedule' })).toBeTruthy();
  });

  it('filters events into Upcoming and Past from the navigation panel', async () => {
    const u = userEvent.setup();
    fb.events = [A, makeEvent('old', 'Old Expo', { startDate: '2001-01-01', endDate: '2001-01-02' })];
    await open('');
    await screen.findByRole('link', { name: 'Open Old Expo' });
    await screen.findByRole('link', { name: 'Open Alpha Summit' });
    await u.click(within(nav()).getByRole('link', { name: /^Upcoming/ }));
    expect(screen.queryByRole('link', { name: 'Open Old Expo' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open Alpha Summit' })).toBeTruthy();
    await u.click(within(nav()).getByRole('link', { name: /^Past/ }));
    expect(screen.getByRole('link', { name: 'Open Old Expo' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Alpha Summit' })).toBeNull();
  });
});

describe('every area is a page of its own', () => {
  it('the navigation links every area at #/hub/<event>/<area>, except Expo Booths', async () => {
    await open('#/hub/a/overview');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    for (const m of ADMIN_MODULES.filter((x) => x.id !== 'expo-booths')) expect(navLink(m.title).getAttribute('href')).toBe(`#/hub/a/${m.id}`);
    expect(navLink('Expo Booths').getAttribute('href')).toBe('#/admin/adm_a');
    expect(navLink('Overview').getAttribute('aria-current')).toBe('page');
  });

  it('groups the areas under their categories', async () => {
    await open('#/hub/a/overview');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    for (const g of ['Operations', 'Programming', 'Commercial', 'Logistics']) expect(within(nav()).getByRole('group', { name: g })).toBeTruthy();
    expect(within(within(nav()).getByRole('group', { name: 'Commercial' })).getByRole('link', { name: /^Budget/ })).toBeTruthy();
  });

  it('opening one changes the address and shows a page, not a dialog; All events returns to the list', async () => {
    const u = userEvent.setup();
    await open('#/hub/a/overview');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await u.click(navLink('Budget'));
    expect(window.location.hash).toBe('#/hub/a/budget');
    expect(await screen.findByRole('heading', { level: 1, name: 'Budget' })).toBeTruthy();
    expect(navLink('Budget').getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to menu' })).toBeNull();
    await u.click(within(nav()).getByRole('link', { name: /All events/ }));
    expect(window.location.hash).toBe('#/events');
    expect(await screen.findByRole('heading', { level: 1, name: 'Events' })).toBeTruthy();
  });

  it('the browser back button works between areas', async () => {
    const u = userEvent.setup();
    await open('#/hub/a/overview');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await u.click(navLink('Resources'));
    await screen.findByRole('heading', { level: 1, name: 'Resources' });
    window.history.back();
    await waitFor(() => expect(window.location.hash).toBe('#/hub/a/overview'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
  });

  it('every area can be opened directly from its address, and has a heading and the navigation', async () => {
    for (const m of ADMIN_MODULES.filter((x) => x.id !== 'expo-booths')) {
      await open(`#/hub/a/${m.id}`);
      // Each page's code loads the first time it is opened, which is slower under test than in a browser.
      const h1 = await screen.findByRole('heading', { level: 1 }, { timeout: 15000 });
      expect(h1.textContent, m.id).toContain(m.id === 'keynote-general-session' ? 'Keynote' : m.title.split(' ')[0]);
      expect(screen.queryByRole('dialog'), m.id).toBeNull();
      expect(navLink(m.title).getAttribute('aria-current'), m.id).toBe('page');
      cleanup();
    }
  }, 120000);

  it('Expo Booths goes to the expo floor, also from an area address', async () => {
    await open('#/hub/a/expo-booths');
    await waitFor(() => expect(window.location.hash).toBe('#/admin/adm_a'));
  });

  it('an unknown area or event says so', async () => {
    await open('#/hub/a/not-an-area');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
    cleanup();
    await open('#/hub/gone/budget');
    expect(await screen.findByText(/event could not be found/)).toBeTruthy();
  });

  it('User Manager is a page of its own, reached from the navigation panel', async () => {
    const u = userEvent.setup();
    await open('#/events');
    await screen.findByRole('heading', { level: 1, name: 'Events' });
    await u.click(within(nav()).getByRole('link', { name: 'User Manager' }));
    expect(window.location.hash).toBe('#/users');
    expect(await screen.findByRole('heading', { level: 1, name: 'User manager' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(nav()).getByRole('link', { name: /All events/ }).getAttribute('href')).toBe('#/events');
  });
});

describe('the shell and the header', () => {
  it('every admin page sits in the shell, with no navy header', async () => {
    for (const hash of ['#/', '#/hub/a/overview', '#/hub/a/budget', '#/events', '#/users', '#/new']) {
      await open(hash);
      await waitFor(() => expect(screen.getByLabelText('Navigation'), hash).toBeTruthy());
      expect(screen.queryByRole('banner'), hash).toBeNull();
      cleanup();
    }
  });

  it('on a narrow screen the navigation opens from a button in the toolbar', async () => {
    const u = userEvent.setup();
    await open('#/events');
    await screen.findByRole('heading', { level: 1, name: 'Events' });
    const toggle = screen.getByRole('button', { name: 'Open navigation' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await u.click(toggle);
    expect(screen.getByRole('button', { name: 'Close navigation' }).getAttribute('aria-expanded')).toBe('true');
    await u.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Open navigation' })).toBeTruthy();
  });

  it('the expo floor sits in the shell for an admin, with a link to the staff view', async () => {
    await open('#/admin/adm_a');
    expect(await screen.findByRole('link', { name: 'Staff view' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Staff view' }).getAttribute('href')).toBe('#/event/pub_a');
    expect(navLink('Expo Booths').getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('banner')).toBeNull();
  });

  it('on the staff page, signed in, an admin sees Admin and Staff; the public sees only Staff and no menu', async () => {
    await open('#/event/pub_a');
    expect(await within(header()).findByRole('link', { name: 'Staff' })).toBeTruthy();
    expect(within(header()).getByRole('link', { name: 'Admin' })).toBeTruthy();
    cleanup();
    fb.admin = null;
    await open('#/event/pub_a');
    expect(await within(header()).findByRole('link', { name: 'Staff' })).toBeTruthy();
    expect(within(header()).queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(within(header()).queryByRole('link', { name: 'Menu' })).toBeNull();
    expect(within(header()).queryByRole('link', { name: /Events/ })).toBeNull();
  });

  it('marks the current place in the navigation panel', async () => {
    await open('#/events');
    await screen.findByRole('heading', { level: 1, name: 'Events' });
    expect(within(nav()).getByRole('link', { name: /^All events/ }).getAttribute('aria-current')).toBe('page');
    expect(within(nav()).getByRole('link', { name: /^Past/ }).getAttribute('aria-current')).toBeNull();
  });

  it('the profile menu holds only signing out', async () => {
    const u = userEvent.setup();
    await open('#/hub/a/overview');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await u.click(screen.getByRole('button', { name: /Account menu/ }));
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent?.trim());
    expect(items).toEqual(['Log out']);
  });
});

describe('the staff page stays open to anyone with the link', () => {
  it('signed out, the staff address opens with no sign-in, while every menu page asks for one', async () => {
    fb.admin = null;
    await open('#/event/pub_a');
    expect(await within(header()).findByRole('link', { name: 'Staff' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Admin Sign In' })).toBeNull();
    cleanup();
    for (const hash of ['#/', '#/hub/a', '#/hub/a/budget', '#/users', '#/events', '#/new']) {
      await open(hash);
      expect(await screen.findByRole('heading', { name: 'Admin Sign In' }), hash).toBeTruthy();
      cleanup();
    }
  });
});

describe('not-found and odd addresses', () => {
  it('an unknown address says so rather than silently going home', async () => {
    await open('#/unknown');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to all events' }).getAttribute('href')).toBe('#/');
  });

  it('a query string or trailing slash on a good address still works', async () => {
    await open('#/hub/a/overview?utm=x');
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
    cleanup();
    await open('#/new/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Create Expo Schedule' })).toBeTruthy();
    cleanup();
    await open('#/EVENTS');
    expect(await screen.findByRole('heading', { level: 1, name: 'Events' })).toBeTruthy();
  });

  it('hostile text in the address is shown as text, never run', async () => {
    await open('#/hub/<img src=x onerror=alert(1)>');
    expect(await screen.findByText(/event could not be found/)).toBeTruthy();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });
});

describe('the All Events page sections', () => {
  it('lists Current and upcoming events above Past events', async () => {
    fb.events = [
      makeEvent('old', 'Old Expo', { startDate: '2020-01-01', endDate: '2020-01-02' }),
      makeEvent('new', 'New Expo', { startDate: '2099-01-01', endDate: '2099-01-02' }),
    ];
    window.location.hash = '#/';
    render(<App />);
    const current = await screen.findByRole('heading', { name: /Current and upcoming events/ });
    const past = screen.getByRole('heading', { name: /^Past events/ });
    expect(current.compareDocumentPosition(past) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const newLink = screen.getByRole('link', { name: 'Open New Expo' });
    const oldLink = screen.getByRole('link', { name: 'Open Old Expo' });
    expect(past.compareDocumentPosition(oldLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(current.compareDocumentPosition(newLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(newLink.compareDocumentPosition(past) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('Session Schedule navigation', () => {
  it('lists View Agenda and, under Setup, Sessions, Rooms and Days, and switches the view', async () => {
    const u = userEvent.setup();
    fb.events = [makeEvent('a', 'Alpha Summit')];
    window.location.hash = '#/hub/a/schedule';
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Session Schedule' });
    const group = within(screen.getByRole('group', { name: 'Session Schedule' }));
    expect(group.getAllByRole('link').map((l) => l.textContent)).toEqual(['View Agenda', 'Sessions', 'Rooms', 'Days']);
    await u.click(group.getByRole('link', { name: 'Rooms' }));
    expect(window.location.hash).toBe('#/hub/a/schedule?view=rooms');
    expect(group.getByRole('link', { name: 'Rooms' }).getAttribute('aria-current')).toBe('page');
    await u.click(group.getByRole('link', { name: 'View Agenda' }));
    expect(group.getByRole('link', { name: 'View Agenda' }).getAttribute('aria-current')).toBe('page');
  });
});

// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const db = vi.hoisted(() => ({ pushed: [] as { eventId: string; moduleId: string }[] }));
vi.mock('@/lib/firebase', async (orig) => ({
  ...(await import('@/test/harness')).firebaseMock(await orig()),
  pushEventToFirebaseAsAdmin: async () => true,
  fetchModuleDoc: async () => undefined,
  pushModuleDoc: async (eventId: string, moduleId: string) => {
    db.pushed.push({ eventId, moduleId });
    return true;
  },
  fetchEventByKey: async (key: string) =>
    key === 'adm_a'
      ? { role: 'admin', data: { config: {}, slots: [], roster: [{ id: 's1', name: 'Ann', email: 'ann@x.com', totalBookedHours: 4 }, { id: 's2', name: 'Bob', email: '', totalBookedHours: 0 }] } }
      : null,
}));

import App from '@/App';
import { storage } from '@/lib/storage';
import { describeViolations, runAxe } from '@/test/axe';
import { fb, makeEvent, resetDom } from '@/test/harness';

const person = { id: 'stk_1', name: 'Sarah Chen' };
const put = (eventId: string, moduleId: string, data: unknown) => localStorage.setItem(`boothduty_module_${eventId}_${moduleId}`, JSON.stringify({ data, updatedAt: '2099-01-01T00:00:00.000Z' }));
const get = (eventId: string, moduleId: string) => JSON.parse(localStorage.getItem(`boothduty_module_${eventId}_${moduleId}`) || 'null')?.data;

const seedOldEvent = () => {
  put('a', 'stakeholders', [{ id: 'stk_1', eventId: 'a', firstName: 'Sarah', lastName: 'Chen', email: 's@x.com', team: 'Executive', involvedWith: [], createdAt: '2099-01-01T00:00:00.000Z' }]);
  put('a', 'tasks', { tasks: [{ id: 't1', title: 'Book the venue', status: 'done', completedAt: '2099-02-01T00:00:00.000Z', createdAt: '2099-01-01T00:00:00.000Z', dueDate: '2099-09-14', moduleId: 'other', owner: person }] });
  put('a', 'budget', {
    currency: 'USD', categories: [{ id: 'c1', name: 'Booth space' }],
    approvals: [{ id: 'ap1', version: 1, total: 90000, allocations: { c1: 90000 }, confirmedOn: '2099-01-10', authorisedBy: person, recordedAt: '2099-01-10T00:00:00.000Z' }],
    lines: [{ id: 'l1', categoryId: 'c1', description: 'Booth', forecast: 60000, committed: 55000, actual: 54000, closed: true, poNumber: 'PO-1', createdAt: '2099-01-01T00:00:00.000Z' }],
  });
  put('a', 'resources', { resources: [{ id: 'r1', title: 'Floor plan', url: 'https://docs.example.com/floor-plan', categoryId: 'expo-booths', owner: person, createdAt: '2099-01-01T00:00:00.000Z' }] });
  put('a', 'other', { notes: [{ id: 'n1', title: 'Parking', body: 'Level 2', createdAt: 'x', updatedAt: 'y' }], links: [{ id: 'k1', title: 'Venue site', url: 'https://venue.example.com', createdAt: 'x' }] });
  put('a', 'module-settings', { notRequired: ['sponsorship'] });
};

beforeEach(() => {
  resetDom();
  db.pushed.length = 0;
  fb.events = [makeEvent('a', 'Alpha Summit')];
  seedOldEvent();
});
afterEach(() => cleanup());

const openDialog = async (u: ReturnType<typeof userEvent.setup>) => {
  window.location.hash = '#/events';
  render(<App />);
  const button = await screen.findByRole('button', { name: 'Create a new event based on Alpha Summit' }, { timeout: 15000 });
  await u.click(button);
  return { button, dialog: await screen.findByRole('dialog') };
};
const snapshotOfOld = () => JSON.stringify(Object.keys(localStorage).filter((k) => k.includes('_a_') || k.endsWith('_a')).sort().map((k) => [k, localStorage.getItem(k)]));
const newEvent = () => Object.values(storage.getAll()).find((e) => e.config.id !== 'a')!;

describe('the Duplicate button and dialog', () => {
  it('is on every event, and opens a dialog with the setup filled in and the name selected', async () => {
    const u = userEvent.setup();
    const { dialog } = await openDialog(u);
    expect(within(dialog).getByRole('heading', { name: /New event from .Alpha Summit./ })).toBeTruthy();
    const name = within(dialog).getByLabelText('Event name') as HTMLInputElement;
    expect(name.value).toBe('Copy of Alpha Summit');
    expect(document.activeElement).toBe(name);
    expect((within(dialog).getByLabelText('Starts') as HTMLInputElement).value).toBe('2100-11-08');
    expect((within(dialog).getByLabelText('Ends') as HTMLInputElement).value).toBe('2100-11-10');
    expect((within(dialog).getByLabelText('Location') as HTMLInputElement).value).toBe('Las Vegas');
    expect(within(dialog).getByText(/The original is not changed/)).toBeTruthy();
  });

  it('says plainly what comes across and what is left behind', async () => {
    const u = userEvent.setup();
    const { dialog } = await openDialog(u);
    const comes = within(dialog).getByRole('region', { name: 'Comes across' });
    const left = within(dialog).getByRole('region', { name: 'Left behind' });
    expect(comes.textContent).toMatch(/Deadlines move with the event dates and are marked Indicative/);
    expect(comes.textContent).toMatch(/What was approved last time becomes a draft/);
    expect(left.textContent).toMatch(/Links to documents/);
    expect(left.textContent).toMatch(/Committed and actual spend/);
  });

  it('describes the new event\'s length as the dates are changed', async () => {
    const u = userEvent.setup();
    const { dialog } = await openDialog(u);
    expect(within(dialog).getByRole('status').textContent).toMatch(/3 days, \d+ shifts/);
  });

  it('will not let you create it without a name, or with the end before the start', async () => {
    const u = userEvent.setup();
    const { dialog } = await openDialog(u);
    const create = within(dialog).getByRole('button', { name: 'Create event' }) as HTMLButtonElement;
    await u.clear(within(dialog).getByLabelText('Event name'));
    expect(within(dialog).getByRole('status').textContent).toBe('Give the new event a name.');
    expect(create.disabled).toBe(true);
    await u.type(within(dialog).getByLabelText('Event name'), 'Alpha 2100');
    expect(create.disabled).toBe(false);
    await u.clear(within(dialog).getByLabelText('Ends'));
    await u.type(within(dialog).getByLabelText('Ends'), '2100-11-01');
    expect(create.disabled).toBe(true);
  });

  it('the close button and Cancel have different names, so each can be told apart by a screen reader', async () => {
    const u = userEvent.setup();
    const { dialog } = await openDialog(u);
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });

  it('Cancel, and Escape, close it and create nothing; focus goes back to the button', async () => {
    const u = userEvent.setup();
    const { button } = await openDialog(u);
    await u.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
    await u.click(button);
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(Object.keys(storage.getAll())).toEqual([]);
    expect(db.pushed).toEqual([]);
  });

  it('has no axe violations', async () => {
    const u = userEvent.setup();
    await openDialog(u);
    expect(describeViolations(await runAxe())).toBe('');
  });
});

describe('creating the new event', () => {
  const create = async (u: ReturnType<typeof userEvent.setup>, name = 'Alpha Summit 2100') => {
    const { dialog } = await openDialog(u);
    await u.clear(within(dialog).getByLabelText('Event name'));
    await u.type(within(dialog).getByLabelText('Event name'), name);
    await u.click(within(dialog).getByRole('button', { name: 'Create event' }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/hub\/evt_/), { timeout: 15000 });
  };

  it('makes the new event, with its shifts, and opens its menu', async () => {
    const u = userEvent.setup();
    await create(u);
    const made = newEvent();
    expect(made.config).toMatchObject({ title: 'Alpha Summit 2100', location: 'Las Vegas', startDate: '2100-11-08', endDate: '2100-11-10', dailyStartTime: '09:00', dailyEndTime: '17:00', slotDurationMinutes: 60, staffCapacityPerSlot: 2, timezone: 'Europe/London' });
    expect(made.slots.length).toBeGreaterThan(0);
    expect(window.location.hash).toBe(`#/hub/${made.config.id}/overview`);
  });

  it('brings the staff names across, but not their shifts, hours or contact details', async () => {
    const u = userEvent.setup();
    await create(u);
    const roster = newEvent().roster;
    expect(roster.map((m) => m.name)).toEqual(['Ann', 'Bob']);
    expect(roster.every((m) => m.totalBookedHours === 0)).toBe(true);
    expect(roster.every((m) => !m.email)).toBe(true);
    expect(newEvent().slots.every((s) => s.bookings.length === 0)).toBe(true);
  });

  it('brings across the stakeholders, notes and which areas are required', async () => {
    const u = userEvent.setup();
    await create(u);
    const id = newEvent().config.id;
    expect(get(id, 'stakeholders')).toEqual([expect.objectContaining({ id: 'stk_1', eventId: id, firstName: 'Sarah' })]);
    expect(get(id, 'other').notes).toEqual([expect.objectContaining({ title: 'Parking' })]);
    expect(get(id, 'module-settings')).toEqual({ notRequired: ['sponsorship'] });
  });

  it('does NOT bring a single link to a document', async () => {
    const u = userEvent.setup();
    await create(u);
    const id = newEvent().config.id;
    expect(localStorage.getItem(`boothduty_module_${id}_resources`)).toBeNull();
    expect(get(id, 'other').links).toEqual([]);
    const everythingForTheNewEvent = Object.keys(localStorage).filter((k) => k.includes(id)).map((k) => localStorage.getItem(k)).join(' ');
    expect(everythingForTheNewEvent).not.toMatch(/docs\.example\.com|venue\.example\.com/);
  });

  it('keeps the budget forecast but NOT the committed or actual figures, and turns last approval into a draft', async () => {
    const u = userEvent.setup();
    await create(u);
    const budget = get(newEvent().config.id, 'budget');
    expect(budget.lines[0]).toMatchObject({ description: 'Booth', forecast: 60000, closed: false });
    expect(budget.lines[0].committed).toBeUndefined();
    expect(budget.lines[0].actual).toBeUndefined();
    expect(budget.lines[0].poNumber).toBeUndefined();
    expect(budget.approvals).toEqual([]);
    expect(budget.draft).toEqual({ total: 90000, allocations: { c1: 90000 } });
  });

  it('moves the deadlines with the dates, reopens the tasks, and marks the dates indicative', async () => {
    const u = userEvent.setup();
    await create(u);
    const [task] = get(newEvent().config.id, 'tasks').tasks;
    expect(task).toMatchObject({ title: 'Book the venue', status: 'open', dueDate: '2100-09-13', dateIndicative: true });
    expect(task.completedAt).toBeUndefined();
  });

  it('changes NOTHING on the original event, and writes nothing to it', async () => {
    const u = userEvent.setup();
    const before = snapshotOfOld();
    expect(before.length).toBeGreaterThan(50);
    await create(u);
    expect(snapshotOfOld()).toBe(before);
    expect(db.pushed.length).toBeGreaterThan(0);
    expect(db.pushed.every((p) => p.eventId !== 'a')).toBe(true);
    expect(fb.events).toHaveLength(1);
    expect(fb.events[0].title).toBe('Alpha Summit');
  });

  it('can be done again from the same event, and each copy is its own event', async () => {
    const u = userEvent.setup();
    await create(u, 'First copy');
    cleanup();
    window.location.hash = '';
    await create(u, 'Second copy');
    const made = Object.values(storage.getAll());
    expect(made.map((e) => e.config.title).sort()).toEqual(['First copy', 'Second copy']);
    expect(new Set(made.map((e) => e.config.id)).size).toBe(2);
  });
});

describe('an indicative deadline', () => {
  it('shows as Indicative in the new event, and a click confirms it', async () => {
    const u = userEvent.setup();
    const { dialog } = await openDialog(u);
    await u.click(within(dialog).getByRole('button', { name: 'Create event' }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/hub\/evt_/), { timeout: 15000 });
    const id = newEvent().config.id;
    cleanup();

    window.location.hash = `#/hub/${id}/other`;
    render(<App />);
    await u.click(await screen.findByRole('button', { name: /^Book the venue/ }, { timeout: 15000 })); // the task's details open beside the list
    const chip = await screen.findByRole('button', { name: /Confirm the date of task Book the venue/ }, { timeout: 15000 });
    expect(chip.textContent).toBe('Indicative');
    await u.click(chip);
    expect(screen.queryByRole('button', { name: /Confirm the date of task/ })).toBeNull();
    expect(get(id, 'tasks').tasks[0].dateIndicative).toBeUndefined();
    expect(get(id, 'tasks').tasks[0].dueDate).toBe('2100-09-13'); // the date itself is kept
  }, 30000);

  it('is confirmed too when someone sets the date themselves', async () => {
    const u = userEvent.setup();
    const { dialog } = await openDialog(u);
    await u.click(within(dialog).getByRole('button', { name: 'Create event' }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/hub\/evt_/), { timeout: 15000 });
    const id = newEvent().config.id;
    cleanup();

    window.location.hash = `#/hub/${id}/other`;
    render(<App />);
    await u.click(await screen.findByRole('button', { name: /^Book the venue/ }, { timeout: 15000 }));
    const date = (await screen.findByLabelText('Due date of task Book the venue', {}, { timeout: 15000 })) as HTMLInputElement;
    await u.clear(date);
    await u.type(date, '2100-09-20');
    await waitFor(() => expect(get(id, 'tasks').tasks[0]).toMatchObject({ dueDate: '2100-09-20' }));
    expect(get(id, 'tasks').tasks[0].dateIndicative).toBeUndefined();
    expect(screen.queryByRole('button', { name: /Confirm the date of task/ })).toBeNull();
  }, 30000);
});

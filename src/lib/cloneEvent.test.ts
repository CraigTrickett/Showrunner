import { describe, it, expect, vi } from 'vitest';
import type { EventConfig } from '@/types';
import {
  buildClonedModules,
  CLONED_MODULE_IDS,
  cloneBudget,
  cloneEssentials,
  cloneKeynote,
  cloneOther,
  cloneSchedule,
  cloneStakeholders,
  cloneTasks,
  daysBetween,
  duplicateEvent,
  shiftIsoDate,
  suggestedDates,
  validateChoice,
} from './cloneEvent';
import type { CloneContext, CloneDeps, DuplicateChoice } from './cloneEvent';

const NOW = '2027-01-05T09:00:00.000Z';
// A year on, the same weekday: 9 Nov 2026 is a Monday, and so is 8 Nov 2027.
const CTX: CloneContext = { newEventId: 'new', shiftDays: 364, newStart: '2027-11-08', newEnd: '2027-11-09', now: NOW };

const SOURCE: EventConfig = {
  id: 'old', title: 'Summit 2026', description: 'Annual summit', location: 'Las Vegas', timezone: 'America/Los_Angeles',
  startDate: '2026-11-09', endDate: '2026-11-11', dailyStartTime: '09:00', dailyEndTime: '17:00', slotDurationMinutes: 60,
  staffCapacityPerSlot: 2, adminKey: 'adm_old', publicKey: 'pub_old', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
};
const CHOICE: DuplicateChoice = { title: 'Summit 2027', startDate: '2027-11-08', endDate: '2027-11-09', location: 'Las Vegas', includeRoster: true };

const person = { id: 'stk_1', name: 'Sarah Chen' };
const STAKEHOLDERS = [{ id: 'stk_1', eventId: 'old', firstName: 'Sarah', lastName: 'Chen', email: 's@x.com', team: 'Executive', involvedWith: ['Budget'], createdAt: '2025-01-01T00:00:00.000Z' }];
const TASKS = {
  tasks: [
    { id: 't1', title: 'Book venue', status: 'done', completedAt: '2026-03-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z', dueDate: '2026-09-14', moduleId: 'budget', owner: person, raisedBy: 'Craig, 5 Aug', notes: 'Ask about parking' },
    { id: 't2', title: 'No date', status: 'open', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 't3', title: 'Bad date', status: 'open', createdAt: '2026-01-01T00:00:00.000Z', dueDate: 'next week' },
  ],
};
const BUDGET = {
  currency: 'USD',
  categories: [{ id: 'c1', name: 'Booth space' }, { id: 'c2', name: 'Travel' }],
  approvals: [
    { id: 'a1', version: 1, total: 100000, allocations: { c1: 60000, c2: 40000 }, confirmedOn: '2026-01-10', authorisedBy: person, recordedAt: '2026-01-10T00:00:00.000Z' },
    { id: 'a2', version: 2, total: 120000, allocations: { c1: 70000, c2: 50000 }, confirmedOn: '2026-03-10', authorisedBy: person, reference: 'FIN-9', recordedAt: '2026-03-10T00:00:00.000Z' },
  ],
  lines: [{ id: 'l1', categoryId: 'c1', description: 'Booth', vendor: 'Expo Co', owner: person, forecast: 60000, committed: 55000, actual: 54000, closed: true, invoiceDate: '2026-08-01', dueDate: '2026-09-01', poNumber: 'PO-1', notes: 'Corner booth', createdAt: '2026-02-01T00:00:00.000Z' }],
};
const SCHEDULE = {
  layouts: [{ id: 'layout_theatre', name: 'Theatre' }],
  rooms: [{ id: 'r1', name: 'Murano 3202', capacities: { layout_theatre: 60 } }],
  combinations: [],
  sessions: [
    { id: 's1', title: 'Opening', origin: 'internal', speakers: [person], tags: ['Tekla'], durationMinutes: 60, spaceId: 'r1', layoutId: 'layout_theatre', date: '2026-11-09', startTime: '10:00', presentationUrl: 'https://deck.example.com/a' },
    { id: 's2', title: 'Last day talk', origin: 'internal', speakers: [], tags: [], durationMinutes: 45, spaceId: 'r1', date: '2026-11-11', startTime: '14:00' },
    { id: 's3', title: 'Waiting', origin: 'external', speakers: [], tags: [], durationMinutes: 30 },
  ],
  settings: { slotMinutes: 30, dayStart: '09:00', dayEnd: '17:00' },
  dayBlocks: { '2026-11-09': [{ id: 'b1', kind: 'break', label: 'LUNCH', start: '12:00', end: '13:00' }], '2026-11-11': [{ id: 'b2', kind: 'break', label: 'LUNCH', start: '12:00', end: '13:00' }] },
  daySetups: { '2026-11-09': { r1: 'layout_theatre' }, '2026-11-11': { r1: 'layout_theatre' } },
};
const KEYNOTE = [
  {
    id: 'k1', eventId: 'old', title: 'Opening keynote', date: '2026-11-10', startTime: '09:00', endTime: '10:00', stageOrRoom: 'Main', currentStage: 'signed_off',
    slideDeckUrl: 'https://deck.example.com/keynote', assignedSpeakerIds: ['stk_1'],
    stage1Narrative: { confirmedNarrative: true, themeStatement: 'Build', coreMessage: 'Together', flowHandoverNotes: '', hasConnectingGraphics: false, customerInvolvementNotes: '', customerCompanies: [] },
    weeklyMeeting: { enabled: true, dayOfWeek: 'Tuesday', time: '10:00', meetingUrl: 'https://meet.example.com/x' },
    rehearsals: [{ id: 'rh1', title: 'Dry run', targetDate: '2026-10-09', time: '10:00', locationOrUrl: 'Room 1', isCompleted: true }],
    segments: [{ id: 'g1', order: 1, time: '09:00', durationMinutes: 20, topic: 'Intro', speakerIds: ['stk_1'], speakerNames: 'Sarah Chen', slideDeckLink: 'https://slides.example.com/1' }],
    signedOffBy: 'Craig', signedOffAt: '2026-10-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z',
  },
];

describe('moving dates', () => {
  it('counts whole days between two dates, forwards and back', () => {
    expect(daysBetween('2026-11-09', '2027-11-08')).toBe(364);
    expect(daysBetween('2027-11-08', '2026-11-09')).toBe(-364);
    expect(daysBetween('2026-11-09', '2026-11-09')).toBe(0);
  });
  it('moves a date across a month end, a year end and a leap day', () => {
    expect(shiftIsoDate('2026-12-30', 3)).toBe('2027-01-02');
    expect(shiftIsoDate('2027-12-31', 1)).toBe('2028-01-01');
    expect(shiftIsoDate('2028-02-28', 1)).toBe('2028-02-29');
    expect(shiftIsoDate('2027-02-28', 1)).toBe('2027-03-01');
    expect(shiftIsoDate('2026-11-09', -9)).toBe('2026-10-31');
  });
  it('says null for anything that is not a real date, rather than guessing', () => {
    for (const bad of ['', 'next week', '2026-02-30', '2026-13-01', '26-11-09', undefined, null, 42]) {
      expect(shiftIsoDate(bad, 5), String(bad)).toBeNull();
    }
    expect(daysBetween('x', '2027-01-01')).toBeNull();
  });
  it('suggests dates a year on, the same weekday, for the same length', () => {
    const s = suggestedDates(SOURCE);
    expect(s).toEqual({ startDate: '2027-11-08', endDate: '2027-11-10' });
    expect(new Date(`${s.startDate}T00:00:00Z`).getUTCDay()).toBe(new Date(`${SOURCE.startDate}T00:00:00Z`).getUTCDay());
  });
});

describe('key stakeholders', () => {
  it('come across with the same ids, so references to them still work, belonging to the new event', () => {
    const out = cloneStakeholders(STAKEHOLDERS, CTX);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'stk_1', eventId: 'new', firstName: 'Sarah', email: 's@x.com', team: 'Executive', involvedWith: ['Budget'], createdAt: NOW });
  });
  it('survive damaged data', () => {
    expect(cloneStakeholders(null, CTX)).toEqual([]);
    expect(cloneStakeholders([null, 7, 'x', { name: 'no id' }, STAKEHOLDERS[0]], CTX)).toHaveLength(1);
  });
});

describe('tasks and deadlines', () => {
  const out = cloneTasks(TASKS, CTX).tasks;
  it('come back open, with the completion forgotten', () => {
    expect(out.every((t) => t.status === 'open')).toBe(true);
    expect(out.find((t) => t.id === 't1')!.completedAt).toBeUndefined();
    expect(out.every((t) => t.createdAt === NOW)).toBe(true);
  });
  it('keep what they were about: the area, owner, notes and who raised it', () => {
    expect(out.find((t) => t.id === 't1')).toMatchObject({ title: 'Book venue', moduleId: 'budget', owner: person, raisedBy: 'Craig, 5 Aug', notes: 'Ask about parking' });
  });
  it('have deadlines moved by the same distance as the event, and marked indicative', () => {
    expect(out.find((t) => t.id === 't1')).toMatchObject({ dueDate: '2027-09-13', dateIndicative: true });
    expect(daysBetween('2026-09-14', '2027-09-13')).toBe(364);
  });
  it('do not invent a deadline for a task that had none, or one that was not a date', () => {
    expect(out.find((t) => t.id === 't2')).toMatchObject({ dueDate: undefined, dateIndicative: undefined });
    expect(out.find((t) => t.id === 't3')).toMatchObject({ dueDate: undefined, dateIndicative: undefined });
  });
  it('move backwards for an event that is earlier', () => {
    const early = cloneTasks(TASKS, { ...CTX, shiftDays: -30 }).tasks.find((t) => t.id === 't1')!;
    expect(early.dueDate).toBe('2026-08-15');
  });
  it('survive damaged data', () => {
    expect(cloneTasks(null, CTX).tasks).toEqual([]);
    expect(cloneTasks({ tasks: [null, 3, TASKS.tasks[1]] }, CTX).tasks).toHaveLength(1);
  });
});

describe('the budget', () => {
  const out = cloneBudget(BUDGET, CTX);
  it('keeps the categories, currency, and each line\'s forecast, vendor, owner and notes', () => {
    expect(out.currency).toBe('USD');
    expect(out.categories).toEqual(BUDGET.categories);
    expect(out.lines[0]).toMatchObject({ id: 'l1', categoryId: 'c1', description: 'Booth', vendor: 'Expo Co', owner: person, forecast: 60000, notes: 'Corner booth' });
  });
  it('does NOT copy committed or actual figures', () => {
    expect(out.lines[0].committed).toBeUndefined();
    expect(out.lines[0].actual).toBeUndefined();
  });
  it('does not copy invoices, due dates or PO numbers, and reopens the line', () => {
    expect(out.lines[0]).toMatchObject({ closed: false, invoiceDate: undefined, dueDate: undefined, poNumber: undefined, createdAt: NOW });
  });
  it('does not carry the old approvals: they authorised last event\'s spend, not this one\'s', () => {
    expect(out.approvals).toEqual([]);
  });
  it('turns the latest approved figures into the new event\'s draft, to be confirmed', () => {
    expect(out.draft).toEqual({ total: 120000, allocations: { c1: 70000, c2: 50000 } });
  });
  it('uses the highest version as the latest, whatever order they are stored in', () => {
    const shuffled = { ...BUDGET, approvals: [BUDGET.approvals[1], BUDGET.approvals[0]] };
    expect(cloneBudget(shuffled, CTX).draft!.total).toBe(120000);
  });
  it('keeps an existing draft if nothing was ever approved', () => {
    const drafted = { ...BUDGET, approvals: [], draft: { total: 5000, allocations: { c1: 5000 } } };
    expect(cloneBudget(drafted, CTX).draft).toEqual({ total: 5000, allocations: { c1: 5000 } });
  });
  it('has no draft if there was nothing to start from', () => {
    expect(cloneBudget({ ...BUDGET, approvals: [] }, CTX).draft).toBeUndefined();
  });
  it('does not change the original', () => {
    const before = JSON.stringify(BUDGET);
    cloneBudget(BUDGET, CTX);
    expect(JSON.stringify(BUDGET)).toBe(before);
  });
  it('survives damaged data', () => {
    expect(cloneBudget(null, CTX).lines).toEqual([]);
    expect(cloneBudget('x', CTX).approvals).toEqual([]);
  });
});

describe('the schedule', () => {
  const out = cloneSchedule(SCHEDULE, CTX);
  it('keeps the rooms, layouts and settings', () => {
    expect(out.rooms).toEqual(SCHEDULE.rooms);
    expect(out.layouts).toEqual(SCHEDULE.layouts);
    expect(out.settings).toMatchObject({ slotMinutes: 30, dayStart: '09:00', dayEnd: '17:00' });
  });
  it('moves the agenda with the dates, keeping the room and time', () => {
    expect(out.sessions.find((s) => s.id === 's1')).toMatchObject({ date: '2027-11-08', startTime: '10:00', spaceId: 'r1', layoutId: 'layout_theatre', title: 'Opening', tags: ['Tekla'] });
  });
  it('does not copy a link to a presentation', () => {
    expect(out.sessions.every((s) => !('presentationUrl' in s) || s.presentationUrl === undefined)).toBe(true);
  });
  it('sends a session whose day does not exist in the new event back to waiting to be placed', () => {
    const late = out.sessions.find((s) => s.id === 's2')!;
    expect(late.date).toBeUndefined();
    expect(late.startTime).toBeUndefined();
    expect(late.spaceId).toBeUndefined();
    expect(late.title).toBe('Last day talk');
  });
  it('leaves a session that was never placed as it was', () => {
    expect(out.sessions.find((s) => s.id === 's3')).toMatchObject({ title: 'Waiting', origin: 'external' });
    expect(out.sessions.find((s) => s.id === 's3')!.date).toBeUndefined();
  });
  it('moves the break blocks and room set-ups with the dates, and drops those for days that no longer exist', () => {
    expect(Object.keys(out.dayBlocks)).toEqual(['2027-11-08']);
    expect(out.dayBlocks['2027-11-08'][0]).toMatchObject({ label: 'LUNCH', start: '12:00' });
    expect(Object.keys(out.daySetups)).toEqual(['2027-11-08']);
  });
  it('keeps every session, placed or not', () => {
    expect(out.sessions).toHaveLength(3);
  });
  it('survives damaged data', () => {
    expect(cloneSchedule(null, CTX).sessions).toEqual([]);
  });
});

describe('keynote sessions', () => {
  const [out] = cloneKeynote(KEYNOTE, CTX);
  it('keep the structure: the title, room, speakers, narrative text and run of show', () => {
    expect(out).toMatchObject({ id: 'k1', title: 'Opening keynote', stageOrRoom: 'Main', startTime: '09:00', assignedSpeakerIds: ['stk_1'] });
    expect(out.stage1Narrative).toMatchObject({ themeStatement: 'Build', coreMessage: 'Together' });
    expect(out.segments[0]).toMatchObject({ topic: 'Intro', durationMinutes: 20, speakerIds: ['stk_1'] });
  });
  it('belong to the new event, with the date moved', () => {
    expect(out.eventId).toBe('new');
    expect(out.date).toBe('2027-11-09');
  });
  it('start again: back to the first stage, signed off by nobody, narrative to be confirmed', () => {
    expect(out.currentStage).toBe('develop_run_of_show');
    expect(out.signedOffBy).toBeUndefined();
    expect(out.signedOffAt).toBeUndefined();
    expect(out.stage1Narrative.confirmedNarrative).toBe(false);
  });
  it('have rehearsals moved with the dates and not yet done', () => {
    expect(out.rehearsals[0]).toMatchObject({ title: 'Dry run', targetDate: '2027-10-08', isCompleted: false });
  });
  it('do NOT copy links: the slide deck, a slide link on a segment, or the meeting link', () => {
    expect(out.slideDeckUrl).toBeUndefined();
    expect(out.segments[0].slideDeckLink).toBeUndefined();
    expect(out.weeklyMeeting.meetingUrl).toBeUndefined();
    expect(out.weeklyMeeting).toMatchObject({ enabled: true, dayOfWeek: 'Tuesday' });
  });
  it('survive damaged data', () => {
    expect(cloneKeynote(null, CTX)).toEqual([]);
    expect(cloneKeynote('x', CTX)).toEqual([]);
  });
});

describe('notes and links', () => {
  it('keeps the notes and leaves every link behind', () => {
    const out = cloneOther({ notes: [{ id: 'n1', title: 'Parking', body: 'Use level 2', createdAt: 'x', updatedAt: 'y' }], links: [{ id: 'l1', title: 'Floor plan', url: 'https://x.example.com', createdAt: 'x' }] });
    expect(out.notes).toHaveLength(1);
    expect(out.notes[0]).toMatchObject({ title: 'Parking', body: 'Use level 2' });
    expect(out.links).toEqual([]);
  });
  it('keeps each area\'s contact and leaves its links behind', () => {
    const out = cloneEssentials({ modules: { budget: { links: [{ id: 'a', label: 'Sheet', url: 'https://x.example.com' }], contact: person }, swag: { links: [] } } });
    expect(out.modules.budget).toEqual({ links: [], contact: person });
    expect(out.modules.swag.links).toEqual([]);
  });
});

describe('buildClonedModules', () => {
  it('builds each area that the old event had, and leaves out the ones it never used', () => {
    const out = buildClonedModules({ stakeholders: STAKEHOLDERS, tasks: TASKS, budget: undefined }, CTX);
    expect(Object.keys(out).sort()).toEqual(['stakeholders', 'tasks']);
  });
  it('copies which areas are required, and the keynote document text', () => {
    const out = buildClonedModules({ 'module-settings': { notRequired: ['sponsorship', 'nonsense'] }, 'keynote-document': { title: 'Run of show', headline: 'H' } }, CTX);
    expect(out['module-settings']).toEqual({ notRequired: ['sponsorship'] });
    expect(out['keynote-document']).toMatchObject({ title: 'Run of show', headline: 'H' });
  });
  it('never reads or writes the Resources area, which is only links to documents', () => {
    expect(CLONED_MODULE_IDS).not.toContain('resources');
    const out = buildClonedModules({ resources: { resources: [{ id: 'r', title: 'Plan', url: 'https://x.example.com' }] } }, CTX);
    expect(out).toEqual({});
  });
  it('does not change anything it was given', () => {
    const input = { stakeholders: STAKEHOLDERS, tasks: TASKS, budget: BUDGET, schedule: SCHEDULE, keynote: KEYNOTE };
    const before = JSON.stringify(input);
    buildClonedModules(input, CTX);
    expect(JSON.stringify(input)).toBe(before);
  });
  it('carries no link to a document anywhere in what it builds', () => {
    const all = JSON.stringify(buildClonedModules({ tasks: TASKS, budget: BUDGET, schedule: SCHEDULE, keynote: KEYNOTE, other: { notes: [], links: [{ id: 'l', title: 't', url: 'https://doc.example.com', createdAt: '' }] }, essentials: { modules: { budget: { links: [{ id: 'a', label: 'x', url: 'https://doc2.example.com' }] } } } }, CTX));
    expect(all).not.toMatch(/https?:\/\//);
  });
});

describe('validateChoice', () => {
  it('accepts a sensible choice, and describes it', () => {
    const v = validateChoice(SOURCE, CHOICE);
    expect(v.errors).toEqual([]);
    expect(v.plan.days).toBe(2);
    expect(v.plan.totalShifts).toBeGreaterThan(0);
  });
  it('needs a name, of a sensible length', () => {
    expect(validateChoice(SOURCE, { ...CHOICE, title: '   ' }).errors[0]).toMatch(/name/);
    expect(validateChoice(SOURCE, { ...CHOICE, title: 'x'.repeat(121) }).errors[0]).toMatch(/120/);
  });
  it('refuses dates that are not real, or an end before the start', () => {
    expect(validateChoice(SOURCE, { ...CHOICE, startDate: '' }).errors.length).toBeGreaterThan(0);
    expect(validateChoice(SOURCE, { ...CHOICE, endDate: '2027-11-01' }).errors.length).toBeGreaterThan(0);
    expect(validateChoice(SOURCE, { ...CHOICE, startDate: '2027-02-30' }).errors.length).toBeGreaterThan(0);
  });
});

describe('duplicateEvent', () => {
  const store: Record<string, unknown> = { stakeholders: STAKEHOLDERS, tasks: TASKS, budget: BUDGET, schedule: SCHEDULE, keynote: KEYNOTE, resources: { resources: [{ url: 'https://x.example.com' }] } };
  const base = () => ({
    readModule: vi.fn(async (_e: string, id: string) => store[id]),
    readRosterNames: vi.fn(async () => ['Ann', ' Bob ', 'Ann', '', 'Cy'] as string[] | null),
    createEvent: vi.fn((_payload: Parameters<CloneDeps['createEvent']>[0]) => ({ id: 'new', adminKey: 'adm_new', publicKey: 'pub_new' })),
    saveModule: vi.fn(async (_e: string, _m: string, _d: unknown) => 'synced'),
    now: () => new Date(NOW),
  });
  // Overrides replace the fakes; the type stays the fakes' own, so their calls can be inspected.
  const make = (over: Partial<CloneDeps> = {}) => ({ ...base(), ...over }) as ReturnType<typeof base>;

  it('creates the event from the old one\'s setup and the new name, dates and place', async () => {
    const deps = make();
    const r = await duplicateEvent(SOURCE, { ...CHOICE, location: 'Orlando' }, deps);
    expect(r.ok).toBe(true);
    expect(deps.createEvent).toHaveBeenCalledTimes(1);
    expect(deps.createEvent.mock.calls[0][0]).toMatchObject({
      title: 'Summit 2027', location: 'Orlando', startDate: '2027-11-08', endDate: '2027-11-09', description: 'Annual summit',
      timezone: 'America/Los_Angeles', dailyStartTime: '09:00', dailyEndTime: '17:00', slotDurationMinutes: 60, staffCapacityPerSlot: 2,
    });
  });

  it('only ever READS the old event and only ever WRITES the new one', async () => {
    const deps = make();
    await duplicateEvent(SOURCE, CHOICE, deps);
    expect(deps.readModule.mock.calls.every(([id]) => id === 'old')).toBe(true);
    expect(deps.saveModule.mock.calls.length).toBeGreaterThan(0);
    expect(deps.saveModule.mock.calls.every(([id]) => id === 'new')).toBe(true);
    expect(deps.saveModule.mock.calls.some(([id]) => id === 'old')).toBe(false);
  });

  it('never asks for the Resources area, so no document link can come across', async () => {
    const deps = make();
    await duplicateEvent(SOURCE, CHOICE, deps);
    expect(deps.readModule.mock.calls.map(([, m]) => m)).not.toContain('resources');
    expect(deps.saveModule.mock.calls.map(([, m]) => m)).not.toContain('resources');
  });

  it('moves the deadlines by the distance between the two start dates', async () => {
    const deps = make();
    await duplicateEvent(SOURCE, CHOICE, deps);
    const tasks = deps.saveModule.mock.calls.find(([, m]) => m === 'tasks')![2] as { tasks: { id: string; dueDate?: string }[] };
    expect(tasks.tasks.find((t) => t.id === 't1')!.dueDate).toBe('2027-09-13');
  });

  it('brings the staff names across, once each and trimmed, and nothing else about them', async () => {
    const deps = make();
    const r = await duplicateEvent(SOURCE, CHOICE, deps);
    expect(deps.createEvent.mock.calls[0][0].rosterNames).toEqual(['Ann', 'Bob', 'Cy']);
    expect(r.ok && r.rosterCopied).toBe(true);
  });

  it('leaves the staff out if asked, without even looking them up', async () => {
    const deps = make();
    const r = await duplicateEvent(SOURCE, { ...CHOICE, includeRoster: false }, deps);
    expect(deps.readRosterNames).not.toHaveBeenCalled();
    expect(deps.createEvent.mock.calls[0][0].rosterNames).toEqual([]);
    expect(r.ok && r.rosterCopied).toBe(false);
  });

  it('still creates the event if the staff names cannot be read, and says so', async () => {
    const deps = make({ readRosterNames: vi.fn(async () => null) });
    const r = await duplicateEvent(SOURCE, CHOICE, deps);
    expect(r.ok).toBe(true);
    expect(r.ok && r.rosterUnreadable).toBe(true);
    expect(r.ok && r.rosterCopied).toBe(false);
  });

  it('still creates the event if one area cannot be read, and copies the rest', async () => {
    const deps = make({ readModule: vi.fn(async (_e: string, id: string) => { if (id === 'budget') throw new Error('offline'); return store[id]; }) });
    const r = await duplicateEvent(SOURCE, CHOICE, deps);
    expect(r.ok && r.areasCopied).toContain('tasks');
    expect(r.ok && r.areasCopied).not.toContain('budget');
  });

  it('lists what could not be shared, so the person can be told', async () => {
    const deps = make({ saveModule: vi.fn(async (_e: string, id: string) => (id === 'budget' ? 'not_synced' : 'synced')) });
    const r = await duplicateEvent(SOURCE, CHOICE, deps);
    expect(r.ok && r.notShared).toEqual(['budget']);
  });

  it('makes nothing at all if the choice is not valid', async () => {
    const deps = make();
    const r = await duplicateEvent(SOURCE, { ...CHOICE, title: '' }, deps);
    expect(r).toEqual({ ok: false, error: 'Give the new event a name.' });
    expect(deps.createEvent).not.toHaveBeenCalled();
    expect(deps.saveModule).not.toHaveBeenCalled();
    expect(deps.readModule).not.toHaveBeenCalled();
  });

  it('reads everything before it creates anything, so a failure cannot leave half an event', async () => {
    const order: string[] = [];
    const deps = make({
      readModule: vi.fn(async (_e: string, id: string) => { order.push(`read ${id}`); return store[id]; }),
      createEvent: vi.fn(() => { order.push('create'); return { id: 'new', adminKey: 'a', publicKey: 'p' }; }),
    });
    await duplicateEvent(SOURCE, CHOICE, deps);
    expect(order.filter((x) => x.startsWith('read')).every((x) => order.indexOf(x) < order.indexOf('create'))).toBe(true);
  });
});

import type { EventConfig, KeynoteSession, KeyStakeholder, SlotDuration, WizardPayload } from '@/types';
import type { BudgetData } from '@/types/budget';
import type { ScheduleData, ScheduleSession, TimeBlock } from '@/types/schedule';
import type { Task } from '@/types/tasks';
import { normaliseBudget } from './budget';
import { normaliseEssentials } from './essentials';
import { normaliseKeynoteSessions } from './keynote';
import { normaliseModuleSettings } from './moduleSettings';
import { normaliseOther } from './other';
import { normaliseSchedule } from './schedule';
import { normaliseTasks } from './tasks';
import { MAX_ROSTER_NAMES, planEvent } from './eventPlan';

/**
 * A new event started from an old one. The old event is only ever read. What comes across, and what does not:
 *
 *  - Key stakeholders, notes, which areas are required, and the setup (hours, shift length, capacity,
 *    time zone, location) come across as they are.
 *  - Budget: the categories and forecasts come across. What was approved last time becomes this event's
 *    draft, to be confirmed. Committed and actual spend, invoices and PO numbers do not.
 *  - Tasks come back open, with their deadlines moved by the same distance as the event dates, so "six weeks
 *    before" stays six weeks before. They are marked indicative until someone confirms them.
 *  - Schedule: rooms and layouts come across, and so does the agenda, moved with the dates.
 *  - Keynote: the structure comes across, with progress, sign-off and completed rehearsals reset.
 *  - Never: links to documents (the Resources area, links in notes, slide decks, presentation links),
 *    staff bookings, formal approvals and sign-offs.
 */

/** The areas' data that is read from the old event. Resources is not on the list: it is links to documents. */
export const CLONED_MODULE_IDS = ['stakeholders', 'keynote', 'keynote-document', 'budget', 'schedule', 'tasks', 'other', 'essentials', 'module-settings'] as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

// ---- dates

const dayNumber = (iso: unknown): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof iso === 'string' ? iso : '');
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const back = new Date(t);
  const ok = back.getUTCFullYear() === Number(m[1]) && back.getUTCMonth() === Number(m[2]) - 1 && back.getUTCDate() === Number(m[3]);
  return ok ? Math.round(t / 86400000) : null;
};

/** Whole days from one date to another, or null if either is not a real date. */
export function daysBetween(fromIso: string, toIso: string): number | null {
  const a = dayNumber(fromIso);
  const b = dayNumber(toIso);
  return a === null || b === null ? null : b - a;
}

/** A date moved by a number of days, or null if it is not a real date. */
export function shiftIsoDate(iso: unknown, days: number): string | null {
  const n = dayNumber(iso);
  if (n === null) return null;
  const d = new Date((n + days) * 86400000);
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export interface CloneContext {
  newEventId: string;
  /** How far the dates move: new start minus old start, in days. */
  shiftDays: number;
  newStart: string;
  newEnd: string;
  /** ISO timestamp for everything created now. */
  now: string;
}

// ---- one area at a time (each takes what was stored, however damaged, and returns what the new event gets)

export function cloneStakeholders(raw: unknown, ctx: CloneContext): KeyStakeholder[] {
  const list = Array.isArray(raw) ? raw : [];
  return list.filter((s): s is KeyStakeholder => isObject(s) && typeof s.id === 'string').map((s) => ({ ...s, eventId: ctx.newEventId, createdAt: ctx.now }));
}

export function cloneTasks(raw: unknown, ctx: CloneContext): { tasks: Task[] } {
  const tasks = normaliseTasks(isObject(raw) ? raw : null).tasks.filter(isObject) as unknown as Task[];
  return {
    tasks: tasks.map((t) => {
      const { completedAt: _completedAt, ...rest } = t;
      const moved = t.dueDate ? shiftIsoDate(t.dueDate, ctx.shiftDays) : null;
      return { ...rest, status: 'open', createdAt: ctx.now, dueDate: moved ?? undefined, dateIndicative: moved ? true : undefined };
    }),
  };
}

export function cloneBudget(raw: unknown, ctx: CloneContext): BudgetData {
  const b = normaliseBudget(isObject(raw) ? (raw as Partial<BudgetData>) : null);
  // What was approved before is not approved now, but it is the natural place to start: it becomes the draft.
  const latest = [...b.approvals].sort((x, y) => x.version - y.version).pop();
  const draft = latest ? { total: latest.total, allocations: { ...latest.allocations } } : b.draft ? { total: b.draft.total, allocations: { ...b.draft.allocations } } : undefined;
  return {
    currency: b.currency,
    categories: b.categories.map((c) => ({ ...c })),
    approvals: [],
    ...(draft ? { draft } : {}),
    lines: b.lines.map((l) => ({
      ...l,
      committed: undefined,
      actual: undefined,
      closed: false,
      invoiceDate: undefined,
      dueDate: undefined,
      poNumber: undefined,
      createdAt: ctx.now,
    })),
  };
}

export function cloneSchedule(raw: unknown, ctx: CloneContext): ScheduleData {
  const s = normaliseSchedule(isObject(raw) ? (raw as Partial<ScheduleData>) : null);
  const inNewEvent = (d: string | null): d is string => !!d && d >= ctx.newStart && d <= ctx.newEnd;

  const sessions = s.sessions.map(({ presentationUrl: _link, ...session }): ScheduleSession => {
    const moved = session.date ? shiftIsoDate(session.date, ctx.shiftDays) : null;
    if (inNewEvent(moved)) return { ...session, date: moved };
    // It would land outside the new event's days, so it goes back to waiting to be placed.
    const { date: _d, startTime: _t, spaceId: _s, ...waiting } = session;
    return waiting;
  });

  const byMovedDate = <T,>(source: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [date, value] of Object.entries(source)) {
      const moved = shiftIsoDate(date, ctx.shiftDays);
      if (inNewEvent(moved)) out[moved] = value;
    }
    return out;
  };

  return {
    ...s,
    sessions,
    dayBlocks: byMovedDate<TimeBlock[]>(s.dayBlocks),
    daySetups: byMovedDate<Record<string, string>>(s.daySetups),
  };
}

export function cloneKeynote(raw: unknown, ctx: CloneContext): KeynoteSession[] {
  const move = (d: string) => shiftIsoDate(d, ctx.shiftDays) ?? d;
  return normaliseKeynoteSessions(raw).map((s) => ({
    ...s,
    eventId: ctx.newEventId,
    currentStage: 'develop_run_of_show',
    signedOffBy: undefined,
    signedOffAt: undefined,
    slideDeckUrl: undefined,
    date: s.date ? move(s.date) : s.date,
    stage1Narrative: { ...s.stage1Narrative, confirmedNarrative: false },
    weeklyMeeting: { ...s.weeklyMeeting, meetingUrl: undefined },
    rehearsals: s.rehearsals.map((r) => ({ ...r, targetDate: r.targetDate ? move(r.targetDate) : r.targetDate, isCompleted: false })),
    segments: s.segments.map((seg) => ({ ...seg, slideDeckLink: undefined })),
    createdAt: ctx.now,
    updatedAt: ctx.now,
  }));
}

export function cloneOther(raw: unknown) {
  const o = normaliseOther(isObject(raw) ? raw : null);
  return { notes: o.notes.map((n) => ({ ...n })), links: [] };
}

export function cloneEssentials(raw: unknown) {
  const e = normaliseEssentials(isObject(raw) ? raw : null);
  return { modules: Object.fromEntries(Object.entries(e.modules).map(([id, m]) => [id, { ...m, links: [] }])) };
}

/** Everything the new event gets, by area. An area the old event never used is left out. */
export function buildClonedModules(source: Record<string, unknown>, ctx: CloneContext): Record<string, unknown> {
  const has = (id: string) => source[id] !== undefined && source[id] !== null;
  const out: Record<string, unknown> = {};
  if (has('stakeholders')) out.stakeholders = cloneStakeholders(source.stakeholders, ctx);
  if (has('tasks')) out.tasks = cloneTasks(source.tasks, ctx);
  if (has('budget')) out.budget = cloneBudget(source.budget, ctx);
  if (has('schedule')) out.schedule = cloneSchedule(source.schedule, ctx);
  if (has('keynote')) out.keynote = cloneKeynote(source.keynote, ctx);
  if (has('keynote-document') && isObject(source['keynote-document'])) out['keynote-document'] = { ...source['keynote-document'] };
  if (has('other')) out.other = cloneOther(source.other);
  if (has('essentials')) out.essentials = cloneEssentials(source.essentials);
  if (has('module-settings')) out['module-settings'] = normaliseModuleSettings(source['module-settings']);
  return out;
}

// ---- starting the new event

export interface DuplicateChoice {
  title: string;
  startDate: string;
  endDate: string;
  location: string;
  /** Bring the staff names across. Their shifts and contact details never come. */
  includeRoster: boolean;
}

/** Dates a year on, on the same weekday, for an annual event: the usual case, and easy to change. */
export function suggestedDates(source: Pick<EventConfig, 'startDate' | 'endDate'>): { startDate: string; endDate: string } {
  return { startDate: shiftIsoDate(source.startDate, 364) ?? '', endDate: shiftIsoDate(source.endDate, 364) ?? '' };
}

export function validateChoice(source: EventConfig, choice: DuplicateChoice, rosterCount = 0) {
  const errors: string[] = [];
  if (!choice.title.trim()) errors.push('Give the new event a name.');
  if (choice.title.trim().length > 120) errors.push('Keep the name to 120 characters or fewer.');
  const plan = planEvent({
    startDate: choice.startDate,
    endDate: choice.endDate,
    dailyStartTime: source.dailyStartTime,
    dailyEndTime: source.dailyEndTime,
    slotDurationMinutes: source.slotDurationMinutes,
    staffCapacityPerSlot: source.staffCapacityPerSlot,
    rosterCount,
  });
  return { errors: [...errors, ...plan.errors], warnings: plan.warnings, plan };
}

export interface CloneDeps {
  /** The freshest copy of an area's data, read only. undefined if there is none. */
  readModule: (eventId: string, moduleId: string) => Promise<unknown>;
  /** The staff names, or null if they could not be read. */
  readRosterNames: (source: EventConfig) => Promise<string[] | null>;
  createEvent: (payload: WizardPayload) => { id: string; adminKey: string; publicKey: string };
  saveModule: (eventId: string, moduleId: string, data: unknown) => Promise<'synced' | 'local_only' | 'not_synced' | string>;
  now: () => Date;
}

export type DuplicateResult =
  | { ok: true; eventId: string; adminKey: string; publicKey: string; rosterCopied: boolean; rosterUnreadable: boolean; areasCopied: string[]; notShared: string[] }
  | { ok: false; error: string };

/** Creates the new event from the old one. Nothing is ever written to the old event. */
export async function duplicateEvent(source: EventConfig, choice: DuplicateChoice, deps: CloneDeps): Promise<DuplicateResult> {
  const verdict = validateChoice(source, choice);
  if (verdict.errors.length > 0) return { ok: false, error: verdict.errors[0] };

  let rosterNames: string[] = [];
  let rosterUnreadable = false;
  if (choice.includeRoster) {
    const names = await deps.readRosterNames(source);
    if (names === null) rosterUnreadable = true;
    else rosterNames = [...new Set(names.map((n) => n.trim()).filter(Boolean))].slice(0, MAX_ROSTER_NAMES);
  }

  // Read everything before creating anything, so a failure here leaves nothing half made.
  const read: Record<string, unknown> = {};
  for (const id of CLONED_MODULE_IDS) {
    try {
      read[id] = await deps.readModule(source.id, id);
    } catch {
      read[id] = undefined;
    }
  }

  const created = deps.createEvent({
    title: choice.title.trim(),
    description: source.description,
    location: choice.location.trim(),
    timezone: source.timezone,
    startDate: choice.startDate,
    endDate: choice.endDate,
    dailyStartTime: source.dailyStartTime,
    dailyEndTime: source.dailyEndTime,
    slotDurationMinutes: source.slotDurationMinutes as SlotDuration,
    staffCapacityPerSlot: source.staffCapacityPerSlot,
    rosterNames,
  });

  const shiftDays = daysBetween(source.startDate, choice.startDate) ?? 0;
  const cloned = buildClonedModules(read, { newEventId: created.id, shiftDays, newStart: choice.startDate, newEnd: choice.endDate, now: deps.now().toISOString() });

  const notShared: string[] = [];
  for (const [id, data] of Object.entries(cloned)) {
    const status = await deps.saveModule(created.id, id, data);
    if (status === 'not_synced') notShared.push(id);
  }
  return { ok: true, eventId: created.id, adminKey: created.adminKey, publicKey: created.publicKey, rosterCopied: choice.includeRoster && !rosterUnreadable, rosterUnreadable, areasCopied: Object.keys(cloned), notShared };
}

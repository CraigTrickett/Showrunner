import React, { useId, useMemo, useState } from 'react';
import { Copy, Loader2, X } from 'lucide-react';
import type { EventConfig } from '@/types';
import { duplicateEvent, suggestedDates, validateChoice } from '@/lib/cloneEvent';
import type { CloneDeps, DuplicateChoice, DuplicateResult } from '@/lib/cloneEvent';
import { defaultCloneDeps } from '@/lib/cloneEventSources';
import { useModalA11y } from '@/lib/hooks';
import { formFieldClass } from '@/components/common/StakeholderSelect';

interface DuplicateEventDialogProps {
  source: EventConfig;
  onClose: () => void;
  onCreated: (result: Extract<DuplicateResult, { ok: true }>) => void;
  /** Where the data comes from and goes to. Only a test replaces this. */
  deps?: CloneDeps;
}

const COMES_ACROSS = [
  'The setup: hours, shift length, staff per shift and time zone',
  'Key stakeholders and notes',
  'Which areas are required',
  'Budget categories and forecasts. What was approved last time becomes a draft to confirm.',
  'Tasks. Deadlines move with the event dates and are marked Indicative until confirmed.',
  'Schedule rooms, layouts and agenda, moved with the dates',
  'Keynote sessions, with progress and sign-off reset',
];
const LEFT_BEHIND = ['Links to documents: the Resources area, links in notes, slide decks', 'Committed and actual spend, invoices and PO numbers', 'Booked shifts and formal approvals'];

/** Starts a new event from an existing one. The existing one is only read, never changed. */
export const DuplicateEventDialog: React.FC<DuplicateEventDialogProps> = ({ source, onClose, onCreated, deps = defaultCloneDeps }) => {
  const uid = useId();
  const [choice, setChoice] = useState<DuplicateChoice>(() => ({ title: `Copy of ${source.title}`, ...suggestedDates(source), location: source.location || '', includeRoster: true }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const modalRef = useModalA11y(true, () => {
    if (!busy) onClose();
  });
  const set = <K extends keyof DuplicateChoice>(key: K, value: DuplicateChoice[K]) => setChoice((c) => ({ ...c, [key]: value }));

  const verdict = useMemo(() => validateChoice(source, choice), [source, choice]);
  const blocked = verdict.errors.length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || blocked) return;
    setBusy(true);
    setError('');
    const result = await duplicateEvent(source, choice, deps);
    setBusy(false);
    if (result.ok === false) {
      setError(result.error);
      return;
    }
    onCreated(result);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14284b]/45 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#d8dce0] bg-white shadow-modus-3 focus:outline-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-[#d8dce0] bg-[#f8f9fa] p-4 sm:p-5">
          <div>
            <h2 id={`${uid}-title`} className="flex items-center gap-2 text-base font-bold text-[#252a2e]">
              <Copy className="h-4 w-4 text-[#0063a3]" aria-hidden="true" />
              New event from &ldquo;{source.title}&rdquo;
            </h2>
            <p className="mt-1 text-xs text-[#46535e]">It starts with the same setup and information. The original is not changed.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="focus-ring cursor-pointer rounded p-1 text-[#46535e] hover:text-[#252a2e] disabled:opacity-50">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-name`} className="mb-1 block text-xs font-semibold text-[#252a2e]">
                  Event name
                </label>
                <input id={`${uid}-name`} autoFocus value={choice.title} onFocus={(e) => e.currentTarget.select()} onChange={(e) => set('title', e.target.value)} className={formFieldClass} />
              </div>
              <div>
                <label htmlFor={`${uid}-start`} className="mb-1 block text-xs font-semibold text-[#252a2e]">
                  Starts
                </label>
                <input id={`${uid}-start`} type="date" value={choice.startDate} onChange={(e) => set('startDate', e.target.value)} className={formFieldClass} />
              </div>
              <div>
                <label htmlFor={`${uid}-end`} className="mb-1 block text-xs font-semibold text-[#252a2e]">
                  Ends
                </label>
                <input id={`${uid}-end`} type="date" min={choice.startDate || undefined} value={choice.endDate} onChange={(e) => set('endDate', e.target.value)} className={formFieldClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`${uid}-loc`} className="mb-1 block text-xs font-semibold text-[#252a2e]">
                  Location
                </label>
                <input id={`${uid}-loc`} value={choice.location} onChange={(e) => set('location', e.target.value)} className={formFieldClass} />
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2 text-xs text-[#252a2e]">
              <input type="checkbox" checked={choice.includeRoster} onChange={(e) => set('includeRoster', e.target.checked)} className="mt-0.5 h-4 w-4 cursor-pointer accent-[#0063a3]" />
              <span>
                <span className="font-semibold">Bring the staff names across.</span> Their shifts and contact details are not copied.
              </span>
            </label>

            <div role="status" className="min-h-4 text-xs">
              {blocked ? (
                <p className="font-semibold text-[#9e1b16]">{verdict.errors[0]}</p>
              ) : (
                <p className="text-[#46535e]">
                  {verdict.plan.days} {verdict.plan.days === 1 ? 'day' : 'days'}, {verdict.plan.totalShifts} shifts.
                  {verdict.warnings[0] ? ` ${verdict.warnings[0]}` : ''}
                </p>
              )}
            </div>

            <div className="grid gap-4 rounded border border-[#d8dce0] bg-[#f8f9fa] p-3 text-xs sm:grid-cols-2">
              <section aria-labelledby={`${uid}-in`}>
                <h3 id={`${uid}-in`} className="mb-1.5 font-bold text-[#252a2e]">
                  Comes across
                </h3>
                <ul className="list-disc space-y-1 pl-4 text-[#33424f]">
                  {COMES_ACROSS.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </section>
              <section aria-labelledby={`${uid}-out`}>
                <h3 id={`${uid}-out`} className="mb-1.5 font-bold text-[#252a2e]">
                  Left behind
                </h3>
                <ul className="list-disc space-y-1 pl-4 text-[#33424f]">
                  {LEFT_BEHIND.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </section>
            </div>

            {error && (
              <p role="alert" className="text-xs font-semibold text-[#9e1b16]">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#d8dce0] bg-[#f8f9fa] px-4 py-3 sm:px-5">
            <button type="button" onClick={onClose} disabled={busy} className="focus-ring cursor-pointer rounded border border-[#d8dce0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#252a2e] hover:border-[#0063a3] disabled:opacity-50">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || blocked}
              aria-disabled={busy || blocked}
              className="focus-ring flex cursor-pointer items-center gap-1.5 rounded bg-[#0063a3] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#005084] disabled:cursor-default disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Create event
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Lock, LockOpen, ReceiptText, Trash2 } from 'lucide-react';
import type { KeyStakeholder } from '@/types';
import type { BudgetData, CostLine } from '@/types/budget';
import { canClose, currentFigure, currentFigureKind, formatMoney, parseMoney, categoryRollups } from '@/lib/budget';
import type { StakeholderRef } from '@/types/stakeholderRef';
import { InlineMoney, InlineText, inlineFieldClass } from '@/components/common/InlineField';
import { StakeholderSelect, formFieldClass } from '@/components/common/StakeholderSelect';
import { toast } from '@/components/common/Toast';
import { ListBody, rowClass } from '@/components/layout/SplitPane';
import { CATEGORY_STYLE } from './levelStyle';

const KIND_LABEL = { forecast: 'forecast', committed: 'committed', actual: 'actual' } as const;

/** Add, edit, close, remove and undo for the cost lines. The page owns this so the list and the detail share it. */
export function useCostLines(data: BudgetData, onCommit: (next: BudgetData) => void) {
  const [removed, setRemoved] = useState<{ line: CostLine; index: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const dataRef = useRef(data);
  dataRef.current = data;

  const update = (id: string, patch: Partial<CostLine>) =>
    onCommit({ ...dataRef.current, lines: dataRef.current.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });

  const toggleClosed = (line: CostLine) => {
    if (!line.closed && !canClose(line)) {
      toast.error('Add the actual cost before marking this line final.', 'Cannot close yet');
      return;
    }
    update(line.id, { closed: !line.closed });
    setAnnouncement(`${line.description} marked ${line.closed ? 'open' : 'final'}.`);
  };

  const remove = (id: string) => {
    const lines = dataRef.current.lines;
    const index = lines.findIndex((l) => l.id === id);
    if (index < 0) return;
    setRemoved({ line: lines[index], index });
    onCommit({ ...dataRef.current, lines: lines.filter((l) => l.id !== id) });
    setAnnouncement(`Removed ${lines[index].description}. Undo is available.`);
  };

  const add = (line: CostLine) => {
    onCommit({ ...dataRef.current, lines: [...dataRef.current.lines, line] });
    setAnnouncement(`Added ${line.description}.`);
  };

  const undo = (): string | null => {
    if (!removed) return null;
    const lines = [...dataRef.current.lines];
    lines.splice(Math.min(removed.index, lines.length), 0, removed.line);
    onCommit({ ...dataRef.current, lines });
    setAnnouncement(`Restored ${removed.line.description}.`);
    const id = removed.line.id;
    setRemoved(null);
    return id;
  };

  useEffect(() => {
    if (!removed) return;
    const t = window.setTimeout(() => setRemoved(null), 8000);
    return () => window.clearTimeout(t);
  }, [removed]);

  return { update, toggleClosed, remove, add, undo, removed, announcement };
}

export type CostLineActions = ReturnType<typeof useCostLines>;

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

export const CostLinesList: React.FC<{
  data: BudgetData;
  selectedId: string | null;
  onSelect: (id: string) => void;
  actions: CostLineActions;
  onUndo: () => void;
}> = ({ data, selectedId, onSelect, actions, onUndo }) => {
  const money = (n: number) => formatMoney(n, data.currency);
  const rollups = useMemo(() => new Map(categoryRollups(data).map((r) => [r.category.id, r])), [data]);

  // Lines whose category was somehow lost still show, under a catch-all group.
  const knownIds = new Set(data.categories.map((c) => c.id));
  const orphaned = data.lines.filter((l) => !knownIds.has(l.categoryId));
  const groups = [
    ...data.categories.map((c) => ({ id: c.id, name: c.name, lines: data.lines.filter((l) => l.categoryId === c.id) })),
    ...(orphaned.length ? [{ id: '__none', name: 'Uncategorised', lines: orphaned }] : []),
  ].filter((g) => g.lines.length > 0);
  const { removed } = actions;

  return (
    <>
      <ListBody>
        {data.lines.length === 0 ? (
          <div className="mx-1 mt-1 flex flex-col items-center gap-2 rounded-xl border border-dashed border-[#c5ccd3] px-4 py-10 text-center">
            <ReceiptText className="h-5 w-5 text-[#5b6770]" aria-hidden="true" />
            <p className="text-xs font-semibold text-[#252a2e]">No cost lines yet</p>
            <p className="text-[11px] text-[#46535e]">Forecast first, then committed once ordered, then actual once invoiced.</p>
          </div>
        ) : (
          groups.map((group) => {
            const r = rollups.get(group.id);
            const style = r ? CATEGORY_STYLE[r.level] : null;
            const forecast = r?.forecast ?? group.lines.reduce((s, l) => s + currentFigure(l), 0);
            return (
              <div key={group.id} role="group" aria-label={group.name} className="pb-1">
                <div className="flex items-baseline justify-between gap-2 px-2.5 pb-1 pt-3">
                  <span className="min-w-0 truncate text-[11px] font-bold uppercase tracking-wider text-[#46535e]">{group.name}</span>
                  <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#46535e]">
                    {style?.label && r && r.level !== 'ok' && (
                      <span className="rounded-md border px-1 font-sans font-semibold" style={{ color: style.text, background: style.bg, borderColor: style.border }}>
                        {style.label}
                      </span>
                    )}
                    <span>
                      {money(forecast)}
                      {r && r.approved > 0 && <> / {money(r.approved)}</>}
                    </span>
                  </span>
                </div>
                {group.lines.map((line) => {
                  const selected = line.id === selectedId;
                  const kind = currentFigureKind(line);
                  const sub = selected ? 'text-white/85' : 'text-[#46535e]';
                  return (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => onSelect(line.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={rowClass(selected)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{line.description}</span>
                        <span className={`block truncate text-[11px] ${sub}`}>{line.vendor || 'No vendor'}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-mono font-semibold tabular-nums">{money(currentFigure(line))}</span>
                        <span className={`block text-[11px] ${sub}`}>{line.closed ? 'final' : KIND_LABEL[kind]}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </ListBody>

      {removed && (
        <div
          role="status"
          className="mx-2 mb-2 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-[#e1e5ea] bg-white px-3 py-2 text-xs text-[#252a2e] animate-[rise-in_220ms_cubic-bezier(0.16,1,0.3,1)] motion-reduce:animate-none"
        >
          <span className="min-w-0 truncate">
            Removed <span className="font-semibold">&ldquo;{removed.line.description}&rdquo;</span>
          </span>
          <button
            type="button"
            onClick={onUndo}
            className="focus-ring shrink-0 cursor-pointer rounded-lg px-2 py-0.5 font-semibold text-[#0063a3] hover:bg-[#e5f2f8]"
          >
            Undo
          </button>
        </div>
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {actions.announcement}
      </div>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Detail                                                              */
/* ------------------------------------------------------------------ */

export const CostLineDetail: React.FC<{
  line: CostLine;
  data: BudgetData;
  stakeholders: KeyStakeholder[];
  actions: CostLineActions;
  onRemove: (id: string) => void;
}> = ({ line, data, stakeholders, actions, onRemove }) => {
  const { update: onUpdate, toggleClosed: onToggleClosed } = actions;
  const money = (n: number) => formatMoney(n, data.currency);
  const kind = currentFigureKind(line);
  const locked = line.closed;
  const category = data.categories.find((c) => c.id === line.categoryId)?.name ?? 'Uncategorised';

  return (
    <section aria-labelledby="cost-line-heading" className="space-y-4 rounded-xl border border-[#e1e5ea] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="cost-line-heading" className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#46535e]">
            <ReceiptText className="h-4 w-4 text-[#0063a3]" aria-hidden="true" />
            Cost line
            <span className="font-medium normal-case tracking-normal">&middot; {category}</span>
          </h2>
          <div className="mt-1 text-base">
            <InlineText
              value={line.description}
              label={`Description for ${line.description}`}
              required
              requiredMessage="A cost line needs a description."
              semibold
              onCommit={(next) => onUpdate(line.id, { description: next })}
            />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="text-right">
            <div className="font-mono text-sm font-bold tabular-nums text-[#252a2e]">{money(currentFigure(line))}</div>
            <div className="text-[11px] text-[#46535e]">{locked ? 'final' : KIND_LABEL[kind]}</div>
          </div>
          <button
            type="button"
            onClick={() => onToggleClosed(line)}
            aria-pressed={locked}
            aria-label={locked ? `Reopen ${line.description}` : `Mark ${line.description} final`}
            title={locked ? 'Final. Reopen to edit' : 'Mark final'}
            className={`focus-ring cursor-pointer rounded-lg p-1.5 transition-colors ${
              locked ? 'bg-[#e6f5ec] text-[#005a28]' : 'text-[#46535e] hover:bg-[#e5f2f8] hover:text-[#0063a3]'
            }`}
          >
            {locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => onRemove(line.id)}
            aria-label={`Remove ${line.description}`}
            title="Remove cost line"
            className="focus-ring cursor-pointer rounded-lg p-1.5 text-[#da3832] hover:bg-[#fdecec]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <DetailField label="Forecast">
          <InlineMoney
            value={line.forecast}
            label={`Forecast for ${line.description}`}
            disabled={locked}
            onCommit={(n) => n !== undefined && onUpdate(line.id, { forecast: n })}
          />
        </DetailField>
        <DetailField label="Committed">
          <InlineMoney
            value={line.committed}
            optional
            label={`Committed amount for ${line.description}`}
            placeholder={'\u2013'}
            disabled={locked}
            onCommit={(n) => onUpdate(line.id, { committed: n })}
          />
        </DetailField>
        <DetailField label="Actual">
          <InlineMoney
            value={line.actual}
            optional
            label={`Actual cost for ${line.description}`}
            placeholder={'\u2013'}
            disabled={locked}
            onCommit={(n) => onUpdate(line.id, { actual: n })}
          />
        </DetailField>
      </div>

      <div className="grid grid-cols-1 gap-3 border-t border-[#e1e5ea] pt-4 sm:grid-cols-2">
        <DetailField label="Vendor">
          <InlineText
            value={line.vendor ?? ''}
            label={`Vendor for ${line.description}`}
            placeholder="Add vendor"
            className="border-[#d8dce0] bg-white"
            onCommit={(next) => onUpdate(line.id, { vendor: next || undefined })}
          />
        </DetailField>
        <DetailField label="Owner">
          <StakeholderSelect
            variant="inline"
            label={`Owner of ${line.description}`}
            emptyLabel="No owner"
            value={line.owner}
            stakeholders={stakeholders}
            onChange={(ref) => onUpdate(line.id, { owner: ref ?? undefined })}
          />
        </DetailField>
        <DetailField label="PO number">
          <InlineText value={line.poNumber ?? ''} label={`PO number for ${line.description}`} placeholder="Add PO" onCommit={(n) => onUpdate(line.id, { poNumber: n || undefined })} className="border-[#d8dce0] bg-white" />
        </DetailField>
        <DetailField label="Invoice date">
          <input type="date" aria-label={`Invoice date for ${line.description}`} value={line.invoiceDate ?? ''} onChange={(e) => onUpdate(line.id, { invoiceDate: e.target.value || undefined })} className={`${inlineFieldClass} border-[#d8dce0] bg-white`} />
        </DetailField>
        <DetailField label="Payment due">
          <input type="date" aria-label={`Payment due date for ${line.description}`} value={line.dueDate ?? ''} onChange={(e) => onUpdate(line.id, { dueDate: e.target.value || undefined })} className={`${inlineFieldClass} border-[#d8dce0] bg-white`} />
        </DetailField>
        <div className="sm:col-span-2">
          <DetailField label="Notes">
            <InlineText value={line.notes ?? ''} label={`Notes for ${line.description}`} placeholder="Add notes" onCommit={(n) => onUpdate(line.id, { notes: n || undefined })} className="border-[#d8dce0] bg-white" />
          </DetailField>
        </div>
      </div>
    </section>
  );
};

const DetailField: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0">
    <div className="mb-1 text-[11px] font-semibold text-[#46535e]">{label}</div>
    {children}
  </div>
);

/* ------------------------------------------------------------------ */
/* Add form                                                            */
/* ------------------------------------------------------------------ */

export const AddLineForm: React.FC<{
  data: BudgetData;
  stakeholders: KeyStakeholder[];
  onAdd: (line: CostLine) => void;
  onCancel: () => void;
}> = ({ data, stakeholders, onAdd, onCancel }) => {
  const uid = useId();
  const [categoryId, setCategoryId] = useState(data.categories[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [vendor, setVendor] = useState('');
  const [owner, setOwner] = useState<StakeholderRef | null>(null);
  const [forecast, setForecast] = useState('');
  const descRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    descRef.current?.focus();
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseMoney(forecast);
    if (!description.trim()) {
      toast.error('Describe the cost.', 'Missing field');
      descRef.current?.focus();
      return;
    }
    if (amount === null) {
      toast.error('Enter a forecast amount such as 1,250.50.', 'Missing field');
      return;
    }
    if (!categoryId) {
      toast.error('Choose a category.', 'Missing field');
      return;
    }
    onAdd({
      id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      categoryId,
      description: description.trim(),
      vendor: vendor.trim() || undefined,
      owner: owner ?? undefined,
      forecast: amount,
      closed: false,
      createdAt: new Date().toISOString(),
    });
  };

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
      aria-label="Add cost line"
      className="space-y-3 rounded-xl border border-[#b9dcf0] bg-[#f8f9fa] p-4 animate-[rise-in_220ms_cubic-bezier(0.16,1,0.3,1)] motion-reduce:animate-none"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-cat`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Category *</label>
          <select id={`${uid}-cat`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={formFieldClass}>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${uid}-desc`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Description *</label>
          <input id={`${uid}-desc`} ref={descRef} type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Booth carpet and furniture rental" className={formFieldClass} />
        </div>
        <div>
          <label htmlFor={`${uid}-vendor`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Vendor</label>
          <input id={`${uid}-vendor`} type="text" value={vendor} onChange={(e) => setVendor(e.target.value)} className={formFieldClass} />
        </div>
        <div>
          <label htmlFor={`${uid}-forecast`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Forecast *</label>
          <input id={`${uid}-forecast`} type="text" inputMode="decimal" value={forecast} onChange={(e) => setForecast(e.target.value)} placeholder="0" className={`${formFieldClass} text-right font-mono tabular-nums`} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={`${uid}-owner`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Owner</label>
          <StakeholderSelect id={`${uid}-owner`} label="Owner" value={owner} stakeholders={stakeholders} onChange={setOwner} emptyLabel="No owner" />
        </div>
        <div className="flex items-end justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onCancel} className="focus-ring cursor-pointer rounded-lg border border-[#d8dce0] bg-white px-3 py-1.5 text-xs text-[#46535e] hover:border-[#0063a3]">
            Cancel
          </button>
          <button type="submit" className="focus-ring cursor-pointer rounded-lg bg-[#0063a3] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#005084]">
            Add cost line
          </button>
        </div>
      </div>
    </form>
  );
};

import React, { useId } from 'react';
import { REQUIRABLE_MODULES } from '@/lib/moduleSettings';
import type { useModuleSettings } from '@/lib/moduleSettings';
import { SaveStatus } from '@/components/common/SaveStatus';

interface ModulesForEventPanelProps {
  settings: ReturnType<typeof useModuleSettings>;
  open: boolean;
  onToggle: () => void;
  className?: string;
}

/** Choose which areas this event needs. Unticking one marks it not required: its data stays available. */
export const ModulesForEventPanel: React.FC<ModulesForEventPanelProps> = ({ settings, open, onToggle, className = '' }) => {
  const uid = useId();
  const { notRequired, setModuleRequired, saveState } = settings;
  return (
    <section aria-label="Modules for this event" className={`rounded-xl border border-[#d8dce0] bg-white shadow-xs ${className}`}>
      <h2 className="m-0">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${uid}-body`}
          className="focus-ring flex w-full cursor-pointer items-center gap-2 rounded-xl px-5 py-4 text-left text-sm font-bold text-[#14284b]"
        >
          <span aria-hidden="true" className="text-[11px]">
            {open ? '\u25BC' : '\u25B6'}
          </span>
          Modules for this event
        </button>
      </h2>
      {open && (
        <div id={`${uid}-body`} className="space-y-3 px-5 pb-5">
          <p className="text-xs text-[#1f2f3d]">Uncheck a module to mark it not required. Its data stays available.</p>
          <fieldset className="m-0 border-0 p-0">
            <legend className="sr-only">Modules required for this event</legend>
            <ul className="grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {REQUIRABLE_MODULES.map((m) => {
                const off = notRequired.has(m.id);
                return (
                  <li key={m.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-[#f1f3f6] px-3.5 py-3 text-sm text-[#252a2e] hover:bg-[#e8ecf1]">
                      <input type="checkbox" checked={!off} onChange={(e) => setModuleRequired(m.id, e.target.checked)} className="h-4 w-4 shrink-0 cursor-pointer accent-[#0063a3]" />
                      <span className="min-w-0 flex-1">{m.title}</span>
                      {off && <span className="shrink-0 text-xs font-bold text-[#9e1b16]">Not required</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
          <SaveStatus state={saveState} />
        </div>
      )}
    </section>
  );
};

import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { useModalA11y } from '@/lib/hooks';

interface ModuleDisabledDialogProps {
  /** The module that was picked, or null when the dialog is closed. */
  moduleTitle: string | null;
  onCancel: () => void;
  onEditModules: () => void;
}

/**
 * Shown when someone picks a module in the navigation that this event has marked not required.
 * Cancel closes it; Edit Event Modules goes to the Overview's "Modules for this event" section.
 * Drawn on the page itself, not inside the navigation panel, whose frosted glass would trap it.
 */
export const ModuleDisabledDialog: React.FC<ModuleDisabledDialogProps> = ({ moduleTitle, onCancel, onEditModules }) => {
  const open = moduleTitle !== null;
  const ref = useModalA11y(open, onCancel);
  const uid = useId();
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14284b]/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        aria-describedby={`${uid}-body`}
        tabIndex={-1}
        className="w-full max-w-sm rounded-2xl border border-white/70 bg-white p-5 shadow-[0_20px_60px_rgba(20,40,75,0.35)] focus:outline-hidden"
      >
        <h2 id={`${uid}-title`} className="text-base font-bold text-[#252a2e]">
          {moduleTitle} is turned off
        </h2>
        <p id={`${uid}-body`} className="mt-2 text-sm text-[#46535e]">
          This module is currently disabled for this event. Its data is kept, and you can turn it back on in the event's modules.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="focus-ring cursor-pointer rounded-lg border border-[#d8dce0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#252a2e] hover:border-[#0063a3] hover:text-[#0063a3]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onEditModules}
            className="focus-ring cursor-pointer rounded-lg bg-[#0063a3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005084]"
          >
            Edit Event Modules
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

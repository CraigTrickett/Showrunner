import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, X } from 'lucide-react';
import type { EventConfig } from '@/types';
import type { BudgetData } from '@/types/budget';
import { usePageFocus } from '@/lib/hooks';
import { getStakeholders } from '@/lib/stakeholders';
import { createEmptyBudget, normaliseBudget } from '@/lib/budget';
import { loadModule, pullModule, saveModule } from '@/lib/moduleStore';
import type { SyncStatus } from '@/lib/moduleStore';
import { BudgetSummary } from './BudgetSummary';
import { ApprovalPanel } from './ApprovalPanel';
import { CostLinesPanel } from './CostLinesPanel';

export const BUDGET_MODULE_ID = 'budget';

interface BudgetPageProps {
  event: EventConfig;
  onBack: () => void;
  onManageStakeholders?: () => void;
}

type SaveState = SyncStatus | 'saving' | 'checking';

const SYNC_TEXT: Record<SaveState, { text: string; tone: string }> = {
  checking: { text: '', tone: '#5b6770' },
  saving: { text: 'Saving\u2026', tone: '#5b6770' },
  synced: { text: 'Saved and shared', tone: '#005a28' },
  local_only: { text: 'Saved on this device. Shared storage is not set up.', tone: '#46535e' },
  not_synced: { text: 'Saved on this device only. Sign in as admin to share it.', tone: '#6e4600' },
};

export const BudgetPage: React.FC<BudgetPageProps> = ({ event, onBack, onManageStakeholders }) => {
  const modalRef = usePageFocus();
  const stakeholders = useMemo(() => getStakeholders(event.id), [event.id]);
  const [data, setData] = useState<BudgetData>(() =>
    normaliseBudget(loadModule<BudgetData>(event.id, BUDGET_MODULE_ID, createEmptyBudget).data)
  );
  const [saveState, setSaveState] = useState<SaveState>('checking');
  const saveSeq = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Bring in a newer shared copy if one exists, then show how this one stands.
  useEffect(() => {
    let cancelled = false;
    pullModule<BudgetData>(event.id, BUDGET_MODULE_ID).then((result) => {
      if (cancelled) return;
      if (result.kind === 'updated') setData(normaliseBudget(result.envelope.data));
      setSaveState(result.status);
    });
    return () => {
      cancelled = true;
    };
  }, [event.id]);

  const commit = useCallback(
    (next: BudgetData) => {
      setData(next);
      setSaveState('saving');
      const seq = ++saveSeq.current;
      saveModule(event.id, BUDGET_MODULE_ID, next).then(({ status }) => {
        // Only the latest save reports; an older one finishing late must not overwrite it.
        if (mounted.current && seq === saveSeq.current) setSaveState(status);
      });
    },
    [event.id]
  );

  const sync = SYNC_TEXT[saveState];

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6">
      <section ref={modalRef} tabIndex={-1} aria-labelledby="budget-modal-title" className="flex flex-col focus:outline-hidden">
        <div className="border-b border-[#e1e5ea] pb-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start space-x-3.5">
              <div>
                <h1 id="budget-modal-title" className="text-lg font-bold text-[#252a2e] mt-0.5 flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-[#0063a3]" aria-hidden="true" />
                  <span>Budget</span>
                </h1>
                <p role="status" className="mt-1 min-h-4 text-[11px]" style={{ color: sync.tone }}>
                  {sync.text}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
            </div>
          </div>
        </div>

        <div className="flex-1 pt-4 space-y-4">
          <BudgetSummary data={data} />
          <ApprovalPanel data={data} stakeholders={stakeholders} onCommit={commit} onManageStakeholders={onManageStakeholders} />
          <CostLinesPanel data={data} stakeholders={stakeholders} onCommit={commit} />
        </div>
      </section>
    </div>
  );
};

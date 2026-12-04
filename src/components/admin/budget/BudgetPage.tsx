import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Plus, ReceiptText } from 'lucide-react';
import type { EventConfig } from '@/types';
import type { BudgetData } from '@/types/budget';
import { getStakeholders } from '@/lib/stakeholders';
import { createEmptyBudget, normaliseBudget } from '@/lib/budget';
import { loadModule, pullModule, saveModule } from '@/lib/moduleStore';
import type { SyncStatus } from '@/lib/moduleStore';
import { BudgetSummary } from './BudgetSummary';
import { ApprovalPanel } from './ApprovalPanel';
import { ListHeader, Segmented, SplitPane } from '@/components/layout/SplitPane';
import { AddLineForm, CostLineDetail, CostLinesList, useCostLines } from './CostLinesPanel';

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
  local_only: {
    text: 'Saved on this device. Shared storage is not set up.',
    tone: '#46535e',
  },
  not_synced: {
    text: 'Saved on this device only. Sign in as admin to share it.',
    tone: '#6e4600',
  },
};

export const BudgetPage: React.FC<BudgetPageProps> = ({ event, onManageStakeholders }) => {
  const stakeholders = useMemo(() => getStakeholders(event.id), [event.id]);
  const [data, setData] = useState<BudgetData>(() =>
    normaliseBudget(loadModule<BudgetData>(event.id, BUDGET_MODULE_ID, createEmptyBudget).data),
  );
  const [saveState, setSaveState] = useState<SaveState>('checking');
  const [view, setView] = useState<'lines' | 'approval'>('lines');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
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
    [event.id],
  );

  const sync = SYNC_TEXT[saveState];
  const actions = useCostLines(data, commit);

  const selected = data.lines.find((l) => l.id === selectedId) ?? null;
  const pickView = (id: string) => {
    setView(id as 'lines' | 'approval');
    setIsAdding(false);
    if (id === 'approval') setShowDetail(true);
  };
  const select = (id: string) => {
    setView('lines');
    setIsAdding(false);
    setSelectedId(id);
    setShowDetail(true);
  };
  const removeLine = (id: string) => {
    actions.remove(id);
    setSelectedId(null);
    setShowDetail(false);
  };
  const undo = () => {
    const id = actions.undo();
    if (id) setSelectedId(id);
  };

  const list = (
    <>
      <ListHeader
        icon={Calculator}
        title="Budget"
        actions={
          <button
            type="button"
            onClick={() => {
              setView('lines');
              setIsAdding(true);
              setShowDetail(true);
            }}
            disabled={isAdding}
            aria-label="Add cost line"
            className="focus-ring flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#0063a3] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#004f83] disabled:cursor-default disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        }
        status={
          <p role="status" className="min-h-4 text-[11px]" style={{ color: sync.tone }}>
            {sync.text}
          </p>
        }
      >
        <Segmented
          label="Budget view"
          value={view}
          onChange={pickView}
          options={[
            { id: 'lines', label: 'Cost lines', count: data.lines.length },
            { id: 'approval', label: 'Approval' },
          ]}
        />
      </ListHeader>
      <CostLinesList
        data={data}
        selectedId={view === 'lines' && !isAdding ? selectedId : null}
        onSelect={select}
        actions={actions}
        onUndo={undo}
      />
    </>
  );

  let body: React.ReactNode;
  if (view === 'approval') {
    body = <ApprovalPanel data={data} stakeholders={stakeholders} onCommit={commit} onManageStakeholders={onManageStakeholders} />;
  } else if (isAdding) {
    body = (
      <section aria-label="New cost line" className="space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#46535e]">New cost line</h2>
        <AddLineForm
          data={data}
          stakeholders={stakeholders}
          onAdd={(line) => {
            actions.add(line);
            setIsAdding(false);
            setSelectedId(line.id);
          }}
          onCancel={() => setIsAdding(false)}
        />
      </section>
    );
  } else if (selected) {
    body = (
      <CostLineDetail key={selected.id} line={selected} data={data} stakeholders={stakeholders} actions={actions} onRemove={removeLine} />
    );
  } else {
    body = (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[#c5ccd3] px-4 py-10 text-center">
        <ReceiptText className="h-5 w-5 text-[#46535e]" aria-hidden="true" />
        <p className="text-xs font-semibold text-[#252a2e]">
          {data.lines.length === 0 ? 'Add your first cost line' : 'Choose a cost line'}
        </p>
        <p className="text-[11px] text-[#46535e]">Its figures and details open here.</p>
      </div>
    );
  }

  return (
    <SplitPane
      listName="cost lines"
      showDetail={showDetail}
      onShowList={() => setShowDetail(false)}
      list={list}
      detail={
        <div className="mx-auto w-full max-w-4xl space-y-4 p-4">
          <BudgetSummary data={data} />
          {body}
        </div>
      }
    />
  );
};

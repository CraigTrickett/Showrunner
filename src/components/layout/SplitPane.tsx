import React from 'react';
import { ChevronLeft } from 'lucide-react';

interface SplitPaneProps {
  /** The list pane: its header (title, actions, search or segmented control) and the rows. Scrolls on its own. */
  list: React.ReactNode;
  /** The detail pane for the chosen row, or the empty state when none is chosen. Scrolls on its own. */
  detail: React.ReactNode;
  /** On a narrow screen only one pane shows. True shows the detail, with a back button to the list. */
  showDetail: boolean;
  /** Called by that back button. */
  onShowList: () => void;
  /** What the list is called, for the back button: "stakeholders", "sessions"... */
  listName: string;
  /** Width of the list pane from md up. */
  listWidth?: string;
}

/**
 * Two panes inside the shell's pane: a list on the left and the chosen item on the right, each scrolling
 * on its own. From md up both show. Below that, one shows at a time: the list, or the detail with a way back.
 * Fills the shell's pane, so use it as the screen's root.
 */
export const SplitPane: React.FC<SplitPaneProps> = ({ list, detail, showDetail, onShowList, listName, listWidth = 'md:w-[20rem] lg:w-[22rem]' }) => (
  <div className="flex min-h-full flex-col md:absolute md:inset-0 md:min-h-0 md:flex-row">
    <section
      aria-label={`List of ${listName}`}
      className={`${showDetail ? 'hidden md:flex' : 'flex'} min-h-0 shrink-0 flex-col border-[#e1e5ea] bg-[#f6f8fa]/90 md:border-r ${listWidth}`}
    >
      {list}
    </section>
    <section aria-label="Details" className={`${showDetail ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col bg-white/70`}>
      <div className="shrink-0 border-b border-[#e1e5ea] px-3 py-2 md:hidden">
        <button type="button" onClick={onShowList} className="focus-ring flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold text-[#0063a3] hover:bg-[#e5f2f8]">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Back to {listName}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{detail}</div>
    </section>
  </div>
);

/** The pieces of a list pane's header, so each module's looks the same. */
export const ListHeader: React.FC<{ icon?: React.ElementType; title: string; actions?: React.ReactNode; status?: React.ReactNode; children?: React.ReactNode }> = ({ icon: Icon, title, actions, status, children }) => (
  <div className="shrink-0 space-y-2.5 px-3 pb-2.5 pt-3">
    <div className="flex items-center gap-2">
      <h1 className="flex min-w-0 flex-1 items-center gap-2 text-base font-bold text-[#252a2e]">
        {Icon && <Icon className="h-4 w-4 shrink-0 text-[#0063a3]" aria-hidden="true" />}
        <span className="truncate">{title}</span>
      </h1>
      {actions}
    </div>
    {status}
    {children}
  </div>
);

/** The scrolling rows under a list pane's header. */
export const ListBody: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">{children}</div>;

/** A row in the list: pill-shaped when chosen, as in the mockups. Use as a button or link. */
export const rowClass = (selected: boolean) =>
  `focus-ring flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${selected ? 'bg-[#0063a3] text-white' : 'text-[#252a2e] hover:bg-white'}`;

/** The pill-shaped control that switches the list between a few views, e.g. Tasks, Notes, Links. */
export const Segmented: React.FC<{ label: string; value: string; options: { id: string; label: string; count?: number }[]; onChange: (id: string) => void }> = ({ label, value, options, onChange }) => (
  <div role="tablist" aria-label={label} className="flex rounded-[10px] bg-[#e8ecf0] p-0.5">
    {options.map((o, i) => (
      <button
        key={o.id}
        type="button"
        role="tab"
        aria-selected={value === o.id}
        tabIndex={value === o.id ? 0 : -1}
        onClick={() => onChange(o.id)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onChange(options[(i + 1) % options.length].id);
          if (e.key === 'ArrowLeft') onChange(options[(i + options.length - 1) % options.length].id);
        }}
        className={`focus-ring flex-1 cursor-pointer rounded-lg px-2 py-1 text-xs font-medium transition-colors ${value === o.id ? 'bg-white font-semibold text-[#252a2e] shadow-sm' : 'text-[#46535e] hover:text-[#252a2e]'}`}
      >
        {o.label}
        {o.count !== undefined && <span className="ml-1 font-mono tabular-nums opacity-70">{o.count}</span>}
      </button>
    ))}
  </div>
);

/** The same choice as Segmented, laid out as a vertical menu like the left navigation panel. */
export const VerticalTabs: React.FC<{ label: string; value: string; options: { id: string; label: string; count?: number }[]; onChange: (id: string) => void }> = ({ label, value, options, onChange }) => (
  <div role="tablist" aria-label={label} aria-orientation="vertical" className="flex flex-col gap-0.5">
    {options.map((o, i) => {
      const active = value === o.id;
      return (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={active}
          tabIndex={active ? 0 : -1}
          onClick={() => onChange(o.id)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') onChange(options[(i + 1) % options.length].id);
            if (e.key === 'ArrowUp') onChange(options[(i + options.length - 1) % options.length].id);
          }}
          className={`focus-ring flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
            active ? 'bg-[#0063a3] font-semibold text-white' : 'font-medium text-[#252a2e] hover:bg-[#e8f1f8]'
          }`}
        >
          <span>{o.label}</span>
          {o.count !== undefined && <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-white/80' : 'text-[#5b6770]'}`}>{o.count}</span>}
        </button>
      );
    })}
  </div>
);

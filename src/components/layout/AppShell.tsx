import React, { useContext, useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ProfileMenu } from './ProfileMenu';
import { SessionContext } from './session';

interface AppShellProps {
  /** The navigation: its brand, groups and links. Fills the left panel. */
  sidebar: React.ReactNode;
  /** What the slim toolbar says, usually "Event / Area". */
  title: React.ReactNode;
  /** Buttons at the right of the toolbar, before the profile menu. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The frame every admin screen sits in: a frosted navigation panel on the left and one rounded pane on
 * the right, topped by a slim toolbar. On a narrow screen the panel becomes a drawer opened from the toolbar.
 * The pane scrolls; the panel and toolbar stay put.
 */
export const AppShell: React.FC<AppShellProps> = ({ sidebar, title, actions, children }) => {
  const { adminEmail, onSignOut, connectivity } = useContext(SessionContext);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  return (
    <div className="flex h-dvh w-full text-[#252a2e]">
      {drawer && <div className="fixed inset-0 z-30 bg-[#14284b]/35 md:hidden" aria-hidden="true" onClick={() => setDrawer(false)} />}

      <aside
        aria-label="Navigation"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a')) setDrawer(false);
        }}
        className={cn(
          'z-40 w-[16.5rem] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-white/60 bg-white/60 p-2.5 backdrop-blur-xl',
          drawer ? 'fixed inset-y-0 left-0 flex shadow-2xl' : 'hidden md:flex'
        )}
      >
        {sidebar}
      </aside>

      <div className="m-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/70 bg-white/90 shadow-[0_8px_30px_rgba(30,50,90,0.16)] backdrop-blur-sm">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-[#e1e5ea] bg-white/70 px-3 sm:px-4">
          <button
            type="button"
            onClick={() => setDrawer((v) => !v)}
            aria-label={drawer ? 'Close navigation' : 'Open navigation'}
            aria-expanded={drawer}
            className="focus-ring -ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#46535e] hover:bg-[#e5f2f8] hover:text-[#0063a3] md:hidden"
          >
            {drawer ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
          <div className="min-w-0 flex-1 truncate text-xs text-[#46535e]">{title}</div>
          {connectivity === 'error' && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#f5b5b3] bg-[#fdf2f2] px-2 py-0.5 text-[11px] font-semibold text-[#9e1b16]"
              title="The last attempt to reach the database failed. Changes may not be saved until connectivity is restored."
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#da3832]" aria-hidden="true" />
              Connection issue
            </span>
          )}
          {actions}
          {adminEmail && onSignOut && <ProfileMenu email={adminEmail} onSignOut={onSignOut} tone="light" />}
        </div>

        <main className="relative min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
};

/** One link in the navigation panel. The current one is a filled pill, as in the mockups. */
export const NavItem: React.FC<{
  href: string;
  icon: React.ElementType;
  label: string;
  current?: boolean;
  tag?: string;
  trailing?: React.ReactNode;
  dim?: boolean;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}> = ({ href, icon: Icon, label, current, tag, trailing, dim, onClick }) => (
  <a
    href={href}
    onClick={onClick}
    aria-current={current ? 'page' : undefined}
    className={cn(
      'focus-ring flex items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-[13px] transition-colors',
      current ? 'bg-[#0063a3] font-semibold text-white' : dim ? 'text-[#7c8791] hover:bg-white/70' : 'text-[#252a2e] hover:bg-white/70'
    )}
  >
    <Icon className={cn('h-4 w-4 shrink-0', current ? 'text-white' : dim ? 'text-[#9aa5af]' : 'text-[#0063a3]')} aria-hidden="true" />
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {tag && (
      <span className={cn('shrink-0 rounded border px-1 text-[9px] font-semibold uppercase tracking-wide', current ? 'border-white/60 text-white' : 'border-[#b9c2cb] text-[#7c8791]')}>{tag}</span>
    )}
    {trailing}
  </a>
);

export const NavGroup: React.FC<{ label: string }> = ({ label }) => <p className="px-2.5 pb-0.5 pt-2.5 text-[11px] font-semibold text-[#5b6770]">{label}</p>;

export const NavBrand: React.FC = () => (
  <a href="#/" className="focus-ring mb-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-bold text-[#004f83]">
    <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-[#0063a3] text-xs text-white" aria-hidden="true">S</span>
    Showrunner
  </a>
);

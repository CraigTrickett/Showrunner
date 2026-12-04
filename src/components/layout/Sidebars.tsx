import React, { useEffect, useState } from 'react';
import { ArrowLeft, Archive, Calendar, History, PlusCircle, ShieldCheck, ExternalLink, LayoutDashboard, Layers } from 'lucide-react';
import { ADMIN_MODULES } from '@/data/adminModules';
import type { AdminModuleCategory } from '@/types/adminHub';
import type { EventConfig } from '@/types';
import { MODULE_ICONS } from '@/components/admin/moduleIcons';
import { useEventModuleSettings } from '@/lib/moduleSettings';
import { hrefs, scheduleViewFromHash, type ScheduleView } from '@/lib/route';
import { formatDate } from '@/lib/utils';
import { AppShell, NavBrand, NavGroup, NavItem } from './AppShell';
import { ModuleDisabledDialog } from './ModuleDisabledDialog';

const GROUPS: AdminModuleCategory[] = ['Operations', 'Programming', 'Commercial', 'Logistics', 'General'];

/** The panel inside an event: every area, grouped by category, with Overview on top. */
export const EventSidebar: React.FC<{ event: EventConfig; activeId?: string }> = ({ event, activeId }) => {
  const { notRequired } = useEventModuleSettings();
  const [blocked, setBlocked] = useState<string | null>(null);

  const link = (id: string) => {
    const m = ADMIN_MODULES.find((x) => x.id === id);
    if (!m) return null;
    const external = id === 'expo-booths';
    return (
      <NavItem
        key={id}
        href={external ? hrefs.admin(event.adminKey) : hrefs.module(event.id, id)}
        icon={MODULE_ICONS[m.iconName] || Layers}
        label={m.title}
        current={activeId === id}
        // Not required is the more useful thing to say, so it wins over soon.
        tag={notRequired.has(id) ? 'Not required' : m.status === 'coming_soon' ? 'Soon' : undefined}
        dim={notRequired.has(id) || m.status === 'coming_soon'}
        onClick={
          notRequired.has(id)
            ? (e) => {
                // A module this event does not need: explain, and offer the way to turn it back on.
                e.preventDefault();
                setBlocked(m.title);
              }
            : undefined
        }
        trailing={external ? <ExternalLink className="h-3 w-3 shrink-0 text-[#7c8791]" aria-label="Opens the expo floor" /> : undefined}
      />
    );
  };

  return (
    <>
      <NavBrand />
      <a
        href={hrefs.events}
        className="focus-ring mb-1 block rounded-xl border border-white/80 bg-white/75 px-3 py-2 hover:bg-white"
      >
        <span className="flex items-center gap-1 text-[11px] font-semibold text-[#0063a3]">
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          All events
        </span>
        <span className="mt-0.5 block truncate text-[13px] font-bold text-[#252a2e]">{event.title}</span>
        <span className="block truncate text-[11px] text-[#5b6770]">
          {[event.location, event.startDate && formatDate(event.startDate)].filter(Boolean).join(' · ')}
        </span>
      </a>

      <NavItem href={hrefs.module(event.id, 'overview')} icon={LayoutDashboard} label="Overview" current={activeId === 'overview'} />
      {GROUPS.map((category) => {
        const ids = ADMIN_MODULES.filter((m) => m.category === category && m.id !== 'overview').map((m) => m.id);
        if (ids.length === 0) return null;
        return (
          <div key={category} role="group" aria-label={category}>
            <NavGroup label={category} />
            {ids.map((id) => (
              <React.Fragment key={id}>
                {link(id)}
                {id === 'schedule' && activeId === 'schedule' && !notRequired.has(id) && <ScheduleSubNav eventId={event.id} />}
              </React.Fragment>
            ))}
          </div>
        );
      })}
      <ModuleDisabledDialog
        moduleTitle={blocked}
        onCancel={() => setBlocked(null)}
        onEditModules={() => {
          setBlocked(null);
          const target = hrefs.eventModules(event.id);
          if (window.location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
          else window.location.hash = target;
        }}
      />
    </>
  );
};

/** Under Session Schedule: viewing the agenda is one entry, building it is three more under "Setup". */
const ScheduleSubNav: React.FC<{ eventId: string }> = ({ eventId }) => {
  const [view, setView] = useState<ScheduleView | null>(() => scheduleViewFromHash(window.location.hash));
  useEffect(() => {
    const onHash = () => setView(scheduleViewFromHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const item = (id: ScheduleView, label: string, indent: string) => (
    <a
      key={id}
      href={hrefs.scheduleView(eventId, id)}
      aria-current={view === id ? 'page' : undefined}
      className={`focus-ring mb-0.5 block rounded-lg py-1 pr-2 text-[13px] ${indent} ${
        view === id ? 'bg-[#0063a3]/10 font-semibold text-[#004f83]' : 'font-medium text-[#252a2e] hover:bg-white/60'
      }`}
    >
      {label}
    </a>
  );
  return (
    <div role="group" aria-label="Session Schedule" className="mb-1 ml-4 border-l border-[#c9d6e2] pl-1">
      {item('agenda', 'View Agenda', 'pl-2.5')}
      <p className="px-2.5 pb-0.5 pt-1.5 text-[11px] font-semibold text-[#5b6770]">Setup</p>
      {item('sessions', 'Sessions', 'pl-4')}
      {item('rooms', 'Rooms', 'pl-4')}
      {item('day', 'Days', 'pl-4')}
    </div>
  );
};

export type EventsFilter = 'all' | 'upcoming' | 'past';

/** The panel on the events list: filters, and the places that are not about one event. */
export const EventsSidebar: React.FC<{
  filter: EventsFilter;
  counts?: Record<EventsFilter, number>;
  onFilter: (f: EventsFilter) => void;
  view?: 'events' | 'users' | 'new';
}> = ({ filter, counts, onFilter, view = 'events' }) => {
  const item = (f: EventsFilter, label: string, Icon: React.ElementType) => {
    const current = view === 'events' && filter === f;
    return (
      <a
        key={f}
        href={hrefs.events}
        aria-current={current ? 'page' : undefined}
        onClick={() => onFilter(f)}
        className={`focus-ring flex items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-[13px] transition-colors ${current ? 'bg-[#0063a3] font-semibold text-white' : 'text-[#252a2e] hover:bg-white/70'}`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${current ? 'text-white' : 'text-[#0063a3]'}`} aria-hidden="true" />
        <span className="flex-1">{label}</span>
        {counts && <span className={`text-[11px] ${current ? 'text-white/90' : 'text-[#5b6770]'}`}>{counts[f]}</span>}
      </a>
    );
  };
  return (
    <>
      <NavBrand />
      <NavGroup label="Events" />
      {item('all', 'All events', History)}
      {item('upcoming', 'Upcoming', Calendar)}
      {item('past', 'Past', Archive)}
      <div className="mt-auto border-t border-white/70 pt-2">
        <NavItem href={hrefs.users} icon={ShieldCheck} label="User Manager" current={view === 'users'} />
        <NavItem href={hrefs.new} icon={PlusCircle} label="New event" current={view === 'new'} />
      </div>
    </>
  );
};

/** The shell for pages that are not about one event: the user manager and the create page. */
export const EventsFrame: React.FC<{ view: 'users' | 'new'; title: string; children: React.ReactNode }> = ({ view, title, children }) => (
  <AppShell sidebar={<EventsSidebar view={view} filter="all" onFilter={() => {}} />} title={<span className="font-semibold text-[#252a2e]">{title}</span>}>
    {children}
  </AppShell>
);

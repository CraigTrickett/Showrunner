import React, { useMemo, useState } from 'react';
import { ChevronRight, Clock, Copy, ExternalLink, Loader2, MapPin, Plus, Search, Trash2, Users } from 'lucide-react';
import { deleteEventRemote } from '@/lib/firebase';
import { storage } from '@/lib/storage';
import { formatDate } from '@/lib/utils';
import { toast } from '@/components/common/Toast';
import { AppShell } from '@/components/layout/AppShell';
import { EventsSidebar, type EventsFilter } from '@/components/layout/Sidebars';
import { hrefs } from '@/lib/route';
import { DuplicateEventDialog } from './DuplicateEventDialog';
import type { EventConfig } from '@/types';
import { useEvents } from './useEvents';

export const EventsPage: React.FC = () => {
  const { events, loading, failed, retry, remove } = useEvents();
  const [query, setQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<EventConfig | null>(null);
  const [filter, setFilter] = useState<EventsFilter>('all');
  const today = new Date().toISOString().slice(0, 10);
  const isPast = (e: EventConfig) => Boolean(e.endDate) && e.endDate < today;
  const counts = useMemo(() => ({ all: events.length, upcoming: events.filter((e) => !isPast(e)).length, past: events.filter(isPast).length }), [events, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byFilter = events.filter((e) => filter === 'all' || (filter === 'past' ? isPast(e) : !isPast(e)));
    if (!q) return byFilter;
    return byFilter.filter((e) => e.title.toLowerCase().includes(q) || (e.location && e.location.toLowerCase().includes(q)));
  }, [events, query, filter, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // On "All events" the ones that have already taken place sit lower down, under their own heading.
  const sections = useMemo(() => {
    if (filter !== 'all') return [{ id: 'list', label: filter === 'past' ? 'Past events' : 'Upcoming events', items: shown }];
    const past = shown.filter(isPast);
    return [
      { id: 'current', label: 'Current and upcoming events', items: shown.filter((e) => !isPast(e)) },
      { id: 'past', label: 'Past events', items: past },
    ].filter((sec) => sec.items.length > 0);
  }, [shown, filter, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDelete = async (evt: EventConfig) => {
    if (!window.confirm(`Permanently delete "${evt.title}"? This removes it for everyone and cannot be undone.`)) return;
    setDeletingId(evt.id);
    const ok = await deleteEventRemote(evt.id);
    setDeletingId(null);
    // Also remove from local storage regardless
    storage.deleteEvent(evt.id);
    remove(evt.id);
    if (ok) toast.success(`"${evt.title}" was deleted.`);
    else toast.info(`"${evt.title}" was removed locally.`);
  };

  const newEventButton = (
    <a href={hrefs.new} className="focus-ring flex items-center gap-1.5 rounded-lg bg-[#0063a3] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#005084]">
      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      New event
    </a>
  );

  return (
    <AppShell
      sidebar={<EventsSidebar filter={filter} counts={counts} onFilter={setFilter} />}
      title={<span className="font-semibold text-[#252a2e]">{filter === 'upcoming' ? 'Upcoming events' : filter === 'past' ? 'Past events' : 'All events'}</span>}
      actions={newEventButton}
    >
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-xl font-bold text-[#252a2e]">Events</h1>
        <p className="mt-0.5 max-w-md text-xs text-[#46535e]">Select an event to open its workspace, or create a brand new expo schedule.</p>
      </div>

      {failed && events.length > 0 && (
        <p role="status" className="flex flex-wrap items-center gap-2 rounded border border-[#f1d68c] bg-[#fef3d6] px-3 py-2 text-xs text-[#6e4600]">
          <span>Could not reach the database. These are the events saved on this device.</span>
          <button type="button" onClick={retry} className="focus-ring cursor-pointer rounded font-semibold underline">
            Try again
          </button>
        </p>
      )}

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#46535e]" aria-hidden="true" />
        <label htmlFor="events-search" className="sr-only">Filter events</label>
        <input
          id="events-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter events by name or location..."
          className="w-full rounded-[10px] border border-transparent bg-[#e8ecf0] py-1.5 pl-8 pr-3 text-xs text-[#252a2e] focus:border-[#0063a3] focus:bg-white focus:outline-hidden focus:shadow-[0_0_0_3px_rgba(0,99,163,0.18)]"
        />
      </div>

      {loading && events.length === 0 ? (
        <div className="flex flex-col items-center justify-center space-y-2 py-14 text-xs text-[#1f2f3d]" role="status">
          <Loader2 className="h-6 w-6 animate-spin text-[#0063a3]" aria-hidden="true" />
          <span className="font-medium">Loading events from database...</span>
        </div>
      ) : failed && events.length === 0 ? (
        <div className="space-y-3 py-12 text-center text-xs">
          <p className="font-semibold text-[#9e1b16]">Your events could not be loaded. Check your connection and try again.</p>
          <button type="button" onClick={retry} className="focus-ring cursor-pointer rounded bg-[#0063a3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005084]">
            Try again
          </button>
        </div>
      ) : shown.length === 0 ? (
        <div className="space-y-3 py-12 text-center text-xs text-[#1f2f3d]">
          <p>{query ? 'No events matched your search filter.' : 'No events found.'}</p>
          {!query && (
            <a href="#/new" className="focus-ring inline-flex items-center gap-1.5 rounded bg-[#0063a3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005084]">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create your first event</span>
            </a>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {sections.map((sec) => (
            <section key={sec.id} aria-labelledby={`events-${sec.id}`}>
              <h2 id={`events-${sec.id}`} className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wide text-[#7c8791]">
                {sec.label} <span className="font-semibold normal-case tracking-normal">({sec.items.length})</span>
              </h2>
              <ul className="space-y-1">
          {sec.items.map((evt) => (
            <li key={evt.id} className="group relative flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-[#e8f1f8] focus-within:bg-[#e8f1f8]">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0063a3] text-xs font-bold text-white">
                {evt.title.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-sm font-bold text-[#252a2e]">
                    <a href={hrefs.module(evt.id, 'overview')} aria-label={`Open ${evt.title}`} className="focus-ring rounded after:absolute after:inset-0 after:content-['']">
                      {evt.title}
                    </a>
                  </h3>
                  <span className="shrink-0 rounded-full bg-[#e5f2f8] px-2 py-0.5 text-[10px] font-semibold text-[#0063a3]">{evt.staffCapacityPerSlot} staff/shift</span>
                  {isPast(evt) && <span className="shrink-0 rounded-full bg-[#e8ecf0] px-2 py-0.5 text-[10px] font-semibold text-[#46535e]">Past</span>}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-[#46535e]">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#0063a3]" aria-hidden="true" />
                    <span>
                      {formatDate(evt.startDate)} &ndash; {formatDate(evt.endDate)}
                    </span>
                  </span>
                  {evt.location && (
                    <span className="flex max-w-xs items-center gap-1 truncate">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      <span className="truncate">{evt.location}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                <a href={`#/event/${evt.publicKey}`} aria-label={`Staff sign-up for ${evt.title}`} className="focus-ring flex items-center gap-1 rounded-lg border border-[#b9dcf0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0063a3] hover:bg-[#f1f3f6]">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Staff</span>
                </a>
                <button
                  type="button"
                  onClick={() => setDuplicating(evt)}
                  aria-label={`Create a new event based on ${evt.title}`}
                  title="Start a new event from this one"
                  className="focus-ring flex cursor-pointer items-center gap-1 rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1f2f3d] hover:border-[#0063a3] hover:text-[#0063a3]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(evt)}
                  disabled={deletingId === evt.id}
                  aria-label={`Delete ${evt.title}`}
                  title="Permanently delete this event"
                  className="focus-ring cursor-pointer rounded-lg border border-transparent p-1.5 text-[#da3832] hover:border-[#f5b5b3] hover:bg-[#fdf2f2] disabled:opacity-60"
                >
                  {deletingId === evt.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
                <ChevronRight className="h-4 w-4 text-[#7c8791]" aria-hidden="true" />
              </div>
            </li>
          ))}
              </ul>
            </section>
          ))}
        </div>
      )}


      <p className="flex items-center gap-1.5 border-t border-[#d8dce0] pt-3.5 text-[11px] text-[#1f2f3d]">
        <ExternalLink className="h-3 w-3 shrink-0 text-[#0063a3]" aria-hidden="true" />
        <span>Staff claim shifts via their public link without signing in.</span>
      </p>
    </div>
    {duplicating && (
      <DuplicateEventDialog
        source={duplicating}
        onClose={() => setDuplicating(null)}
        onCreated={(result) => {
          toast.success(`"${duplicating.title}" was used to start the new event.`);
          if (result.rosterUnreadable) toast.info('The staff names could not be read, so they were not copied.');
          if (result.notShared.length > 0) toast.info('Some information was saved on this device only. Open the event while online to share it.');
          setDuplicating(null);
          window.location.hash = hrefs.module(result.eventId, 'overview');
        }}
      />
    )}
    </AppShell>
  );
};

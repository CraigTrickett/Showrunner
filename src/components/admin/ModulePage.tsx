import React, { Suspense, useEffect, useState } from 'react';
import { setLastEventId } from '@/lib/events';
import { SHARED_MODULE_IDS, syncModules } from '@/lib/moduleStore';
import { hrefs } from '@/lib/route';
import { PageSpinner } from '@/components/common/PageSpinner';
import { NotFoundPage } from '@/components/common/NotFoundPage';
import { EventsUnavailable } from '@/components/home/EventsUnavailable';
import { useEvents } from '@/components/home/useEvents';
import { AppShell } from '@/components/layout/AppShell';
import { EventSidebar } from '@/components/layout/Sidebars';
import { ADMIN_MODULES } from '@/data/adminModules';
import { ModuleSettingsContext, useModuleSettings } from '@/lib/moduleSettings';
import type { EventConfig } from '@/types';
import { resolveModuleScreen } from './moduleScreens';

interface ModulePageProps {
  eventId: string;
  moduleId: string;
}

const go = (hash: string) => {
  window.location.hash = hash;
};

/** One area of an event, as a page of its own at #/hub/<event>/<area>. */
export const ModulePage: React.FC<ModulePageProps> = ({ eventId, moduleId }) => {
  const { events, loading, failed, retry } = useEvents();
  const event = events.find((e) => e.id === eventId);
  const Screen = resolveModuleScreen(moduleId);
  const isExpoFloor = moduleId === 'expo-booths';

  // Stakeholders and keynote sessions are read by several areas, so the shared copies come in before any
  // area opens. Local data is used if the database is slow to answer.
  const [shared, setShared] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    syncModules(eventId, [...SHARED_MODULE_IDS]).finally(() => {
      if (!cancelled) setShared(eventId);
    });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    if (event) setLastEventId(event.id);
  }, [event]);

  // Expo Booths is the expo floor, which has its own page.
  useEffect(() => {
    if (event && isExpoFloor) window.location.replace(hrefs.admin(event.adminKey));
  }, [event, isExpoFloor]);

  if (!event && loading) return <PageSpinner />;
  if (!event && failed) return <EventsUnavailable onRetry={retry} />;
  if (!event) return <NotFoundPage message="That event could not be found. It may have been deleted." />;
  if (isExpoFloor || shared !== eventId) return <PageSpinner />;
  if (!Screen) return <NotFoundPage message="That area does not exist." />;

  return <EventFrame event={event} moduleId={moduleId} Screen={Screen} />;
};

/** An event's area inside the shell. Holds the event's settings once, so the navigation and the overview agree. */
const EventFrame: React.FC<{ event: EventConfig; moduleId: string; Screen: NonNullable<ReturnType<typeof resolveModuleScreen>> }> = ({ event, moduleId, Screen }) => {
  const settings = useModuleSettings(event.id);
  const moduleTitle = ADMIN_MODULES.find((m) => m.id === moduleId)?.title ?? moduleId;

  return (
    <ModuleSettingsContext.Provider value={settings}>
    <AppShell
      sidebar={<EventSidebar event={event} activeId={moduleId} />}
      title={
        <>
          {event.title} <span aria-hidden="true">/</span> <span className="font-semibold text-[#252a2e]">{moduleTitle}</span>
        </>
      }
    >
      <Suspense fallback={<PageSpinner />}>
        <Screen
          event={event}
          onBack={() => go(hrefs.events)}
          onOpenModule={(id) => go(id === 'expo-booths' ? hrefs.admin(event.adminKey) : hrefs.module(event.id, id))}
        />
      </Suspense>
    </AppShell>
    </ModuleSettingsContext.Provider>
  );
};

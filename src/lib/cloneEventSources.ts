import type { CloneDeps } from './cloneEvent';
import { fetchEventByKey, fetchModuleDoc } from './firebase';
import { readModuleLocal, saveModule } from './moduleStore';
import { storage } from './storage';
import { useEventStore } from '@/store/useEventStore';

/**
 * Where a duplicated event's data really comes from and goes to. The old event is only read: the freshest
 * of this device's copy and the shared copy, with nothing written back to either.
 */
export const defaultCloneDeps: CloneDeps = {
  readModule: async (eventId, moduleId) => {
    const local = readModuleLocal<unknown>(eventId, moduleId);
    let remote: Awaited<ReturnType<typeof fetchModuleDoc>> = undefined;
    try {
      remote = await fetchModuleDoc(eventId, moduleId);
    } catch {
      remote = undefined; // offline: the copy on this device is what there is
    }
    if (remote && (!local || remote.updatedAt > local.updatedAt)) return remote.data;
    return local?.data;
  },

  readRosterNames: async (source) => {
    try {
      const found = await fetchEventByKey(source.adminKey);
      if (found) return found.data.roster.map((m) => m.name);
    } catch {
      /* fall back to this device's copy */
    }
    const local = storage.getAll()[source.id];
    return local ? local.roster.map((m) => m.name) : null;
  },

  createEvent: (payload) => {
    const keys = useEventStore.getState().createEvent(payload);
    return { id: useEventStore.getState().currentEvent?.id ?? '', ...keys };
  },

  saveModule: async (eventId, moduleId, data) => (await saveModule(eventId, moduleId, data)).status,

  now: () => new Date(),
};

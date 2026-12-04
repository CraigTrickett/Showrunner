import { createContext, useCallback, useContext, useMemo } from 'react';
import { ADMIN_MODULES } from '@/data/adminModules';
import type { AdminModuleItem } from '@/types/adminHub';
import { useModuleData } from './useModuleData';

/**
 * Which areas an event does not need. An event with no sponsors can mark Sponsorship "not required": it
 * is left out of the overview's counts and tasks, and the menu says so. Nothing is hidden or deleted. The
 * area stays open and its data is kept, and it can be switched back on.
 */
export const MODULE_SETTINGS_ID = 'module-settings';

export interface ModuleSettings {
  /** Ids of the areas marked not required for this event. */
  notRequired: string[];
}

export const createEmptyModuleSettings = (): ModuleSettings => ({ notRequired: [] });

/** Every area can be marked except the overview, which is the summary of the others. */
export const REQUIRABLE_MODULES: AdminModuleItem[] = ADMIN_MODULES.filter((m) => m.id !== 'overview');
const KNOWN = new Set(REQUIRABLE_MODULES.map((m) => m.id));

/** Reads whatever was stored, however damaged: only known areas, once each, in the order the areas are listed. */
export function normaliseModuleSettings(raw: unknown): ModuleSettings {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { notRequired?: unknown }).notRequired) ? ((raw as { notRequired: unknown[] }).notRequired) : [];
  const marked = new Set(list.filter((id): id is string => typeof id === 'string' && KNOWN.has(id)));
  return { notRequired: REQUIRABLE_MODULES.filter((m) => marked.has(m.id)).map((m) => m.id) };
}

export const isModuleRequired = (settings: ModuleSettings, moduleId: string): boolean => !settings.notRequired.includes(moduleId);

/** The settings with one area switched on or off. An area that cannot be marked (such as the overview) changes nothing. */
export function withModuleRequired(settings: ModuleSettings, moduleId: string, required: boolean): ModuleSettings {
  if (!KNOWN.has(moduleId)) return settings;
  const marked = new Set(settings.notRequired);
  if (required) marked.delete(moduleId);
  else marked.add(moduleId);
  return normaliseModuleSettings({ notRequired: [...marked] });
}

/** An event's settings, saved and shared like the rest of its data. */
export function useModuleSettings(eventId: string) {
  const { data, commit, saveState } = useModuleData<ModuleSettings>(eventId, MODULE_SETTINGS_ID, createEmptyModuleSettings, normaliseModuleSettings);
  const notRequired = useMemo(() => new Set(data.notRequired), [data]);
  const setModuleRequired = useCallback((moduleId: string, required: boolean) => commit((prev) => withModuleRequired(prev, moduleId, required)), [commit]);
  return { settings: data, notRequired, setModuleRequired, saveState };
}

/**
 * One copy of an event's settings, shared by everything on screen: the navigation panel and the overview's
 * "Modules for this event" panel must agree the moment a box is ticked. The event's frame provides it.
 */
export const ModuleSettingsContext = createContext<ReturnType<typeof useModuleSettings> | null>(null);

export function useEventModuleSettings() {
  const value = useContext(ModuleSettingsContext);
  if (!value) throw new Error('useEventModuleSettings must be used inside an event frame.');
  return value;
}

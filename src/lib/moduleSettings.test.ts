import { describe, it, expect } from 'vitest';
import { ADMIN_MODULES } from '@/data/adminModules';
import { createEmptyModuleSettings, isModuleRequired, normaliseModuleSettings, REQUIRABLE_MODULES, withModuleRequired } from './moduleSettings';

describe('which areas can be marked not required', () => {
  it('every area except the overview, which summarises the others', () => {
    expect(REQUIRABLE_MODULES.map((m) => m.id)).not.toContain('overview');
    expect(REQUIRABLE_MODULES).toHaveLength(ADMIN_MODULES.length - 1);
    expect(REQUIRABLE_MODULES.map((m) => m.title)).toEqual(expect.arrayContaining(['Sponsorship', 'Social Event', 'Catering & Hospitality', 'Budget', 'Other']));
  });
});

describe('normaliseModuleSettings', () => {
  it('starts with everything required', () => {
    expect(createEmptyModuleSettings()).toEqual({ notRequired: [] });
    expect(normaliseModuleSettings(undefined)).toEqual({ notRequired: [] });
  });
  it('keeps real areas, once each, in the order the areas are listed', () => {
    const out = normaliseModuleSettings({ notRequired: ['social-event', 'sponsorship', 'social-event'] });
    const order = REQUIRABLE_MODULES.map((m) => m.id);
    expect(out.notRequired).toEqual(['sponsorship', 'social-event'].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  });
  it('drops anything that is not a known area: the overview, strangers, and the wrong types', () => {
    expect(normaliseModuleSettings({ notRequired: ['overview', 'nonsense', 7, null, {}, 'sponsorship'] }).notRequired).toEqual(['sponsorship']);
  });
  it.each([null, 'text', 42, [], { notRequired: 'sponsorship' }, { notRequired: null }, {}])('survives damaged data: %j', (raw) => {
    expect(normaliseModuleSettings(raw)).toEqual({ notRequired: [] });
  });
});

describe('withModuleRequired', () => {
  const base = createEmptyModuleSettings();
  it('marks an area not required, and back again', () => {
    const off = withModuleRequired(base, 'sponsorship', false);
    expect(isModuleRequired(off, 'sponsorship')).toBe(false);
    expect(isModuleRequired(off, 'budget')).toBe(true);
    expect(isModuleRequired(withModuleRequired(off, 'sponsorship', true), 'sponsorship')).toBe(true);
  });
  it('changing nothing twice changes nothing', () => {
    const off = withModuleRequired(base, 'sponsorship', false);
    expect(withModuleRequired(off, 'sponsorship', false)).toEqual(off);
    expect(withModuleRequired(base, 'sponsorship', true)).toEqual(base);
  });
  it('does not change the settings it was given', () => {
    const before = JSON.stringify(base);
    withModuleRequired(base, 'budget', false);
    expect(JSON.stringify(base)).toBe(before);
  });
  it('cannot switch off the overview or something that is not an area', () => {
    expect(withModuleRequired(base, 'overview', false)).toBe(base);
    expect(withModuleRequired(base, 'user-manager', false)).toBe(base);
    expect(withModuleRequired(base, '', false)).toBe(base);
  });
  it('can switch every area off, and all on again', () => {
    let s = base;
    for (const m of REQUIRABLE_MODULES) s = withModuleRequired(s, m.id, false);
    expect(s.notRequired).toHaveLength(REQUIRABLE_MODULES.length);
    for (const m of REQUIRABLE_MODULES) s = withModuleRequired(s, m.id, true);
    expect(s.notRequired).toEqual([]);
  });
});

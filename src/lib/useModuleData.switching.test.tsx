// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useModuleData } from './useModuleData';

interface Box { items: string[] }
const empty = (): Box => ({ items: [] });
const normalise = (raw: unknown): Box => ({ items: Array.isArray((raw as Box)?.items) ? (raw as Box).items : [] });
const put = (eventId: string, items: string[]) => localStorage.setItem(`boothduty_module_${eventId}_box`, JSON.stringify({ data: { items }, updatedAt: '2099-01-01T00:00:00.000Z' }));
const read = (eventId: string) => JSON.parse(localStorage.getItem(`boothduty_module_${eventId}_box`) || 'null')?.data;

beforeEach(() => localStorage.clear());

describe('useModuleData when the event changes', () => {
  it('shows the new event\'s data, not the old one\'s', () => {
    put('a', ['from a']);
    put('b', ['from b']);
    const { result, rerender } = renderHook(({ id }) => useModuleData('b' === id ? 'b' : 'a', 'box', empty, normalise), { initialProps: { id: 'a' } });
    expect(result.current.data.items).toEqual(['from a']);
    rerender({ id: 'b' });
    expect(result.current.data.items).toEqual(['from b']);
  });

  it('picks up an event that arrives after the page started with none: the menu\'s case', () => {
    put('a', ['from a']);
    const { result, rerender } = renderHook(({ id }) => useModuleData(id, 'box', empty, normalise), { initialProps: { id: '' } });
    expect(result.current.data.items).toEqual([]);
    rerender({ id: 'a' });
    expect(result.current.data.items).toEqual(['from a']);
  });

  it('saves a change to the event on show, never the one it came from', () => {
    put('a', ['from a']);
    put('b', ['from b']);
    const { result, rerender } = renderHook(({ id }) => useModuleData(id, 'box', empty, normalise), { initialProps: { id: 'a' } });
    rerender({ id: 'b' });
    act(() => result.current.commit((prev) => ({ items: [...prev.items, 'new'] })));
    expect(read('b')).toEqual({ items: ['from b', 'new'] });
    expect(read('a')).toEqual({ items: ['from a'] });
  });

  it('does not fetch or save for an empty event id', () => {
    const { result } = renderHook(() => useModuleData('', 'box', empty, normalise));
    expect(result.current.data.items).toEqual([]);
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it('leaves what is on show alone when nothing changed', () => {
    put('a', ['from a']);
    const { result, rerender } = renderHook(() => useModuleData('a', 'box', empty, normalise));
    act(() => result.current.commit({ items: ['edited'] }));
    rerender();
    expect(result.current.data.items).toEqual(['edited']);
  });
});

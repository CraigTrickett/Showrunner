import { describe, it, expect } from 'vitest';
import { countdownLabel } from './tasks';

describe('countdownLabel', () => {
  const t = '2026-06-01';
  it('uses days, weeks then months', () => {
    expect(countdownLabel('2026-06-06', t)).toBe('in 5 days');
    expect(countdownLabel('2026-06-02', t)).toBe('in 1 day');
    expect(countdownLabel('2026-06-15', t)).toBe('in 2 weeks');
    expect(countdownLabel('2026-09-01', t)).toBe('in 3 months');
  });
  it('handles today and overdue', () => {
    expect(countdownLabel(t, t)).toBe('Due today');
    expect(countdownLabel('2026-05-28', t)).toBe('4 days overdue');
  });
});

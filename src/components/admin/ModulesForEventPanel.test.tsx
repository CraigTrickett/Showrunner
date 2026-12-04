// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModulesForEventPanel } from './ModulesForEventPanel';
import { REQUIRABLE_MODULES } from '@/lib/moduleSettings';
import { describeViolations, runAxe } from '@/test/axe';

afterEach(() => cleanup());

const settings = (notRequired: string[] = [], saveState: 'synced' | 'saving' | 'local_only' | 'not_synced' | 'checking' = 'synced') => ({
  settings: { notRequired },
  notRequired: new Set(notRequired),
  setModuleRequired: vi.fn(),
  saveState,
});

describe('the Modules for this event panel', () => {
  it('is closed to begin with: just its heading, which opens it', async () => {
    const u = userEvent.setup();
    const onToggle = vi.fn();
    render(<ModulesForEventPanel settings={settings()} open={false} onToggle={onToggle} />);
    const toggle = screen.getByRole('button', { name: /Modules for this event/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('checkbox')).toBeNull();
    await u.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('opened, explains itself and lists every area that can be marked, all ticked', () => {
    render(<ModulesForEventPanel settings={settings()} open onToggle={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Modules for this event/ }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Uncheck a module to mark it not required. Its data stays available.')).toBeTruthy();
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes).toHaveLength(REQUIRABLE_MODULES.length);
    expect(boxes.every((b) => b.checked)).toBe(true);
    for (const title of ['Expo Booths', 'Key Stakeholders', 'Deadlines', 'Sponsorship', 'Swag', 'Keynote / General Session', 'Session Schedule', 'Resources', 'Social Event', 'Budget', 'Marketing', 'Badging & Registration', 'Catering & Hospitality', 'Other']) {
      expect(screen.getByRole('checkbox', { name: new RegExp(`^${title.replace(/[/&]/g, '.')}`) }), title).toBeTruthy();
    }
    expect(screen.queryByRole('checkbox', { name: /Overview/ })).toBeNull();
  });

  it('marks the unticked ones "Not required", and no others', () => {
    render(<ModulesForEventPanel settings={settings(['sponsorship', 'catering-hospitality'])} open onToggle={vi.fn()} />);
    expect((screen.getByRole('checkbox', { name: /^Sponsorship/ }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: /^Budget/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getAllByText('Not required')).toHaveLength(2);
    expect(within(screen.getByRole('checkbox', { name: /^Sponsorship/ }).closest('label')!).getByText('Not required')).toBeTruthy();
  });

  it('reports a change in either direction', async () => {
    const u = userEvent.setup();
    const s = settings(['sponsorship']);
    render(<ModulesForEventPanel settings={s} open onToggle={vi.fn()} />);
    await u.click(screen.getByRole('checkbox', { name: /^Budget/ }));
    expect(s.setModuleRequired).toHaveBeenLastCalledWith('budget', false);
    await u.click(screen.getByRole('checkbox', { name: /^Sponsorship/ }));
    expect(s.setModuleRequired).toHaveBeenLastCalledWith('sponsorship', true);
  });

  it('can be used from the keyboard', async () => {
    const u = userEvent.setup();
    const s = settings();
    render(<ModulesForEventPanel settings={s} open onToggle={vi.fn()} />);
    screen.getByRole('checkbox', { name: /^Swag/ }).focus();
    await u.keyboard(' ');
    expect(s.setModuleRequired).toHaveBeenCalledWith('swag', false);
  });

  it('says where the choice has been saved', () => {
    render(<ModulesForEventPanel settings={settings([], 'synced')} open onToggle={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toBe('Saved and shared');
    cleanup();
    render(<ModulesForEventPanel settings={settings([], 'not_synced')} open onToggle={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toMatch(/this device only/);
  });

  it('has no axe violations, closed or open, with some marked', async () => {
    const { rerender } = render(<ModulesForEventPanel settings={settings(['sponsorship'])} open={false} onToggle={vi.fn()} />);
    expect(describeViolations(await runAxe())).toBe('');
    rerender(<ModulesForEventPanel settings={settings(['sponsorship'])} open onToggle={vi.fn()} />);
    expect(describeViolations(await runAxe())).toBe('');
  });
});

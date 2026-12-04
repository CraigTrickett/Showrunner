// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import { vi } from 'vitest';

vi.mock('@/lib/firebase', async (orig) => (await import('@/test/harness')).firebaseMock(await orig()));

import App from '@/App';
import { fb, makeEvent, resetDom } from '@/test/harness';

const future = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

beforeEach(() => {
  resetDom();
  fb.events = [makeEvent('a', 'Alpha Summit')];
  localStorage.setItem(
    'boothduty_module_a_tasks',
    JSON.stringify({
      data: { tasks: [{ id: 't1', title: 'Send contracts', moduleId: 'deadlines', status: 'open', priority: 'high', createdAt: new Date().toISOString(), dueDate: future(70) }] },
      updatedAt: '2099-01-01T00:00:00.000Z',
    })
  );
});
afterEach(() => cleanup());

describe('Deadlines module', () => {
  it('shows a countdown, priority list, gantt chart and no point of contact', async () => {
    window.location.hash = '#/hub/a/deadlines';
    render(<App />);
    await screen.findByRole('heading', { name: /^Deadline tasks/, level: 2 });
    expect(screen.getByTestId('countdown').textContent).toBe('in 2 months');
    expect((screen.getByRole('combobox', { name: 'Priority of task Send contracts' }) as HTMLSelectElement).value).toBe('high');
    expect(screen.queryByText('Point of contact')).toBeNull();
    const gantt = screen.getByRole('heading', { name: 'Gantt chart' }).closest('section')!;
    expect(within(gantt).getByRole('img', { name: /Send contracts/ })).toBeTruthy();
  });
});

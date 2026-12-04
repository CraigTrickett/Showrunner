// @vitest-environment jsdom
import React, { Component, Suspense, type ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { isChunkLoadError, lazyWithRetry, RELOAD_WINDOW_MS, reloadForUpdate } from './lazyWithRetry';

class Catch extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? <p role="alert">{this.state.error.message}</p> : this.props.children;
  }
}
const Loaded: React.FC = () => <p>loaded</p>;
const CHUNK = 'Failed to fetch dynamically imported module: https://theshowrunner.ai.studio/assets/EventsPage-UqueSNOS.js';
const show = (ui: React.ReactElement) => render(<Catch><Suspense fallback={<p>loading</p>}>{ui}</Suspense></Catch>);

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('isChunkLoadError', () => {
  it.each([
    ['Chrome and Edge', new TypeError(CHUNK)],
    ['Firefox', new TypeError('error loading dynamically imported module: https://x/assets/a.js')],
    ['Safari', new TypeError('Importing a module script failed.')],
    ['Vite, for a stylesheet', new Error('Unable to preload CSS for /assets/index-abc.css')],
    ['a webpack-style chunk', new Error('Loading chunk 12 failed.')],
  ])('recognises the %s message', (_n, err) => expect(isChunkLoadError(err)).toBe(true));

  it.each([[new Error('Cannot read properties of undefined')], [new TypeError('x is not a function')], [null], [undefined], ['text'], [{}]])('does not mistake %s for a missing file', (err) => {
    expect(isChunkLoadError(err)).toBe(false);
  });
});

describe('reloadForUpdate', () => {
  it('reloads, and notes when it did', () => {
    const reload = vi.fn();
    expect(reloadForUpdate(reload, 1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('showrunner_reloaded_for_update')).toBe('1000000');
  });
  it('will not reload again straight away: that would loop if something else is wrong', () => {
    const reload = vi.fn();
    reloadForUpdate(reload, 1_000_000);
    expect(reloadForUpdate(reload, 1_000_000 + RELOAD_WINDOW_MS - 1)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it('will, once enough time has passed, since that is a later release', () => {
    const reload = vi.fn();
    reloadForUpdate(reload, 1_000_000);
    expect(reloadForUpdate(reload, 1_000_000 + RELOAD_WINDOW_MS)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it('does not reload at all if it cannot remember that it did, which could loop for ever', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage is full or blocked');
    });
    const reload = vi.fn();
    expect(reloadForUpdate(reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('lazyWithRetry', () => {
  it('loads a page normally', async () => {
    const Page = lazyWithRetry(() => Promise.resolve({ default: Loaded }), vi.fn());
    show(<Page />);
    expect(await screen.findByText('loaded')).toBeTruthy();
  });

  it('reloads the page when its file has gone, after a release, and keeps the loading state while it does', async () => {
    const reload = vi.fn();
    const Page = lazyWithRetry(() => Promise.reject(new TypeError(CHUNK)), reload);
    show(<Page />);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.getByText('loading')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the error if it happens again straight after a reload, rather than reloading in a loop', async () => {
    const reload = vi.fn();
    sessionStorage.setItem('showrunner_reloaded_for_update', String(Date.now()));
    const Page = lazyWithRetry(() => Promise.reject(new TypeError(CHUNK)), reload);
    show(<Page />);
    expect((await screen.findByRole('alert')).textContent).toContain('Failed to fetch dynamically imported module');
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload for an ordinary error in the page', async () => {
    const reload = vi.fn();
    const Page = lazyWithRetry(() => Promise.reject(new Error('the page blew up')), reload);
    show(<Page />);
    expect((await screen.findByRole('alert')).textContent).toBe('the page blew up');
    expect(reload).not.toHaveBeenCalled();
  });
});

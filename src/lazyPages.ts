import { lazy as reactLazy, type ComponentType } from 'react';

type Loader<P> = () => Promise<{ default: ComponentType<P> }>;

// What a finished test needs comes first: it is the likeliest next screen.
const loaders: (() => Promise<unknown>)[] = [
  () => import('./components/ResultsView'),
  () => import('./components/WpmChart'),
  () => import('./components/GuestSpotlight'),
];

/** React.lazy for a route, which prefetchPages() also downloads ahead of the click. */
export function lazy<P>(load: Loader<P>) {
  loaders.push(load);
  return reactLazy(load);
}

const pause = (ms: number) => new Promise<unknown>((r) => setTimeout(r, ms));
// Safari has no requestIdleCallback
const idle = () => ('requestIdleCallback' in window ? new Promise<unknown>((r) => requestIdleCallback(r)) : pause(100));

/** Loads every other page one by one while the browser is idle, never during a test, so opening one needs no network. */
export async function prefetchPages() {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  for (const load of loaders) {
    while ('typing' in document.documentElement.dataset) await pause(500);
    await idle();
    await load().catch(() => {}); // offline or a new deploy: the page loads (or reports the failure) when it is opened
  }
}

import { createStore, useStore } from './store';

interface Toast {
  id: number;
  title: string;
  body?: string;
  /** set for achievement unlocks, which get their own card */
  achievementId?: string;
}

const toasts = createStore<Toast[]>([]);
let next = 1;

export function pushToast(title: string, body?: string, ms = 4000, achievementId?: string) {
  const id = next++;
  toasts.set((all) => [...all, { id, title, body, achievementId }]);
  setTimeout(() => toasts.set((all) => all.filter((t) => t.id !== id)), ms);
}

export const useToasts = () => useStore(toasts);

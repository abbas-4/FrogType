import { useEffect, type RefObject } from 'react';

/** While open, Escape (`byKey` true) or a press outside every `inside` element dismisses a menu or panel. */
export function useDismiss(open: boolean, dismiss: (byKey: boolean) => void, ...inside: RefObject<HTMLElement | null>[]) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss(true);
    };
    const onPointer = (e: PointerEvent) => {
      if (!inside.some((ref) => ref.current?.contains(e.target as Node))) dismiss(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  });
}

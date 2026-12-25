import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { finalStats } from '../engine/core';
import { useTypingTest, type WordSource } from '../hooks/useTypingTest';
import { useSettings } from '../state/store';
import { playKey } from '../services/sound';
import { uuid } from '../domain/id';
import type { RecordOutcome } from '../domain/recordResult';
import type { TestResult } from '../types';
import { Word } from './Word';
import { LessonKeyboard } from './OnScreenKeyboard';
import { nextTarget } from '../domain/keyboard';

const ResultsView = lazy(() => import('./ResultsView'));

export interface ResultMeta {
  mode: TestResult['mode'];
  mode2: number;
  lessonId?: string;
  dailyDate?: string;
}

interface Props {
  source: WordSource;
  sourceKey: string;
  meta: ResultMeta;
  onComplete: (r: TestResult) => RecordOutcome | null;
  /** extra content on the results screen (lesson / daily verdicts) */
  resultExtra?: (r: TestResult) => ReactNode;
  /** shown with the results screen and removed with it (restart, next test, new source) */
  resultOverlay?: (r: TestResult) => ReactNode;
  /** results "Next" action; defaults to a fresh test from the same source */
  onNext?: () => void;
  /** chrome centred above the words (e.g. language picker); hidden while typing */
  toolbar?: ReactNode;
  /** on-screen keyboard with finger guidance below the words (lessons) */
  keyboard?: boolean;
  /** test page: words run from under the logo's "g" to the same margin on the right, at a larger size, key hints sit at the bottom of the page, and only the timer shows while typing */
  wide?: boolean;
}

const fontStacks = {
  mono: 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace',
  sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
};

export function TypingTest({ source, sourceKey, meta, onComplete, resultExtra, resultOverlay, onNext, toolbar, keyboard = false, wide = false }: Props) {
  const settings = useSettings();
  const showLive = settings.showLiveWpm && !wide;
  const t = useTypingTest(source, sourceKey, showLive);
  const { state, live, running, finished, challengeId, consumeChallenge } = t;
  const inputRef = useRef<HTMLInputElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [stored, setResult] = useState<{ key: string; r: TestResult; outcome: RecordOutcome | null } | null>(null);
  // A result belongs to the source it was produced from; switching source drops it, so switching back starts a fresh test.
  if (stored && stored.key !== sourceKey) setResult(null);
  const result = stored?.key === sourceKey ? stored : null;
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  });
  // Frog Cursor counts toward its secret only when it stays on from the first key to the last.
  const frogAllTest = useRef(false);
  useEffect(() => {
    if (running) frogAllTest.current = settingsRef.current.frogCursor;
  }, [running]);
  useEffect(() => {
    if (!settings.frogCursor) frogAllTest.current = false;
  }, [settings.frogCursor]);

  const focus = useCallback(() => inputRef.current?.focus({ preventScroll: true }), []);

  const restart = useCallback(
    (repeat = false) => {
      setResult(null);
      setNotice(null);
      t.restart(repeat);
      requestAnimationFrame(focus);
    },
    [t, focus],
  );

  useEffect(() => focus(), [focus]);

  // Words re-wrap when the window changes size: render again so the layout effect below moves the caret with them.
  const [, setResized] = useState(0);
  useEffect(() => {
    const onResize = () => setResized((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Focus mode: while typing, `.focus-hide` chrome (nav, mode bar, hints) fades out; Esc/blur, finish, restart or unmount bring it back.
  const focusMode = running && focused;
  useEffect(() => {
    if (!focusMode) return;
    document.documentElement.dataset.typing = '';
    return () => {
      delete document.documentElement.dataset.typing;
    };
  }, [focusMode]);

  // Build the result exactly once per finished test.
  const doneFor = useRef<number | null>(null);
  useEffect(() => {
    if (!finished || state.startedAt === null || doneFor.current === state.startedAt) return;
    doneFor.current = state.startedAt;
    const f = finalStats(state);
    const s = settingsRef.current;
    const r: TestResult = {
      id: uuid(),
      createdAt: new Date().toISOString(),
      ...meta,
      wpm: f.wpm,
      raw: f.raw,
      accuracy: f.accuracy,
      consistency: f.consistency,
      chars: f.chars,
      durationMs: Math.round(f.durationMs),
      wordsTyped: f.wordsTyped,
      language: s.language,
      punctuation: s.punctuation,
      numbers: s.numbers,
      difficulty: s.difficulty,
      samples: state.samples,
      charStats: state.charStats,
      bigramErrors: state.bigramErrors,
      valid: f.valid,
      invalidReason: f.invalidReason,
      ...(challengeId && f.valid ? { challengeId, keylog: state.keylog } : {}),
      ...(frogAllTest.current && s.frogCursor ? { frogCursor: true } : {}),
    };
    if (r.challengeId) consumeChallenge();
    setResult({ key: sourceKey, r, outcome: onComplete(r) });
  }, [finished, state, meta, onComplete, sourceKey, challengeId, consumeChallenge]);

  // Hidden tab during a run would corrupt timing; reset instead of recording a misleading result.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && running) {
        t.restart(true);
        setNotice('Test reset because the tab was hidden.');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [running, t]);

  // Typing anywhere on the page (outside form fields) focuses the test.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (result) return;
      const el = document.activeElement;
      const inField = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement | null)?.isContentEditable;
      if (inField || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      if ((el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement) && e.key === ' ') return;
      e.preventDefault();
      focus();
      if (e.key === ' ') t.space();
      else t.type(e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus, t, result]);

  const handleChar = (ch: string) => {
    const word = state.words[state.wordIndex] ?? '';
    const input = state.inputs[state.wordIndex] ?? '';
    playKey(settings.sound, state.limit.kind !== 'zen' && ch !== word[input.length]);
    t.type(ch);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      restart(false);
      return;
    }
    if (e.key === 'Enter' && e.shiftKey && state.limit.kind === 'zen') {
      e.preventDefault();
      t.finish();
      return;
    }
    if (e.key === 'Escape') {
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      t.backspace(e.ctrlKey || e.altKey || e.metaKey);
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      if ((state.inputs[state.wordIndex] ?? '').length) playKey(settings.sound, false);
      t.space();
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      handleChar(e.key);
    }
  };

  // shortcut: mobile/IME input arrives here via the input event; backspace on some Android keyboards is not detected.
  const onInput = (e: React.FormEvent<HTMLInputElement>) => {
    const v = e.currentTarget.value;
    // A dead key (´ then a) shows its accent first: wait for the letter, or for the end of the composition.
    if ((e.nativeEvent as InputEvent).isComposing && /^[´`^¨~ˆ˜]$/.test(v)) return;
    e.currentTarget.value = '';
    for (const ch of v) {
      if (ch === ' ') t.space();
      else handleChar(ch);
    }
  };

  // Caret + line scrolling: direct DOM writes after layout, no extra React renders.
  useLayoutEffect(() => {
    const container = wordsRef.current;
    const caret = caretRef.current;
    if (!container || !caret) return;
    const active = container.querySelector<HTMLElement>('[data-active]');
    if (!active) return;
    const lineH = active.offsetHeight;
    const shift = Math.max(0, active.offsetTop - lineH);
    container.style.transform = `translateY(${-shift}px)`;
    const idx = (state.inputs[state.wordIndex] ?? '').length;
    const letters = active.children;
    // Letter offsets are relative to the positioned container (same frame as the word), not to the word.
    let left: number;
    let width: number;
    const cur = letters[idx] as HTMLElement | undefined;
    if (cur) {
      left = cur.offsetLeft;
      width = cur.offsetWidth;
    } else {
      const last = letters[letters.length - 1] as HTMLElement | undefined;
      left = last ? last.offsetLeft + last.offsetWidth : active.offsetLeft;
      width = last?.offsetWidth ?? 0;
    }
    const to = `translate(${left}px, ${active.offsetTop - shift}px)`;
    // Frog Cursor: its tongue blinks like an editor caret, solid again on every move (this effect also runs on timer renders)
    if (settings.frogCursor && caret.style.transform !== to) caret.getAnimations?.({ subtree: true }).forEach((a) => (a.currentTime = 0));
    caret.style.transform = to;
    caret.style.height = `${lineH}px`;
    // the frog is drawn around the insertion point (CSS), so its box has no width
    caret.style.width = settings.frogCursor ? '0px' : settings.caretStyle === 'block' || settings.caretStyle === 'underline' ? `${width || lineH * 0.5}px` : '2px';
  });

  if (result) {
    return (
      <Suspense fallback={<div className="h-96" />}>
        <ResultsView result={result.r} outcome={result.outcome} onRestart={() => restart(true)} onNext={onNext ?? (() => restart(false))} extra={resultExtra?.(result.r)} />
        {resultOverlay?.(result.r)}
      </Suspense>
    );
  }

  const remaining = state.limit.kind === 'time' ? Math.max(0, Math.ceil(state.limit.seconds - live.elapsedMs / 1000)) : null;
  const progressLabel =
    state.limit.kind === 'time'
      ? String(running ? remaining : state.limit.seconds)
      : state.limit.kind === 'zen'
        ? String(state.wordIndex)
        : `${Math.min(state.wordIndex, state.words.length)}/${state.words.length}`;

  const caretClass = settings.frogCursor
    ? 'caret-frog'
    : {
        line: 'rounded-sm bg-brand',
        block: 'rounded-sm bg-brand/30',
        underline: 'rounded-sm border-b-2 border-brand',
        off: 'hidden',
      }[settings.caretStyle];

  return (
    // Centred block with left-aligned text flow inside (Monkeytype-style), capped so lines stay readable on wide screens.
    // `wide` instead starts under the logo's "g" (60px in at its lg size), with the same margin on the right.
    <div data-wide={wide || undefined} className={wide ? 'flex w-full flex-1 flex-col md:mt-[max(0px,18vh-111px)] lg:px-15' : 'mx-auto w-full max-w-6xl'}>
      <div className={`relative ${wide ? 'mb-3 md:mb-5' : 'mb-3'} flex h-8 items-end gap-6 text-xl tabular-nums text-brand`} aria-live="off">
        {toolbar && <div className="focus-hide absolute bottom-0 left-1/2 z-10 -translate-x-1/2 text-base">{toolbar}</div>}
        <span data-testid="progress">{progressLabel}</span>
        {showLive && running && (
          <>
            <span className="text-sub" data-testid="live-wpm">{Math.round(live.wpm)} wpm</span>
            <span className="text-sub">{Math.floor(live.accuracy)}%</span>
          </>
        )}
      </div>

      <div
        className="relative cursor-text"
        onClick={focus}
        style={{ fontFamily: fontStacks[settings.fontFamily], fontSize: `min(${settings.fontSize * (wide ? 8 / 7 : 1)}rem, 6.5vw)` /* wide: the default 28px becomes 32px */, lineHeight: 1.6 }}
      >
        <input
          ref={inputRef}
          data-testid="typing-input"
          aria-label="Typing input. Start typing to begin the test."
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="absolute h-px w-px opacity-0"
          onKeyDown={onKeyDown}
          onInput={onInput}
          onCompositionEnd={onInput}
          onPaste={(e) => e.preventDefault()}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {/* the frog's head is centred on the insertion point: let it overhang the sides at a line's first and last letter */}
        <div className={`relative ${settings.frogCursor ? '[overflow-x:visible] [overflow-y:clip]' : 'overflow-hidden'}`} style={{ height: '4.8em' }}>
          <div ref={caretRef} aria-hidden="true" className={`caret absolute top-0 left-0 ${caretClass} ${running ? '' : 'caret-idle'} ${focused ? '' : 'opacity-0'}`}>
            {settings.frogCursor && (
              <>
                <span className="frog-head">
                  <img src="/brand/frogtype-cursor.svg" alt="" />
                </span>
                <span className="frog-tongue bg-tongue" />
              </>
            )}
          </div>
          {/* wide: a line's last word may drop its trailing gap past the edge, so lines reach the right margin */}
          <div ref={wordsRef} className={`words flex flex-wrap select-none ${wide ? '-mr-[0.6em]' : ''}`} data-testid="words">
            {state.words.map((w, i) => (
              <Word key={i} word={w} input={state.inputs[i] ?? ''} active={i === state.wordIndex} committed={i < state.wordIndex} />
            ))}
          </div>
        </div>
        {!focused && (
          <button
            type="button"
            onClick={focus}
            className="absolute inset-0 flex items-center justify-center rounded-lg bg-bg/70 text-base text-sub backdrop-blur-[2px]"
          >
            Click here or press any key to focus
          </button>
        )}
      </div>

      {keyboard && <LessonKeyboard target={nextTarget(state.words, state.inputs, state.wordIndex)} />}

      <div className={`mt-8 flex flex-col items-center gap-3 ${wide ? 'flex-1' : ''}`}>
        <button
          type="button"
          onClick={() => restart(false)}
          aria-label="Restart test"
          className="focus-hide rounded-lg p-3 text-sub hover:text-text"
        >
          <RotateCcw size={20} />
        </button>
        {notice && <p role="status" className="text-sm text-error">{notice}</p>}
        <p className="focus-hide mt-auto text-xs text-sub">
          {state.limit.kind === 'zen' && (
            <>
              <kbd className="rounded bg-surface px-1.5 py-0.5">shift + enter</kbd> finish ·{' '}
            </>
          )}
          <kbd className="rounded bg-surface px-1.5 py-0.5">tab</kbd> restart · <kbd className="rounded bg-surface px-1.5 py-0.5">esc</kbd> leave typing area ·{' '}
          <kbd className="rounded bg-surface px-1.5 py-0.5">ctrl/alt + backspace</kbd> delete word
        </p>
      </div>
    </div>
  );
}

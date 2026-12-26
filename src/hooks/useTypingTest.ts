import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { engineReducer, initEngine, liveStats, type Limit, type LiveStats } from '../engine/core';
import { generateWords, type WordOptions } from '../engine/words';
import { randomSeed, createRng } from '../engine/random';

export type WordSource =
  | {
      kind: 'generated';
      options: WordOptions;
      limit: Limit;
      count: number;
      /** ranked tests: fetch a server-issued passage; when it arrives before the first keystroke it replaces the local words */
      challenge?: () => Promise<{ id: string; words: string[] } | null>;
    }
  /** editable: Backspace can step back over any space (lessons) */
  | { kind: 'fixed'; words: string[]; editable?: boolean }
  | { kind: 'zen' };

const BATCH = 60;
/** The server accepts a challenge for the test's length plus 15 minutes: replace an unused one before that, or the test silently can't rank. */
const CHALLENGE_REFRESH_MS = 14 * 60_000;

function initialWords(src: WordSource, rng: () => number): { words: string[]; limit: Limit } {
  if (src.kind === 'zen') return { words: [''], limit: { kind: 'zen' } };
  if (src.kind === 'fixed') return { words: src.words, limit: { kind: 'words', editable: src.editable } };
  const n = src.limit.kind === 'time' ? BATCH : src.count;
  return { words: generateWords(n, src.options, rng), limit: src.limit };
}

/**
 * Owns one typing test. `sourceKey` must change whenever the source changes (mode, options, text).
 * Timing uses performance.now(); the timer starts on the first keystroke.
 */
export function useTypingTest(source: WordSource, sourceKey: string, showLive: boolean) {
  const rngRef = useRef(createRng(randomSeed()));
  const sourceRef = useRef(source);
  const [state, dispatch] = useReducer(engineReducer, source, (src) => {
    const { words, limit } = initialWords(src, createRng(randomSeed()));
    return initEngine(words, limit);
  });
  const [tickLive, setLive] = useState<LiveStats>({ wpm: 0, accuracy: 100, elapsedMs: 0 });
  const live = useMemo(() => (state.finishedAt !== null ? liveStats(state, state.finishedAt) : tickLive), [state, tickLive]);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
    sourceRef.current = source;
  });

  // FT-01: the engine state carries the id of the server challenge whose words are on screen.
  const challengeReq = useRef(0);
  const challengeUsed = useRef(false);
  const requestChallenge = useCallback(() => {
    const req = ++challengeReq.current;
    challengeUsed.current = false;
    const src = sourceRef.current;
    if (src.kind !== 'generated' || !src.challenge) return;
    src.challenge().then(
      (c) => {
        // too late once typing started: that test stays unranked
        if (!c || req !== challengeReq.current || stateRef.current.startedAt !== null) return;
        dispatch({ type: 'reset', words: c.words, limit: stateRef.current.limit, challengeId: c.id });
      },
      () => {},
    );
  }, []);
  const waiting = state.challengeId !== null && state.startedAt === null;
  useEffect(() => {
    if (!waiting) return;
    const id = window.setTimeout(requestChallenge, CHALLENGE_REFRESH_MS);
    return () => window.clearTimeout(id);
  }, [waiting, state.challengeId, requestChallenge]);
  /** A challenge is single-use: call once its result has been recorded. */
  const consumeChallenge = useCallback(() => {
    challengeUsed.current = true;
  }, []);

  const restart = useCallback((repeat = false) => {
    const src = sourceRef.current;
    if (repeat) {
      const s = stateRef.current;
      // repeating a submitted passage is practice, not a ranked attempt
      dispatch({ type: 'reset', words: s.words, limit: s.limit, challengeId: challengeUsed.current ? null : s.challengeId });
    } else {
      rngRef.current = createRng(randomSeed());
      const { words, limit } = initialWords(src, rngRef.current);
      dispatch({ type: 'reset', words, limit });
      requestChallenge();
    }
    setLive({ wpm: 0, accuracy: 100, elapsedMs: 0 });
  }, [requestChallenge]);

  // New source -> new test. Ranking becoming available for the same source (the session was restored after load) only
  // asks for a challenge, so a test already being typed is never wiped.
  const rankable = source.kind === 'generated' && source.challenge !== undefined;
  const lastKey = useRef(sourceKey);
  useEffect(() => {
    if (lastKey.current === sourceKey) return requestChallenge();
    lastKey.current = sourceKey;
    restart(false);
  }, [sourceKey, rankable, restart, requestChallenge]);

  const running = state.startedAt !== null && state.finishedAt === null;

  // Timer: 100ms poll for sampling/timeout. `live` re-renders the test, so it moves only as often as what is on screen:
  // every 200ms while wpm is shown, otherwise once a second for the countdown.
  useEffect(() => {
    if (!running) return;
    let n = 0;
    let shownSecond = -1;
    const id = window.setInterval(() => {
      const now = performance.now();
      dispatch({ type: 'tick', now });
      const second = Math.floor((now - stateRef.current.startedAt!) / 1000);
      if (showLive ? n++ % 2 === 0 : second !== shownSecond) {
        shownSecond = second;
        setLive(liveStats(stateRef.current, now));
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [running, showLive]);

  // Time mode: keep enough words ahead of the cursor.
  useEffect(() => {
    const src = sourceRef.current;
    if (src.kind !== 'generated' || state.limit.kind !== 'time' || state.challengeId !== null) return; // challenge passages are complete
    if (state.words.length - state.wordIndex < 40) {
      dispatch({ type: 'append', words: generateWords(BATCH, src.options, rngRef.current, state.words[state.words.length - 1]) });
    }
  }, [state.wordIndex, state.words, state.limit.kind, state.challengeId]);

  const type = useCallback((char: string) => dispatch({ type: 'char', char, now: performance.now() }), []);
  const space = useCallback(() => dispatch({ type: 'space', now: performance.now() }), []);
  const backspace = useCallback((word: boolean) => dispatch({ type: 'backspace', word, now: performance.now() }), []);
  const finish = useCallback(() => dispatch({ type: 'finish', now: performance.now() }), []);

  return { state, live, running, finished: state.finishedAt !== null, type, space, backspace, finish, restart, challengeId: state.challengeId, consumeChallenge };
}

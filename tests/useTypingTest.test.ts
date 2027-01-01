import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTypingTest, type WordSource } from '../src/hooks/useTypingTest';

const source = (challenge?: () => Promise<{ id: string; words: string[] }>): WordSource => ({
  kind: 'generated',
  options: { language: 'english', difficulty: 'normal', punctuation: false, numbers: false },
  limit: { kind: 'time', seconds: 60 },
  count: 60,
  challenge,
});
const issue = (id: string) => vi.fn(async () => ({ id, words: ['ranked', id] }));
const setup = (first: WordSource) => renderHook(({ s }) => useTypingTest(s, 'same-key', false), { initialProps: { s: first } });

describe('ranked challenges', () => {
  afterEach(() => vi.useRealTimers());

  it('a session restored after load brings a challenge, but never wipes a test already being typed', async () => {
    const idle = setup(source());
    await act(async () => idle.rerender({ s: source(issue('a')) }));
    expect(idle.result.current.state.challengeId).toBe('a');

    const typing = setup(source());
    act(() => typing.result.current.type('x'));
    await act(async () => typing.rerender({ s: source(issue('b')) }));
    expect(typing.result.current.state.inputs[0]).toBe('x');
    expect(typing.result.current.state.challengeId).toBeNull();
  });

  it('replaces a challenge left unused before the server stops accepting it', async () => {
    vi.useFakeTimers();
    let n = 0;
    const challenge = vi.fn(async () => ({ id: `c${++n}`, words: ['ranked'] }));
    setup(source(challenge));
    await act(async () => {}); // the first challenge arrives
    await act(async () => vi.advanceTimersByTimeAsync(13 * 60_000));
    expect(challenge).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(2 * 60_000));
    expect(challenge).toHaveBeenCalledTimes(2);
    await act(async () => vi.advanceTimersByTimeAsync(14 * 60_000));
    expect(challenge).toHaveBeenCalledTimes(3);
  });
});

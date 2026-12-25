import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { TypingTest } from '../src/components/TypingTest';
import { saveResult } from '../src/services/results';
import { defaultSettings, loadProgress } from '../src/persistence/storage';
import { progressStore, settingsStore, updateSettings } from '../src/state/store';
import type { TestResult } from '../src/types';

function setup(words: string[]) {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <TypingTest source={{ kind: 'fixed', words }} sourceKey="t" meta={{ mode: 'custom', mode2: words.length }} onComplete={(r) => saveResult(r)} />
    </MemoryRouter>,
  );
  return user;
}

describe('<TypingTest>', () => {
  it('renders the passage as text and highlights correct and incorrect letters', async () => {
    const user = setup(['frog', 'type']);
    const words = screen.getByTestId('words');
    expect(words).toHaveTextContent('frogtype');
    await user.type(screen.getByTestId('typing-input'), 'fx');
    const letters = within(words).getAllByText(/./, { selector: 'span span' });
    expect(letters[0]).toHaveClass('text-text');
    expect(letters[1]).toHaveClass('text-error');
  });

  it('shows results when the passage is finished', async () => {
    const user = setup(['ab', 'cd']);
    await user.type(screen.getByTestId('typing-input'), 'ab cd');
    expect(await screen.findByTestId('results')).toBeInTheDocument();
    expect(screen.getByTestId('result-acc')).toHaveTextContent('100%');
  });

  it('restarts with Tab and clears typed input', async () => {
    const user = setup(['ab', 'cd']);
    const input = screen.getByTestId('typing-input');
    await user.type(input, 'ax');
    await user.keyboard('{Tab}');
    const letters = within(screen.getByTestId('words')).getAllByText(/./, { selector: 'span span' });
    expect(letters.every((l) => l.classList.contains('text-sub'))).toBe(true);
  });

  it('enters focus mode while typing and leaves it on Esc, restart and finish', async () => {
    const user = setup(['ab', 'cd']);
    const input = screen.getByTestId('typing-input');
    const typing = () => 'typing' in document.documentElement.dataset;
    expect(typing()).toBe(false);
    await user.type(input, 'a');
    expect(typing()).toBe(true);
    await user.keyboard('{Escape}');
    expect(typing()).toBe(false);
    await user.type(input, 'b');
    expect(typing()).toBe(true);
    await user.keyboard('{Tab}');
    expect(typing()).toBe(false);
    await user.type(input, 'ab cd');
    await screen.findByTestId('results');
    expect(typing()).toBe(false);
  });

  it('never renders typed text as HTML', async () => {
    const user = setup(['<b>x</b>']);
    await user.type(screen.getByTestId('typing-input'), '<b>');
    expect(document.querySelector('[data-testid="words"] b')).toBeNull();
  });
});

describe('<TypingTest> input and source changes', () => {
  const ui = (sourceKey: string) => (
    <MemoryRouter>
      <TypingTest source={{ kind: 'fixed', words: ['ab', 'é'] }} sourceKey={sourceKey} meta={{ mode: 'custom', mode2: 2 }} onComplete={() => null} />
    </MemoryRouter>
  );

  it('switching away from a finished test and back starts fresh instead of showing the old result', async () => {
    const { rerender } = render(ui('time-30'));
    await userEvent.type(screen.getByTestId('typing-input'), 'ab é');
    await screen.findByTestId('results');
    rerender(ui('time-60'));
    rerender(ui('time-30'));
    expect(screen.queryByTestId('results')).toBeNull();
    expect(screen.getByTestId('progress')).toHaveTextContent('0/2');
  });

  it('a dead key waits for its letter, and pasted text types nothing', async () => {
    render(ui('t'));
    const input = screen.getByTestId<HTMLInputElement>('typing-input');
    await userEvent.type(input, 'ab ');
    fireEvent.input(input, { target: { value: '´' }, isComposing: true });
    expect(screen.queryByTestId('results')).toBeNull();
    expect(document.querySelector('[data-active] .text-error')).toBeNull();
    await userEvent.paste('é');
    expect(screen.queryByTestId('results')).toBeNull();
    fireEvent.input(input, { target: { value: 'é' }, isComposing: true });
    expect(await screen.findByTestId('results')).toBeInTheDocument();
  });
});

describe('<TypingTest> results screen', { timeout: 20_000 }, () => {
  afterEach(() => vi.restoreAllMocks());

  // A below-50% run at a human pace: 8x test clock makes the 30ms typing delay read as ~240ms per key.
  async function finishBadly() {
    progressStore.set(loadProgress(null));
    const start = Date.now();
    vi.spyOn(performance, 'now').mockImplementation(() => (Date.now() - start) * 8);
    const user = userEvent.setup({ delay: 30 });
    render(
      <MemoryRouter>
        <TypingTest source={{ kind: 'fixed', words: ['abc', 'def', 'ghi', 'jkl'] }} sourceKey="t" meta={{ mode: 'custom', mode2: 4 }} onComplete={(r) => saveResult(r)} />
      </MemoryRouter>,
    );
    await user.type(screen.getByTestId('typing-input'), 'xyz xyz xyz xyz ');
    await screen.findByTestId('results');
    return user;
  }

  it('shows full results for a test below 50% accuracy and saves it to history', async () => {
    await finishBadly();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Invalid test|Accuracy below/)).toBeNull();
    expect(Number.parseInt(screen.getByTestId('result-acc').textContent!)).toBeLessThan(50);
    for (const label of ['wpm', 'acc', 'raw', 'consistency', 'characters', 'time', 'words']) expect(screen.getByText(label)).toBeInTheDocument();
    const history = progressStore.get().history;
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ valid: true });
    expect(history[0]!.accuracy).toBeLessThan(50);
  });

  it('stray keys after finishing never restart; Tab then Enter does', async () => {
    const user = await finishBadly();
    expect(document.activeElement?.tagName).not.toBe('BUTTON');
    await user.keyboard('typing on {Enter} {Enter}x');
    expect(screen.getByTestId('results')).toBeInTheDocument();
    expect(screen.queryByTestId('typing-input')).toBeNull();

    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'Restart test' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByTestId('results')).toBeNull();
    expect(screen.getByTestId('progress')).toHaveTextContent('0/4');
    expect(progressStore.get().history).toHaveLength(1);
  });
});

describe('<TypingTest> Frog Cursor', () => {
  afterEach(() => settingsStore.set(defaultSettings));

  function run() {
    const done: TestResult[] = [];
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TypingTest source={{ kind: 'fixed', words: ['ab', 'cd'] }} sourceKey="t" meta={{ mode: 'custom', mode2: 2 }} onComplete={(r) => (done.push(r), null)} />
      </MemoryRouter>,
    );
    const caret = () => document.querySelector('.caret')!;
    return { user, done, caret, input: screen.getByTestId('typing-input') };
  }

  it('is off by default: the regular caret, and results carry no frog flag', async () => {
    expect(defaultSettings.frogCursor).toBe(false);
    const { user, done, caret, input } = run();
    expect(caret()).not.toHaveClass('caret-frog');
    expect(caret().querySelector('img')).toBeNull();
    await user.type(input, 'ab cd');
    expect(done[0]!.frogCursor).toBeUndefined();
  });

  it('on: the frog (head above the line, tongue as the caret) replaces the caret and the result is flagged', async () => {
    updateSettings({ frogCursor: true });
    const { user, done, caret, input } = run();
    expect(caret()).toHaveClass('caret-frog', 'caret-idle');
    expect(caret().querySelector('.frog-head img')).toHaveAttribute('src', '/brand/frogtype-cursor.svg');
    expect(caret().querySelector('.frog-tongue')).toHaveClass('bg-tongue');
    expect((caret() as HTMLElement).style.width).toBe('0px');
    await user.type(input, 'a');
    expect(caret()).not.toHaveClass('caret-idle');
    await user.type(input, 'b cd');
    expect(done[0]!.frogCursor).toBe(true);
  });

  it('turning it off returns the regular caret', () => {
    updateSettings({ frogCursor: true, caretStyle: 'block' });
    const { caret } = run();
    act(() => updateSettings({ frogCursor: false }));
    expect(caret()).not.toHaveClass('caret-frog');
    expect(caret()).toHaveClass('bg-brand/30');
    expect(caret().querySelector('img')).toBeNull();
  });

  it('only counts when on from the first key to the last', async () => {
    updateSettings({ frogCursor: true });
    const { user, done, input } = run();
    await user.type(input, 'a');
    act(() => updateSettings({ frogCursor: false }));
    act(() => updateSettings({ frogCursor: true }));
    await user.type(input, 'b cd');
    expect(done[0]!.frogCursor).toBeUndefined();
  });

  it('turned on mid-test does not count either', async () => {
    const { user, done, input } = run();
    await user.type(input, 'a');
    act(() => updateSettings({ frogCursor: true }));
    await user.type(input, 'b cd');
    expect(done[0]!.frogCursor).toBeUndefined();
  });
});

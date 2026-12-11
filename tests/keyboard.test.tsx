import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LessonPlayerPage from '../src/pages/LessonPlayerPage';
import { describeTarget, fingerName, keyForChar, nextTarget, ROWS, type Finger } from '../src/domain/keyboard';
import { lessons } from '../src/domain/lessons';
import { defaultSettings, loadSettings, sanitizeSettings, SETTINGS_KEY } from '../src/persistence/storage';
import { settingsStore } from '../src/state/store';

const fingerOf = (ch: string) => keyForChar(ch)?.key.finger;

describe('keyboard layout', () => {
  it('assigns letters to the standard touch-typing fingers', () => {
    const spec: Record<Finger, string> = { lp: 'qaz', lr: 'wsx', lm: 'edc', li: 'rfvtgb', ri: 'yhnujm', rm: 'ik,', rr: 'ol.', rp: 'p;/[]\'', th: ' ' };
    for (const [finger, chars] of Object.entries(spec)) {
      for (const ch of chars) expect(fingerOf(ch), ch).toBe(finger);
    }
  });

  it('types every printable ASCII character, each from one key', () => {
    for (let c = 32; c <= 126; c++) {
      const ch = String.fromCharCode(c);
      expect(keyForChar(ch), JSON.stringify(ch)).toBeDefined();
    }
    const typed = ROWS.flat().flatMap((k) => [k.base, k.shift].filter(Boolean));
    expect(new Set(typed).size).toBe(typed.length);
  });

  it('maps digits and symbols to their key plus Shift', () => {
    expect(keyForChar('7')).toMatchObject({ key: { code: 'Digit7', finger: 'ri' }, shift: false });
    expect(keyForChar('&')).toMatchObject({ key: { code: 'Digit7' }, shift: true });
    expect(keyForChar('?')).toMatchObject({ key: { code: 'Slash', finger: 'rp' }, shift: true });
    expect(keyForChar('~')).toMatchObject({ key: { code: 'Backquote', finger: 'lp' }, shift: true });
    expect(keyForChar('"')).toMatchObject({ key: { code: 'Quote' }, shift: true });
  });
});

describe('next key', () => {
  const words = ['Hall', 'a!', 'ok'];

  it('uses the opposite Shift for capitals and shifted symbols', () => {
    const H = nextTarget(words, [''], 0)!;
    expect(H).toMatchObject({ char: 'H', key: { code: 'KeyH' }, shift: { code: 'ShiftLeft', finger: 'lp' } });
    expect(describeTarget(H)).toBe('Capital H: right index finger + left Shift (left pinky)');
    const bang = nextTarget(words, ['Hall', 'a'], 1)!;
    expect(bang).toMatchObject({ char: '!', key: { code: 'Digit1' }, shift: { code: 'ShiftRight' } });
    expect(nextTarget(['a'], [''], 0)!.shift).toBeNull();
  });

  it('follows repeated letters one press at a time', () => {
    expect(nextTarget(words, ['Hal'], 0)!.char).toBe('l');
    expect(nextTarget(words, ['Hall'], 0)!).toMatchObject({ char: ' ', key: { code: 'Space', finger: 'th' } });
  });

  it('asks for Backspace after a wrong character, then resumes', () => {
    expect(nextTarget(words, ['Hx'], 0)).toMatchObject({ char: 'Backspace', key: { code: 'Backspace' } });
    expect(nextTarget(words, ['Hallo'], 0)!.char).toBe('Backspace');
    expect(nextTarget(words, ['H'], 0)!.char).toBe('a');
  });

  it('ends with the last character: no space after the final word', () => {
    expect(nextTarget(words, ['Hall', 'a!', 'ok'], 2)).toBeNull();
    expect(nextTarget(words, ['Hall', 'a!', 'ok'], 3)).toBeNull();
  });

  it('guides every keystroke of all lessons', () => {
    expect(lessons.length).toBe(104);
    for (const l of lessons) {
      const ws = l.text.split(' ');
      ws.forEach((w, i) => {
        for (let j = 0; j <= w.length; j++) {
          const t = nextTarget(ws, [...ws.slice(0, i), w.slice(0, j)], i);
          if (j === w.length && i === ws.length - 1) expect(t).toBeNull();
          else expect(t?.char, `${l.id} "${w}" @${j}`).toBe(j < w.length ? w[j] : ' ');
          if (t) expect(fingerName(t.key.finger)).toBeTruthy();
        }
      });
    }
  });
});

describe('keyboard settings', () => {
  it('defaults on, and survives storage with bad values replaced', () => {
    expect(defaultSettings).toMatchObject({ keyboard: 'full', fingerGuide: true });
    expect(sanitizeSettings({ keyboard: 'compact', fingerGuide: false })).toMatchObject({ keyboard: 'compact', fingerGuide: false });
    expect(sanitizeSettings({ keyboard: 'huge', fingerGuide: 'yes' })).toMatchObject({ keyboard: 'full', fingerGuide: true });
  });
});

describe('lesson keyboard', { timeout: 20_000 }, () => {
  const lit = () => document.querySelector('[data-state="target"], [data-state="fix"]')?.getAttribute('data-key');
  const hint = () => screen.getByTestId('key-hint').textContent;

  beforeEach(() => {
    settingsStore.set(defaultSettings);
    const start = Date.now();
    vi.spyOn(performance, 'now').mockImplementation(() => (Date.now() - start) * 8);
  });
  afterEach(() => vi.restoreAllMocks());

  function setup(id: string) {
    const user = userEvent.setup({ delay: 30 });
    render(
      <MemoryRouter initialEntries={[`/lessons/${id}`]}>
        <Routes>
          <Route path="/lessons/:id" element={<LessonPlayerPage />} />
        </Routes>
      </MemoryRouter>,
    );
    return { user, input: screen.getByTestId('typing-input') };
  }

  it('follows the lesson: correct keys advance, a wrong key asks for Backspace', async () => {
    const first = lessons[0]!;
    const { user, input } = setup(first.id);
    const ch = (i: number) => first.text[i]!;
    expect(lit()).toBe(keyForChar(ch(0))!.key.code);
    expect(hint()).toContain(fingerName(fingerOf(ch(0))!));
    expect(document.querySelector('[data-finger][data-active]')?.getAttribute('data-finger')).toBe(fingerOf(ch(0)));

    await user.type(input, ch(0));
    expect(lit()).toBe(keyForChar(ch(1))!.key.code);
    expect(document.querySelector(`[data-key="${keyForChar(ch(0))!.key.code}"] [data-flash]`)?.getAttribute('data-flash')).toBe('ok');

    const wrong = ch(1) === 'q' ? 'z' : 'q';
    await user.type(input, wrong);
    expect(lit()).toBe('Backspace');
    expect(document.querySelector(`[data-key="${keyForChar(wrong)!.key.code}"] [data-flash]`)?.getAttribute('data-flash')).toBe('bad');
    expect(hint()).toMatch(/mistake/i);

    await user.type(input, '{Backspace}');
    expect(lit()).toBe(keyForChar(ch(1))!.key.code);
  });

  it('lights Shift for capitals and stays out of the way of finishing the lesson', async () => {
    const caps = lessons.find((l) => /^[A-Z]/.test(l.text))!;
    const { user, input } = setup(caps.id);
    expect(document.querySelector('[data-state="shift"]')?.getAttribute('data-key')).toMatch(/^Shift(Left|Right)$/);
    expect(hint()).toMatch(/^Capital .+ Shift/);
    await user.type(input, caps.text.replace(/[{[]/g, '$&$&'));
    expect(await screen.findByTestId('results')).toBeInTheDocument();
    expect(screen.queryByTestId('keyboard')).toBeNull();
  });

  it('can be made compact, lose the finger guide, hidden and shown again, and remembers it', async () => {
    const { user } = setup(lessons[0]!.id);
    expect(screen.getByTestId('finger-guide')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Compact' }));
    expect(loadSettings().keyboard).toBe('compact');
    expect(screen.getByRole('button', { name: 'Compact' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Finger guide' }));
    expect(screen.queryByTestId('finger-guide')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!)).toMatchObject({ fingerGuide: false });

    await user.click(screen.getByRole('button', { name: 'Hide keyboard' }));
    expect(screen.queryByTestId('keyboard')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show keyboard' }));
    expect(screen.getByTestId('keyboard')).toBeInTheDocument();
    expect(screen.getByTestId('typing-input')).toHaveFocus();
  });
});

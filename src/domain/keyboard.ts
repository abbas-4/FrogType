/** US QWERTY layout with standard touch-typing finger assignments, for the lesson keyboard. */

export type Finger = 'lp' | 'lr' | 'lm' | 'li' | 'th' | 'ri' | 'rm' | 'rr' | 'rp';

export const FINGERS: { id: Finger; name: string }[] = [
  { id: 'lp', name: 'left pinky' },
  { id: 'lr', name: 'left ring finger' },
  { id: 'lm', name: 'left middle finger' },
  { id: 'li', name: 'left index finger' },
  { id: 'th', name: 'thumb' },
  { id: 'ri', name: 'right index finger' },
  { id: 'rm', name: 'right middle finger' },
  { id: 'rr', name: 'right ring finger' },
  { id: 'rp', name: 'right pinky' },
];

export const fingerName = (f: Finger) => FINGERS.find((x) => x.id === f)!.name;
export const handOf = (f: Finger): 'left' | 'right' | null => (f === 'th' ? null : f[0] === 'l' ? 'left' : 'right');

export interface KeyDef {
  /** physical key, as KeyboardEvent.code reports it */
  code: string;
  /** character typed without Shift; empty for keys that type none (Shift, Tab ...) */
  base: string;
  /** character typed with Shift */
  shift?: string;
  /** keycap text for keys that type no character */
  label?: string;
  finger: Finger;
  /** width in key units; a row is 15 units */
  w?: number;
}

const k = (code: string, base: string, shift: string | undefined, finger: Finger, w?: number): KeyDef => ({ code, base, shift, finger, w });
const letter = (c: string, finger: Finger) => k(`Key${c.toUpperCase()}`, c, c.toUpperCase(), finger);
const named = (code: string, label: string, finger: Finger, w: number): KeyDef => ({ code, base: '', label, finger, w });

export const ROWS: KeyDef[][] = [
  [
    k('Backquote', '`', '~', 'lp'), k('Digit1', '1', '!', 'lp'), k('Digit2', '2', '@', 'lr'), k('Digit3', '3', '#', 'lm'),
    k('Digit4', '4', '$', 'li'), k('Digit5', '5', '%', 'li'), k('Digit6', '6', '^', 'ri'), k('Digit7', '7', '&', 'ri'),
    k('Digit8', '8', '*', 'rm'), k('Digit9', '9', '(', 'rr'), k('Digit0', '0', ')', 'rp'), k('Minus', '-', '_', 'rp'),
    k('Equal', '=', '+', 'rp'), named('Backspace', 'delete', 'rp', 2),
  ],
  [
    named('Tab', 'tab', 'lp', 1.5), letter('q', 'lp'), letter('w', 'lr'), letter('e', 'lm'), letter('r', 'li'), letter('t', 'li'),
    letter('y', 'ri'), letter('u', 'ri'), letter('i', 'rm'), letter('o', 'rr'), letter('p', 'rp'),
    k('BracketLeft', '[', '{', 'rp'), k('BracketRight', ']', '}', 'rp'), k('Backslash', '\\', '|', 'rp', 1.5),
  ],
  [
    named('CapsLock', 'caps', 'lp', 1.75), letter('a', 'lp'), letter('s', 'lr'), letter('d', 'lm'), letter('f', 'li'), letter('g', 'li'),
    letter('h', 'ri'), letter('j', 'ri'), letter('k', 'rm'), letter('l', 'rr'),
    k('Semicolon', ';', ':', 'rp'), k('Quote', "'", '"', 'rp'), named('Enter', 'return', 'rp', 2.25),
  ],
  [
    named('ShiftLeft', 'shift', 'lp', 2.25), letter('z', 'lp'), letter('x', 'lr'), letter('c', 'lm'), letter('v', 'li'), letter('b', 'li'),
    letter('n', 'ri'), letter('m', 'ri'), k('Comma', ',', '<', 'rm'), k('Period', '.', '>', 'rr'), k('Slash', '/', '?', 'rp'),
    named('ShiftRight', 'shift', 'rp', 2.75),
  ],
  [{ code: 'Space', base: ' ', label: 'space', finger: 'th', w: 6.25 }],
];

const ALL = ROWS.flat();
export const keyByCode = (code: string) => ALL.find((key) => key.code === code);

/** Every character the layout can type, with the key and whether Shift is needed. */
const CHARS = new Map<string, { key: KeyDef; shift: boolean }>();
for (const key of ALL) {
  if (key.base) CHARS.set(key.base, { key, shift: false });
  if (key.shift) CHARS.set(key.shift, { key, shift: true });
}
export const keyForChar = (ch: string) => CHARS.get(ch);

export interface KeyTarget {
  /** what to press: a character, ' ' for space, or 'Backspace' to clear a mistake */
  char: string;
  key: KeyDef;
  /** the Shift key held by the other hand's pinky, when the character needs it */
  shift: KeyDef | null;
}

/**
 * The next key a lesson expects, from the engine's position: the next letter of the current word, a space once the word
 * is complete, Backspace while the word holds a mistake, or null when the passage is done or the character is off-layout.
 */
export function nextTarget(words: string[], inputs: string[], wordIndex: number): KeyTarget | null {
  const word = words[wordIndex];
  if (word === undefined) return null;
  const input = inputs[wordIndex] ?? '';
  if (!word.startsWith(input)) return { char: 'Backspace', key: keyByCode('Backspace')!, shift: null };
  if (input.length === word.length && wordIndex === words.length - 1) return null;
  const char = input.length < word.length ? word[input.length]! : ' ';
  const hit = keyForChar(char);
  if (!hit) return null;
  const shift = hit.shift ? keyByCode(handOf(hit.key.finger) === 'left' ? 'ShiftRight' : 'ShiftLeft')! : null;
  return { char, key: hit.key, shift };
}

/** One line of guidance in words, so finger assignments never rely on colour alone. */
export function describeTarget(t: KeyTarget): string {
  if (t.char === 'Backspace') return 'Fix the mistake: delete with your right pinky';
  if (t.char === ' ') return 'Space: either thumb';
  const name = /[a-z]/i.test(t.char) ? t.char.toUpperCase() : t.char;
  const shift = t.shift ? ` + ${t.shift.code === 'ShiftLeft' ? 'left' : 'right'} Shift (${fingerName(t.shift.finger)})` : '';
  return `${t.shift && /[A-Z]/.test(t.char) ? `Capital ${name}` : name}: ${fingerName(t.key.finger)}${shift}`;
}

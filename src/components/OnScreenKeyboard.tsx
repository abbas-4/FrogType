import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { updateSettings, useSettings } from '../state/store';
import { describeTarget, FINGERS, handOf, keyByCode, keyForChar, ROWS, type Finger, type KeyDef, type KeyTarget } from '../domain/keyboard';

interface Props {
  target: KeyTarget | null;
  compact: boolean;
  /** finger guide, hand shading and home-key bumps */
  fingers: boolean;
}

type Tone = 'ok' | 'bad' | 'neutral';

/** Fingertip heights, so the guide reads as two hands: pinkies short, middle fingers tallest. */
const tip: Record<Finger, string> = {
  lp: 'h-2.5', lr: 'h-3.5', lm: 'h-4', li: 'h-3.5', th: 'h-2 w-6 mx-1.5', ri: 'h-3.5', rm: 'h-4', rr: 'h-3.5', rp: 'h-2.5',
};

const handShade = (f: Finger) => (handOf(f) === 'left' ? 'bg-brand/[0.07]' : handOf(f) === 'right' ? 'bg-text/[0.06]' : 'bg-surface-2/60');

/** The lesson keyboard with its settings, which can also be changed in place (they fade out while typing). */
export function LessonKeyboard({ target }: { target: KeyTarget | null }) {
  const { keyboard, fingerGuide } = useSettings();
  // Buttons keep focus on the typing input, so a click never interrupts the lesson.
  const keep = (e: MouseEvent) => e.preventDefault();
  const btn = (on: boolean) => `rounded-md px-2 py-1 transition-colors ${on ? 'text-brand' : 'text-sub hover:text-text'}`;
  return (
    <div className="mt-6">
      {keyboard !== 'off' && <OnScreenKeyboard target={target} compact={keyboard === 'compact'} fingers={fingerGuide} />}
      <div className="focus-hide mt-2 flex flex-wrap items-center justify-center gap-x-1 text-xs" aria-label="Keyboard options" role="group">
        {keyboard === 'off' ? (
          <button type="button" onMouseDown={keep} onClick={() => updateSettings({ keyboard: 'full' })} className={btn(false)}>
            Show keyboard
          </button>
        ) : (
          <>
            <button type="button" onMouseDown={keep} aria-pressed={keyboard === 'compact'} onClick={() => updateSettings({ keyboard: keyboard === 'compact' ? 'full' : 'compact' })} className={btn(keyboard === 'compact')}>
              Compact
            </button>
            <button type="button" onMouseDown={keep} aria-pressed={fingerGuide} onClick={() => updateSettings({ fingerGuide: !fingerGuide })} className={btn(fingerGuide)}>
              Finger guide
            </button>
            <button type="button" onMouseDown={keep} onClick={() => updateSettings({ keyboard: 'off' })} className={btn(false)}>
              Hide keyboard
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Lesson keyboard: the next key (and the Shift key it needs) is lit, each press flashes its key, and the finger guide
 * names the finger to use. It only listens; typing still goes through the test's own input.
 */
export function OnScreenKeyboard({ target, compact, fingers }: Props) {
  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
  });
  const [flash, setFlash] = useState<{ code: string; tone: Tone; n: number } | null>(null);

  useEffect(() => {
    let n = 0;
    // Capture phase: runs before the test handles the key, so the target is still the one this key was aimed at.
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.repeat) return;
      const key = keyByCode(e.code) ?? (e.key === 'Backspace' ? keyByCode('Backspace') : e.key.length === 1 ? keyForChar(e.key)?.key : undefined);
      if (!key || (!key.base && key.code !== 'Backspace')) return;
      const t = targetRef.current;
      const tone: Tone = e.key === 'Backspace' && t?.char !== 'Backspace' ? 'neutral' : t && e.key === t.char ? 'ok' : 'bad';
      setFlash({ code: key.code, tone, n: ++n });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const active = new Set<Finger>(target ? [target.key.finger, ...(target.shift ? [target.shift.finger] : [])] : []);

  return (
    <figure aria-label="On-screen keyboard" className={`mx-auto w-full ${compact ? 'max-w-md' : 'max-w-2xl'}`} data-testid="keyboard">
      <div aria-hidden="true" className="flex flex-col gap-1 rounded-xl bg-surface p-1.5 sm:p-2">
        {ROWS.map((row, i) => (
          <div key={i} className="flex gap-1">
            {row.length === 1 && <span style={{ flex: '4.375 1 0%' }} />}
            {row.map((def) => (
              <Key key={def.code} def={def} target={target} compact={compact} fingers={fingers} flash={flash?.code === def.code ? flash : null} />
            ))}
            {row.length === 1 && <span style={{ flex: '4.375 1 0%' }} />}
          </div>
        ))}
      </div>
      {fingers && (
        <>
          <div aria-hidden="true" className="mt-3 flex items-end justify-center gap-1" data-testid="finger-guide">
            {FINGERS.map((f) => (
              <span
                key={f.id}
                data-finger={f.id}
                data-active={active.has(f.id) || undefined}
                className={`w-3 rounded-t-full transition-colors duration-100 sm:w-4 ${tip[f.id]} ${active.has(f.id) ? 'bg-brand' : handShade(f.id)}`}
              />
            ))}
          </div>
          <figcaption className="mt-2 min-h-[1.25rem] text-center text-xs text-sub" data-testid="key-hint">
            {target ? describeTarget(target) : ' '}
          </figcaption>
        </>
      )}
    </figure>
  );
}

function Key({ def, target, compact, fingers, flash }: { def: KeyDef; target: KeyTarget | null; compact: boolean; fingers: boolean; flash: { tone: Tone; n: number } | null }) {
  const isTarget = target?.key.code === def.code;
  const isShift = target?.shift?.code === def.code;
  const state = isTarget ? (target!.char === 'Backspace' ? 'fix' : 'target') : isShift ? 'shift' : undefined;
  const look =
    state === 'fix'
      ? 'bg-error/20 text-text ring-2 ring-inset ring-error'
      : state === 'target'
        ? 'bg-brand/25 text-text ring-2 ring-inset ring-brand'
        : state === 'shift'
          ? 'bg-brand/15 text-text ring-1 ring-inset ring-brand/70'
          : `${fingers ? handShade(def.finger) : 'bg-surface-2/60'} text-sub`;
  const isLetter = /^[a-z]$/.test(def.base);
  // Compact keys show one character: the one the lesson wants, if this key is the target.
  const single = def.label ?? (isLetter ? def.base.toUpperCase() : isTarget && target!.shift ? def.shift : def.base);

  return (
    <span
      data-key={def.code}
      data-state={state}
      style={{ flex: `${def.w ?? 1} 1 0%` }}
      className={`relative flex min-w-0 select-none flex-col items-center justify-center overflow-hidden rounded-md leading-none transition-colors duration-100 ${compact ? 'h-7 text-[10px]' : 'h-7 text-[10px] sm:h-10 sm:text-sm'} ${look}`}
    >
      {!compact && def.shift && !isLetter ? (
        <>
          <span className="text-[0.75em] opacity-70">{def.shift}</span>
          <span className="mt-0.5">{def.base}</span>
        </>
      ) : (
        <span className={def.label ? 'text-[0.8em]' : ''}>{single}</span>
      )}
      {fingers && (def.code === 'KeyF' || def.code === 'KeyJ') && <span className="absolute bottom-1 h-px w-2 bg-current opacity-60" />}
      {flash && (
        <span
          key={flash.n}
          data-flash={flash.tone}
          className={`pointer-events-none absolute inset-0 animate-key-flash rounded-md ${flash.tone === 'ok' ? 'bg-brand/45' : flash.tone === 'bad' ? 'bg-error/50' : 'bg-text/20'}`}
        />
      )}
    </span>
  );
}

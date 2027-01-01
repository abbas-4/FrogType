import { useRef, useState } from 'react';
import { AtSign, Clock, FileText, Globe, Hash, Mountain, Pencil, Type, Wrench } from 'lucide-react';
import type { Settings } from '../types';
import { useDismiss } from '../hooks/useDismiss';
import { updateSettings } from '../state/store';
import { languages } from '../data/wordlists';
import { Segmented } from './ui';

/** Hover/keyboard-focus tooltip for the `peer` button before it; the parent must be `relative flex justify-center`. */
const tooltip =
  'pointer-events-none absolute bottom-full mb-1 rounded bg-surface-2 px-2 py-1 text-xs whitespace-nowrap text-text opacity-0 transition-opacity peer-hover:opacity-100 peer-focus-visible:opacity-100';

/** Icon-only language switcher: name shows in a tooltip on hover/keyboard focus; click/tap opens the picker. */
export function LanguagePicker({ language }: { language: Settings['language'] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = languages.find((l) => l.value === language)?.label ?? language;

  useDismiss(open, () => setOpen(false), ref);

  return (
    <div ref={ref} className="relative flex justify-center">
      <button
        type="button"
        aria-label={`Language: ${name}`}
        aria-expanded={open}
        aria-controls="language-picker"
        onClick={() => setOpen((o) => !o)}
        className="peer rounded p-1.5 text-sub transition-colors hover:text-text"
      >
        <Globe size={16} aria-hidden="true" />
      </button>
      {!open && (
        <span aria-hidden="true" className={tooltip}>
          {name}
        </span>
      )}
      {open && (
        <div id="language-picker" className="absolute top-full z-20 mt-1 rounded-lg bg-surface p-1 shadow-lg">
          <Segmented
            label="Language"
            value={language}
            options={languages}
            onChange={(v) => {
              updateSettings({ language: v });
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

const MODES = [['time', Clock], ['words', Type], ['zen', Mountain], ['custom', FileText]] as const;
const EXTRAS = [['punctuation', AtSign], ['numbers', Hash]] as const;
const TIMES = [15, 30, 60, 120];
const WORDS = [10, 25, 50, 100];

export type BarMode = (typeof MODES)[number][0];

export function ModeBar({
  settings,
  mode,
  setMode,
  onEditCustom,
}: {
  settings: Settings;
  mode: BarMode;
  setMode: (m: BarMode) => void;
  /** custom mode with a passage loaded: go back to the passage picker */
  onEditCustom?: () => void;
}) {
  const values = mode === 'time' ? TIMES : WORDS;
  const current = mode === 'time' ? settings.timeDuration : settings.wordCount;
  const isCustom = !values.includes(current);
  const [custom, setCustom] = useState<string | null>(null);

  const btn = (active: boolean) => `flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors ${active ? 'text-brand' : 'text-sub hover:text-text'}`;
  const group = 'flex items-center gap-0.5 rounded-lg bg-surface px-1.5 py-1';

  const applyCustom = () => {
    const n = Math.round(Number(custom));
    if (mode === 'time' && n >= 5 && n <= 600) updateSettings({ timeDuration: n });
    if (mode === 'words' && n >= 5 && n <= 500) updateSettings({ wordCount: n });
    setCustom(null);
  };

  return (
    <div className="focus-hide mx-auto mb-10 flex max-w-full flex-wrap items-center justify-center gap-2 text-xs">
      {(mode === 'time' || mode === 'words') && (
        <div className={group}>
          {EXTRAS.map(([k, Icon]) => (
            <button key={k} type="button" aria-pressed={settings[k]} className={btn(settings[k])} onClick={() => updateSettings({ [k]: !settings[k] })}>
              <Icon size={12} aria-hidden="true" /> {k}
            </button>
          ))}
        </div>
      )}
      <div className={group}>
        {MODES.map(([m, Icon]) => (
          <button key={m} type="button" aria-pressed={mode === m} className={btn(mode === m)} onClick={() => setMode(m)}>
            <Icon size={12} aria-hidden="true" /> {m}
          </button>
        ))}
      </div>
      {mode === 'custom' && onEditCustom && (
        <div className={group}>
          <button type="button" className={btn(false)} onClick={onEditCustom}>
            <Pencil size={12} aria-hidden="true" /> change text
          </button>
        </div>
      )}
      {(mode === 'time' || mode === 'words') && (
        <div role="radiogroup" aria-label={mode === 'time' ? 'Duration in seconds' : 'Word count'} className={group}>
          {values.map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={current === v}
              className={btn(current === v)}
              onClick={() => updateSettings(mode === 'time' ? { timeDuration: v } : { wordCount: v })}
            >
              {v}
            </button>
          ))}
          {custom === null ? (
            <div className="relative flex justify-center">
              <button
                type="button"
                role="radio"
                aria-checked={isCustom}
                aria-label={isCustom ? `Custom: ${current}` : 'Custom'}
                className={`peer ${btn(isCustom)}`}
                onClick={() => setCustom(String(current))}
              >
                <Wrench size={12} aria-hidden="true" />
                {isCustom && current}
              </button>
              <span aria-hidden="true" className={tooltip}>
                Custom
              </span>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyCustom();
              }}
              className="flex items-center gap-1"
            >
              <label className="sr-only" htmlFor="custom-mode">{mode === 'time' ? 'Seconds (5–600)' : 'Words (5–500)'}</label>
              <input
                id="custom-mode"
                autoFocus
                type="number"
                min={5}
                max={mode === 'time' ? 600 : 500}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onBlur={applyCustom}
                className="w-14 rounded bg-surface-2 px-1.5 py-0.5 text-text"
              />
            </form>
          )}
        </div>
      )}
    </div>
  );
}

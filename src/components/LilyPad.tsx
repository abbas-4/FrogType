import { useId } from 'react';
import type { Achievement } from '../domain/achievements';
import { AchievementIcon } from './AchievementIcon';
import { padColors, padPath, slices, type PadState } from './achievementStyle';

/** The pad itself, in SVG user units. Locked pads are tinted outlines; hidden secrets are faint dashed ripples. */
export function Pad({ a, cx, cy, r, state }: { a: Achievement; cx: number; cy: number; r: number; state: PadState }) {
  const clip = useId();
  const colors = padColors(a);
  const d = padPath(cx, cy, r);
  if (state === 'hidden') return <circle cx={cx} cy={cy} r={r} fill="var(--ft-surface-2)" fillOpacity={0.25} stroke="var(--ft-sub)" strokeOpacity={0.5} strokeWidth={1.25} strokeDasharray="3 5" />;
  if (state === 'locked') return <path d={d} fill={colors[0]} fillOpacity={0.07} stroke={colors[colors.length - 1]} strokeOpacity={0.55} strokeWidth={1.5} />;
  if (colors.length === 1) return <path d={d} fill={colors[0]} />;
  return (
    <>
      <clipPath id={clip}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {slices(cx, cy, r + 1, colors.length).map((s, i) => (
          <path key={i} d={s} fill={colors[i]} />
        ))}
      </g>
    </>
  );
}

/** A small pad with the achievement's icon, for lists and unlock cards. */
export function PadBadge({ a, state, size = 40 }: { a: Achievement; state: PadState; size?: number }) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 40 40" className="absolute inset-0" aria-hidden="true">
        <Pad a={a} cx={20} cy={20} r={18.5} state={state} />
      </svg>
      {state === 'hidden' ? (
        <span className="relative text-sm font-semibold text-sub" aria-hidden="true">?</span>
      ) : (
        <span className={`relative ${state === 'unlocked' ? 'text-bg' : 'text-sub'}`}>
          <AchievementIcon icon={a.icon} size={Math.round(size * 0.45)} unlocked={state === 'unlocked'} mono />
        </span>
      )}
    </span>
  );
}

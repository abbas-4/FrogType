import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { analyze, type Analysis } from '../domain/analysis';
import { dailyChallenge } from '../domain/daily';
import { utcDay } from '../domain/dates';
import { categories, lessons, type Lesson, type LessonCategory } from '../domain/lessons';
import { XP } from '../domain/progression';
import { calcStreaks } from '../domain/streaks';
import { useProgress } from '../state/store';
import type { Progress } from '../types';

export default function LessonsPage() {
  const progress = useProgress();
  const analysis = useMemo(() => analyze(progress.history), [progress.history]);
  const done = lessons.filter((l) => progress.lessons[l.id]?.completed).length;
  const upNext = lessons.find((l) => !progress.lessons[l.id]?.completed);

  return (
    <div className="font-sans">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-text">Lessons</h1>
          <div className="mt-4 flex items-center gap-4">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-surface-2 sm:w-56" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={lessons.length} aria-label="Lessons passed">
              <div className="h-full min-w-1.5 rounded-full bg-brand" style={{ width: `${(done / lessons.length) * 100}%` }} />
            </div>
            <span className="text-sm text-sub">
              <strong className="font-semibold text-text">{done}</strong> of {lessons.length} done
            </span>
          </div>
        </div>
        {upNext && (
          <Link to={`/lessons/${upNext.id}`} className="inline-flex items-center gap-3 rounded-xl bg-brand px-6 py-3.5 font-semibold text-bg transition-colors hover:bg-brand-hover">
            {done ? 'Continue' : 'Start'}: {upNext.title} <ArrowRight size={18} aria-hidden />
          </Link>
        )}
      </header>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside className="space-y-8 lg:sticky lg:top-6 lg:order-last">
          <DailyCard daily={progress.daily} />
          <WeakKeysCard analysis={analysis} />
        </aside>

        <div className="space-y-12">
          {levels.map((level) => (
            <section key={level} aria-labelledby={`level-${level}`} className="space-y-8">
              <h2 id={`level-${level}`} className="border-b border-surface-2 pb-2 text-xs font-medium uppercase tracking-widest text-sub">
                {level}
              </h2>
              {categories
                .filter((c) => c.level === level)
                .map((cat) => (
                  <CategorySection key={cat.id} category={cat} lessonProgress={progress.lessons} nextId={upNext?.id} />
                ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

const tileStyles = {
  done: 'border-surface-2 bg-surface text-text hover:border-sub/60',
  next: 'border-brand bg-brand/5 font-bold text-text ring-1 ring-brand hover:bg-brand/10',
  todo: 'border-dashed border-surface-2 text-sub hover:border-sub/60 hover:text-text',
};

function CategorySection({ category, lessonProgress, nextId }: { category: LessonCategory; lessonProgress: Progress['lessons']; nextId?: string }) {
  const inCat = lessons.filter((l) => l.category === category.id);
  const passed = inCat.filter((l) => lessonProgress[l.id]?.completed).length;
  return (
    <section aria-labelledby={`cat-${category.id}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`cat-${category.id}`} className="text-lg font-semibold text-text">
          {category.title}
        </h3>
        <span className={`text-sm tabular-nums ${passed === inCat.length ? 'text-brand' : 'text-sub'}`}>
          {passed}/{inCat.length}
          <span className="sr-only"> passed</span>
        </span>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {inCat.map((l) => (
          <li key={l.id}>
            <LessonTile lesson={l} progress={lessonProgress[l.id]} next={l.id === nextId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function LessonTile({ lesson: l, progress: p, next }: { lesson: Lesson; progress?: Progress['lessons'][string]; next: boolean }) {
  const state = p?.completed ? 'done' : next ? 'next' : 'todo';
  const best = p ? ` · best ${Math.round(p.bestWpm)} wpm${p.attempts > 1 && p.bestWpm > p.firstWpm ? ` (+${Math.round(p.bestWpm - p.firstWpm)})` : ''}` : '';
  return (
    <Link
      to={`/lessons/${l.id}`}
      data-completed={p?.completed || undefined}
      title={`target ${l.targetWpm} wpm · ${l.targetAccuracy}%${best}`}
      className={`flex h-full min-h-14 items-center justify-between gap-3 rounded-xl border px-4 py-3 font-mono text-sm transition-colors ${tileStyles[state]}`}
    >
      <span className="min-w-0">{l.title}</span>
      {state === 'done' ? (
        <Check size={18} className="shrink-0 text-brand" aria-label="Passed" />
      ) : state === 'next' ? (
        <span className="shrink-0 font-sans text-xs font-bold tracking-wider text-brand">NEXT</span>
      ) : (
        <span className="sr-only">Not passed</span>
      )}
    </Link>
  );
}

const levels = [...new Set(categories.map((c) => c.level))];

/** Ticks every 30s so the countdown and the UTC day roll over without a reload. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Time until the next UTC midnight, when a new daily challenge starts. */
function resetsIn(now: Date): string {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const mins = Math.max(0, Math.floor((next - now.getTime()) / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m` : '<1m';
}

function DailyCard({ daily }: { daily: Progress['daily'] }) {
  const now = useNow();
  const today = utcDay(now);
  const challenge = useMemo(() => dailyChallenge(today), [today]);
  const record = daily[today];
  const streak = calcStreaks(Object.values(daily).filter((d) => d.completed).map((d) => d.date), today).current;

  return (
    <section aria-labelledby="daily-heading">
      <h2 id="daily-heading" className="mb-3 text-lg font-semibold text-text">Daily challenge</h2>
      <div className="rounded-2xl border border-brand/30 bg-brand/10 p-6">
        <div className="flex items-center gap-5">
          <BestRing best={record ? Math.round(record.bestWpm) : null} target={challenge.targetWpm} />
          <div className="min-w-0">
            <p className="text-sm text-sub">Goal</p>
            <p className="text-xl font-semibold text-text">
              {challenge.targetWpm} wpm at {challenge.targetAccuracy}%
            </p>
            <p className="mt-1 text-sm text-sub" title="A new challenge starts at 00:00 UTC">
              {record?.completed ? (
                <span className="inline-flex items-center gap-1 text-brand"><Check size={14} aria-hidden /> Completed</span>
              ) : (
                `Resets in ${resetsIn(now)}`
              )}
              {streak > 0 && ` · ${streak} day streak`}
            </p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-between gap-3">
          <span className="text-sm text-sub">
            Reward <strong className="font-semibold text-brand">+{XP.daily} XP</strong>
          </span>
          {/* a real link, not a button: it is the rendered app's only link to the daily challenge, and crawlers follow links */}
          <Link
            to="/lessons/daily"
            aria-label={record ? 'Try again' : 'Start challenge'}
            className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-2.5 font-semibold text-bg transition-colors hover:bg-brand-hover"
          >
            {record ? 'Try again' : 'Start'} <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Today's best wpm as a ring filling toward the challenge's target speed. */
function BestRing({ best, target }: { best: number | null; target: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const filled = Math.min(1, (best ?? 0) / target);
  return (
    <div className="relative size-20 shrink-0" role="img" aria-label={best === null ? 'No attempt today' : `Today's best ${best} wpm`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className="stroke-surface-2" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - filled)} className="stroke-brand" />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none" aria-hidden>
        <span className="text-xl font-bold tabular-nums text-text">{best ?? '–'}</span>
        <span className="mt-1 text-[11px] text-sub">best</span>
      </span>
    </div>
  );
}

const keyRows = ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'];

function WeakKeysCard({ analysis }: { analysis: Analysis }) {
  const weak = new Set(analysis.weakKeys.map((k) => k.char.toLowerCase()));
  return (
    <section aria-labelledby="weak-heading">
      <h2 id="weak-heading" className="mb-3 text-lg font-semibold text-text">Weak keys</h2>
      <div className="rounded-2xl border border-dashed border-surface-2 p-6">
        <div
          className="space-y-1.5 font-mono text-[11px]"
          role="img"
          aria-label={weak.size ? `Highest-error keys: ${[...weak].join(', ')}` : 'No weak keys found yet'}
        >
          {keyRows.map((row, i) => (
            <div key={row} className="flex gap-1" style={{ paddingLeft: `${i * 4}%`, paddingRight: `${(2 - i) * 4}%` }}>
              {[...row].map((k) => (
                <span
                  key={k}
                  aria-hidden
                  className={`flex h-7 flex-1 items-center justify-center rounded-md border uppercase ${
                    weak.has(k) ? 'border-bronze bg-bronze/15 font-bold text-bronze' : 'border-surface-2 bg-surface text-sub/70'
                  }`}
                >
                  {k}
                </span>
              ))}
            </div>
          ))}
        </div>

        {!analysis.enoughData ? (
          <p className="mt-5 text-sm text-sub">
            Not enough data yet: {analysis.testsAnalyzed}/3 tests and {analysis.charsAnalyzed}/500 characters analyzed. Take a few tests to find your weak keys.
          </p>
        ) : weak.size === 0 ? (
          <p className="mt-5 text-sm text-sub">
            No clear weak spot in your last {analysis.testsAnalyzed} tests ({analysis.avgWpm.toFixed(0)} wpm, {analysis.avgAccuracy.toFixed(1)}%).
          </p>
        ) : (
          <Link
            to="/lessons/drill"
            aria-label="Practice weak keys"
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-bronze px-5 py-2.5 font-semibold text-bronze transition-colors hover:bg-bronze/10"
          >
            Practice <ArrowRight size={16} aria-hidden />
          </Link>
        )}

        {analysis.recommendations.length > 0 && (
          <div className="mt-6 border-t border-surface-2 pt-4">
            <p className="text-xs font-medium uppercase tracking-widest text-sub">Suggested</p>
            <ul className="mt-2 space-y-2">
              {analysis.recommendations.map(({ lesson, reason }) => (
                <li key={lesson.id}>
                  <Link to={`/lessons/${lesson.id}`} className="block text-sm text-text hover:text-brand">
                    {lesson.title}
                    <span className="block text-xs text-sub">{reason}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

import { useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { TypingTest } from '../components/TypingTest';
import { PlayerHeader } from '../components/ui';
import { categories, getLesson, keyFingers, lessons } from '../domain/lessons';
import { lessonGuidance } from '../domain/lessonGuidance';
import { saveResult } from '../services/results';
import { useProgress } from '../state/store';
import type { TestResult } from '../types';

export default function LessonPlayerPage() {
  const { id = '' } = useParams();
  const lesson = getLesson(id);
  const progress = useProgress();
  const navigate = useNavigate();
  const words = useMemo(() => lesson?.text.split(' ') ?? [], [lesson]);
  const meta = useMemo(() => ({ mode: 'lesson' as const, mode2: words.length, lessonId: id }), [words.length, id]);
  const onComplete = useCallback((r: TestResult) => saveResult(r, { lesson }), [lesson]);

  if (!lesson) {
    return (
      <div className="py-16 text-center">
        <p className="text-sub">Lesson not found.</p>
        <Link to="/lessons" className="mt-4 inline-block text-brand underline">All lessons</Link>
      </div>
    );
  }
  const idx = lessons.findIndex((l) => l.id === lesson.id);
  // Lessons are ordered across categories, so this crosses into the next category; after the last one, back to the list.
  const next = lessons[idx + 1];
  const prev = lessons[idx - 1];
  const category = categories.find((c) => c.id === lesson.category);
  const keys = keyFingers(lesson);
  const nextPath = next ? `/lessons/${next.id}` : '/lessons';
  const p = progress.lessons[lesson.id];

  return (
    <div>
      <Link to="/lessons" className="mb-6 inline-flex items-center gap-1 text-sm text-sub hover:text-text">
        <ArrowLeft size={16} /> All lessons
      </Link>
      <PlayerHeader title={lesson.title}>
        Pass: {lesson.targetWpm} wpm at {lesson.targetAccuracy}% accuracy
        {p && ` · attempts ${p.attempts} · best ${Math.round(p.bestWpm)} wpm, ${Math.floor(p.bestAccuracy)}%`}
        {p?.completed && <span className="text-brand"> · passed</span>}
      </PlayerHeader>
      {/* keyed by lesson: Next must start a fresh player (state, result, completion guard), never the previous lesson */}
      <TypingTest
        key={lesson.id}
        keyboard
        source={{ kind: 'fixed', words, editable: true }}
        sourceKey={lesson.id}
        meta={meta}
        onComplete={onComplete}
        onNext={() => navigate(nextPath)}
      />
      {/* vite.config.ts prerenders these sections for crawlers; keep the two in step. The description stays off this page on purpose (lesson-progression.test). */}
      <section aria-labelledby="how-to-practise" className="focus-hide mx-auto mt-12 max-w-2xl space-y-2 text-sm leading-relaxed text-sub">
        <h2 id="how-to-practise" className="font-semibold text-text">How to practise</h2>
        <p>{lessonGuidance[lesson.id]}</p>
      </section>
      <section aria-labelledby="about-lesson" className="focus-hide mx-auto mt-8 max-w-2xl space-y-2 text-sm text-sub">
        <h2 id="about-lesson" className="font-semibold text-text">About this lesson</h2>
        <p>
          Lesson {idx + 1} of {lessons.length}, in {category?.title} ({category?.level}).
        </p>
        {keys.length > 0 && <p>New keys: {keys.join(', ')}.</p>}
        <nav aria-label="Previous and next lesson" className="flex flex-wrap justify-between gap-4 pt-2">
          {prev ? <Link to={`/lessons/${prev.id}`} className="hover:text-text">Previous lesson: {prev.title}</Link> : <span />}
          {next && <Link to={`/lessons/${next.id}`} className="hover:text-text">Next lesson: {next.title}</Link>}
        </nav>
      </section>
    </div>
  );
}

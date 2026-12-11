import { useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { TypingTest } from '../components/TypingTest';
import { PlayerHeader } from '../components/ui';
import { getLesson, lessons } from '../domain/lessons';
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
      <section className="focus-hide mx-auto mt-12 max-w-2xl text-sm leading-relaxed text-sub">
        <h2 className="mb-2 font-medium text-text">How to practise</h2>
        <p>{lesson.guidance}</p>
      </section>
    </div>
  );
}

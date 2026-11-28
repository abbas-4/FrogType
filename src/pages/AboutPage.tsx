import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PageTitle } from '../components/ui';
import { DONATION_URL } from '../domain/donation';

const features: [string, ReactNode][] = [
  ['Typing tests', 'Timed tests of 15, 30, 60 or 120 seconds, word-count tests, zen mode for typing with no target, and custom text. Add punctuation or numbers when you want more of a challenge.'],
  ['Lessons', 'A path from the home row up to speed training, plus a drill built from the keys you miss most.'],
  ['Daily challenge', 'A new challenge each day, the same for everyone.'],
  ['Statistics', 'Your speed, accuracy and consistency over time, with your recent tests kept in your history.'],
  ['Achievements', 'Milestones and levels that mark real progress. They stay in the background while you type.'],
  ['Leaderboards and profiles', 'Compare timed results with other typists and keep a public profile. These need a free account.'],
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-sm font-medium tracking-wide text-brand">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-sub">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-2xl py-6">
      <PageTitle sub="A free, minimalist typing test and practice site.">About FrogType</PageTitle>

      <p className="leading-relaxed text-text">
        FrogType is an independent project. It started as the typing test I wanted to use myself: quick to open, quiet while you type, and honest about how you did.
      </p>

      <Section title="What it's for">
        <p>
          FrogType helps you get faster, more accurate and more consistent at the keyboard, and more confident while you're at it. Short, regular practice adds up, and the
          site tries to make that easy to come back to.
        </p>
      </Section>

      <Section title="What you can do">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {features.map(([name, text]) => (
            <div key={name}>
              <dt className="text-text">{name}</dt>
              <dd className="mt-1 text-sm">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="How it's built">
        <p>
          The words are the focus. Menus fade out once you start typing, results show what matters, and nothing pops up mid-test. Progression is there if you like it,
          but it never gets in the way of practice.
        </p>
      </Section>

      <Section title="Open to everyone">
        <p>
          You don't need an account to type. Tests, lessons, stats and achievements all work as a guest, with your progress saved in this browser. An account is only
          needed to sync between devices and to appear on leaderboards.
        </p>
        <p>
          The site is built to work with a keyboard alone. Settings include a light theme, a choice of fonts and caret styles, and reduced motion, which also follows your
          system preference.
        </p>
      </Section>

      <p className="mt-12 border-t border-surface pt-6 text-sm text-sub">
        FrogType is free to use.
        {DONATION_URL && (
          <>
            {' '}If it helps you, you can{' '}
            <a href={DONATION_URL} target="_blank" rel="noopener noreferrer" className="text-brand underline-offset-4 hover:underline">
              support its development<span className="sr-only">, opens in a new tab</span>
            </a>
            .
          </>
        )}{' '}
        <Link to="/" className="text-brand underline-offset-4 hover:underline">
          Start typing
        </Link>
      </p>
    </article>
  );
}

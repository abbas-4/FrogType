import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PageTitle } from '../components/ui';
import { aboutIntro, aboutLogo, aboutSections, aboutShots } from '../domain/about';
import { DONATION_URL } from '../domain/donation';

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

      <img {...aboutLogo} className="mb-8 h-auto w-full rounded-xl" />

      <p className="leading-relaxed text-text">{aboutIntro}</p>

      <Section title="Inside FrogType">
        <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {aboutShots.map(({ path, name, src, alt, caption }) => (
            <li key={src}>
              <figure>
                <img src={src} alt={alt} width={1200} height={630} loading="lazy" className="h-auto w-full rounded-lg border border-surface-2" />
                <figcaption className="mt-2 text-sm">
                  <Link to={`/${path}`} className="text-text underline-offset-4 hover:text-brand hover:underline">
                    {name}
                  </Link>
                  <span className="mt-1 block">{caption}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Section>

      {aboutSections.map(({ title, paragraphs, features }) => (
        <Section key={title} title={title}>
          {paragraphs?.map((t) => <p key={t}>{t}</p>)}
          {features && (
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {features.map(([name, text]) => (
                <div key={name}>
                  <dt className="text-text">{name}</dt>
                  <dd className="mt-1 text-sm">{text}</dd>
                </div>
              ))}
            </dl>
          )}
        </Section>
      ))}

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

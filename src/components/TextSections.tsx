import type { ReactNode } from 'react';
import type { TextSection } from '../domain/about';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-sm font-medium tracking-wide text-brand">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-sub">{children}</div>
    </section>
  );
}

/** The text sections of About, Privacy and Terms. */
export function TextSections({ sections }: { sections: TextSection[] }) {
  return sections.map(({ title, paragraphs, features }) => (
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
  ));
}

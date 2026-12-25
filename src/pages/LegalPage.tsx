import { TextSections } from '../components/TextSections';
import { PageTitle } from '../components/ui';
import { privacy, terms } from '../domain/legal';

export default function LegalPage({ page }: { page: 'privacy' | 'terms' }) {
  const doc = page === 'privacy' ? privacy : terms;
  return (
    <article className="mx-auto max-w-2xl py-6">
      <PageTitle sub={`Last updated ${doc.updated}`}>{doc.title}</PageTitle>
      <p className="leading-relaxed text-text">{doc.intro}</p>
      <TextSections sections={doc.sections} />
      <ul className="mt-6 space-y-2 text-sm">
        {doc.links.map(([text, href]) => (
          <li key={href}>
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-brand underline-offset-4 hover:underline">
              {text}
              <span className="sr-only">, opens in a new tab</span>
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}

import Link from 'next/link';
import { Fragment } from 'react';
import { getDoc } from '@/lib/content';
import { parseInline, type Block, type Doc } from '@/lib/doc';
import { jsonLd, serializeJsonLd } from '@/lib/jsonld';

function Inline({ text }: { text: string }) {
  return parseInline(text).map((t, i) => {
    if ('code' in t) return <code key={i}>{t.code}</code>;
    if ('text' in t) return <Fragment key={i}>{t.text}</Fragment>;
    // files such as /llms.txt are not pages, so they get a plain link
    return t.href.startsWith('/') && !/\.\w+$/.test(t.href) ? (
      <Link key={i} href={t.href}>
        {t.link}
      </Link>
    ) : (
      <a key={i} href={t.href}>
        {t.link}
      </a>
    );
  });
}

function BlockView({ block }: { block: Block }) {
  if (typeof block === 'string')
    return (
      <p>
        <Inline text={block} />
      </p>
    );
  if ('list' in block) {
    const items = block.list.map((item, i) => (
      <li key={i}>
        <Inline text={item} />
      </li>
    ));
    return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
  }
  if ('table' in block) {
    const { caption, head, rows } = block.table;
    return (
      <div className="table-wrap">
        <table>
          {caption && (
            <caption>
              <Inline text={caption} />
            </caption>
          )}
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <Inline text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if ('dl' in block)
    return (
      <dl>
        {block.dl.map(([term, def], i) => (
          <div key={i}>
            <dt>
              <Inline text={term} />
            </dt>
            <dd>
              <Inline text={def} />
            </dd>
          </div>
        ))}
      </dl>
    );
  return (
    <blockquote>
      <Inline text={block.note} />
    </blockquote>
  );
}

function Breadcrumbs({ doc }: { doc: Doc }) {
  if (doc.path === '/') return null;
  const trail: Doc[] = [getDoc('/')!];
  if (doc.parent) trail.push(getDoc(doc.parent)!);
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-sub">
      <ol className="flex flex-wrap items-center gap-1.5">
        {trail.map((d) => (
          <li key={d.path} className="flex items-center gap-1.5">
            <Link href={d.path} className="text-sub no-underline hover:text-text">
              {d.nav}
            </Link>
            <span aria-hidden="true">/</span>
          </li>
        ))}
        <li aria-current="page" className="text-text">
          {doc.nav}
        </li>
      </ol>
    </nav>
  );
}

export function DocView({ doc }: { doc: Doc }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd(doc)) }} />
      <div className="flex gap-12">
        <article className="doc min-w-0 max-w-3xl flex-1">
          <Breadcrumbs doc={doc} />
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{doc.h1}</h1>
          <p className="mt-4 text-lg leading-8 text-sub">
            <Inline text={doc.lede} />
          </p>
          {doc.sections.map((s) => (
            <section key={s.id} aria-labelledby={s.id}>
              <h2 id={s.id}>{s.title}</h2>
              {s.blocks.map((b, i) => (
                <BlockView key={i} block={b} />
              ))}
            </section>
          ))}
          {doc.faq?.map(({ q, a }, i) => (
            <section key={i} aria-labelledby={`q${i + 1}`}>
              <h2 id={`q${i + 1}`}>{q}</h2>
              <p>
                <Inline text={a} />
              </p>
            </section>
          ))}
        </article>
        {doc.sections.length > 2 && (
          <nav aria-label="On this page" className="sticky top-24 hidden max-h-[calc(100vh-8rem)] w-52 shrink-0 self-start overflow-y-auto text-sm xl:block">
            <p className="mb-3 font-medium">On this page</p>
            <ul className="space-y-2 border-l border-line">
              {doc.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="-ml-px block border-l border-transparent pl-3 text-sub hover:border-sub hover:text-text">
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </>
  );
}

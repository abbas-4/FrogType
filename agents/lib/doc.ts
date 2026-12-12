/**
 * The documentation model. Every page is a Doc; the HTML pages and llms-full.txt are both rendered from it, so what a
 * crawler reads in HTML and what an AI agent reads in the text file can never disagree.
 *
 * Inline text supports two markdown forms only: [label](href) and `code`. Hrefs starting with "/" are pages of this site.
 */
import { abs } from './site';

export type Block =
  | string
  | { list: string[]; ordered?: boolean }
  | { table: { caption?: string; head: string[]; rows: string[][] } }
  | { dl: [string, string][] }
  | { note: string };

export interface Section {
  id: string;
  title: string;
  blocks: Block[];
}

export interface Doc {
  path: string;
  /** short sidebar label */
  nav: string;
  /** <title>, unique per page */
  title: string;
  h1: string;
  /** meta description, unique per page */
  description: string;
  /** opening paragraph under the h1 */
  lede: string;
  sections: Section[];
  /** question/answer pairs, rendered as a section and as FAQPage JSON-LD */
  faq?: { q: string; a: string }[];
  /** path of the parent page, for breadcrumbs */
  parent?: string;
  /** schema.org type of the page itself */
  type?: 'WebPage' | 'AboutPage' | 'FAQPage' | 'ContactPage' | 'CollectionPage' | 'TechArticle';
}

/** Inline tokens: links, code, plain text. */
export type Inline = { text: string } | { code: string } | { link: string; href: string };
const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`/g;

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push(m[3] !== undefined ? { code: m[3] } : { link: m[1]!, href: m[2]! });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/** Inline markdown with site-relative links made absolute, for text files read outside this site. */
const mdInline = (s: string) => s.replace(INLINE, (all, label, href) => (label ? `[${label}](${abs(href)})` : all));

const mdCell = (s: string) => mdInline(s).replaceAll('|', '\\|');

export function blockToMarkdown(b: Block): string {
  if (typeof b === 'string') return mdInline(b);
  if ('list' in b) return b.list.map((item, i) => `${b.ordered ? `${i + 1}.` : '-'} ${mdInline(item)}`).join('\n');
  if ('table' in b) {
    const { caption, head, rows } = b.table;
    const lines = [`| ${head.map(mdCell).join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`)];
    return (caption ? `${mdInline(caption)}\n\n` : '') + lines.join('\n');
  }
  if ('dl' in b) return b.dl.map(([t, d]) => `- **${mdInline(t)}**: ${mdInline(d)}`).join('\n');
  return `> ${mdInline(b.note)}`;
}

/** One page as markdown, headings shifted so a whole site can sit under one top-level title. */
export function docToMarkdown(doc: Doc, depth = 1): string {
  const h = (n: number) => '#'.repeat(depth + n - 1);
  const parts = [`${h(1)} ${doc.h1}`, `Source: ${abs(doc.path)}`, mdInline(doc.lede)];
  for (const s of doc.sections) parts.push(`${h(2)} ${s.title}`, ...s.blocks.map(blockToMarkdown));
  if (doc.faq) for (const { q, a } of doc.faq) parts.push(`${h(2)} ${q}`, mdInline(a));
  return parts.join('\n\n');
}

/** Plain text with markdown links reduced to their labels: for JSON-LD answers and meta text. */
export const plain = (s: string) => s.replace(INLINE, (_, label, _href, code) => label ?? code);

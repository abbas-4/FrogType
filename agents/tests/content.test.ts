import { describe, expect, it } from 'vitest';
import { docs, getDoc, navGroups } from '@/lib/content';
import { blockToMarkdown, parseInline, plain, type Block } from '@/lib/doc';
import { counts, curriculum, daily, lessons } from '@/lib/facts';
import { jsonLd, serializeJsonLd } from '@/lib/jsonld';
import { llmsFullTxt, llmsTxt } from '@/lib/llms';

const FILES = ['/llms.txt', '/llms-full.txt', '/lessons.json', '/sitemap.xml'];

/** Every inline string of a doc, for link checks. */
function strings(b: Block): string[] {
  if (typeof b === 'string') return [b];
  if ('list' in b) return b.list;
  if ('table' in b) return [...(b.table.caption ? [b.table.caption] : []), ...b.table.rows.flat()];
  if ('dl' in b) return b.dl.flat();
  return [b.note];
}
const allText = (path: string) => {
  const d = getDoc(path)!;
  return [d.lede, ...d.sections.flatMap((s) => s.blocks.flatMap(strings)), ...(d.faq ?? []).flatMap((f) => [f.q, f.a])];
};

describe('pages', () => {
  it('have unique paths, titles and descriptions of a sensible length', () => {
    for (const key of ['path', 'title', 'description', 'h1'] as const) expect(new Set(docs.map((d) => d[key])).size).toBe(docs.length);
    for (const d of docs) {
      expect(d.title.length, d.path).toBeLessThanOrEqual(75);
      expect(d.description.length, d.path).toBeGreaterThanOrEqual(70);
      expect(d.description.length, d.path).toBeLessThanOrEqual(170);
    }
  });

  it('are all in the sidebar exactly once, and every parent exists', () => {
    const nav = navGroups.flatMap((g) => g.paths);
    expect([...nav].sort()).toEqual(docs.map((d) => d.path).sort());
    for (const d of docs) if (d.parent) expect(getDoc(d.parent), d.path).toBeDefined();
  });

  it('only link to pages and anchors that exist', () => {
    for (const d of docs) {
      const ids = new Set(d.sections.map((s) => s.id));
      for (const s of allText(d.path)) {
        for (const t of parseInline(s)) {
          if (!('href' in t)) continue;
          if (/^https:\/\//.test(t.href)) continue;
          const [path, hash] = t.href.split('#') as [string, string | undefined];
          const target = path ? getDoc(path) : d;
          expect(target || FILES.includes(path), `${d.path} links to ${t.href}`).toBeTruthy();
          if (hash) expect(path ? new Set(getDoc(path)!.sections.map((x) => x.id)).has(hash) : ids.has(hash), `${d.path} → ${t.href}`).toBe(true);
        }
      }
    }
  });
});

describe('curriculum', () => {
  it('documents every real lesson, in course order', () => {
    expect(curriculum.map((l) => l.id)).toEqual(lessons.map((l) => l.id));
    const page = allText('/lessons').join('\n');
    for (const l of lessons) expect(page, l.id).toContain(`\`${l.id}\``);
  });

  it('introduces each key once, starting with F and J', () => {
    expect(curriculum[0]!.newKeys).toEqual(['f', 'j']);
    const introduced = curriculum.flatMap((l) => l.newKeys);
    expect(new Set(introduced).size).toBe(introduced.length);
    expect(new Set(introduced)).toEqual(new Set(lessons.flatMap((l) => [...l.keys])));
  });

  it('measures the daily challenge from the real generator', () => {
    expect(daily.words.min).toBe(daily.words.max);
    expect(daily.wpm.min).toBeLessThan(daily.wpm.max);
  });
});

describe('inline markup', () => {
  it('parses links and code and renders them for text and JSON-LD', () => {
    const s = 'See [the curriculum](/lessons) or press `Tab`.';
    expect(parseInline(s)).toEqual([{ text: 'See ' }, { link: 'the curriculum', href: '/lessons' }, { text: ' or press ' }, { code: 'Tab' }, { text: '.' }]);
    expect(plain(s)).toBe('See the curriculum or press Tab.');
    expect(blockToMarkdown(s)).toBe('See [the curriculum](https://agents.frogtype.me/lessons) or press `Tab`.');
    expect(blockToMarkdown({ table: { head: ['a'], rows: [['x | y']] } })).toContain('x \\| y');
  });
});

describe('JSON-LD', () => {
  it('describes every page with the shared FrogType entities', () => {
    for (const d of docs) {
      const data = JSON.parse(serializeJsonLd(jsonLd(d)));
      const types = data['@graph'].map((n: { '@type': string }) => n['@type']);
      expect(types, d.path).toEqual(expect.arrayContaining(['Organization', 'WebApplication', 'WebSite']));
      const page = data['@graph'].at(-1);
      expect(page.url).toMatch(/^https:\/\/agents\.frogtype\.me/);
      expect(page.breadcrumb.itemListElement[0].name).toBe('Overview');
    }
  });

  it('gives the FAQ page one Question per answer, as plain text', () => {
    const faq = getDoc('/faq')!;
    const page = jsonLd(faq)['@graph'].at(-1) as { mainEntity: { acceptedAnswer: { text: string } }[] };
    expect(page.mainEntity).toHaveLength(faq.faq!.length);
    for (const q of page.mainEntity) expect(q.acceptedAnswer.text).not.toMatch(/\]\(|`/);
  });

  it('cannot be broken out of its script tag', () => {
    expect(serializeJsonLd({ x: '</script><script>alert(1)</script>' })).not.toContain('</script>');
  });
});

describe('llms.txt files', () => {
  it('llms.txt follows the llmstxt.org shape and lists every page', () => {
    const txt = llmsTxt();
    expect(txt).toMatch(/^# FrogType\n\n> /);
    for (const d of docs) expect(txt).toContain(`](https://agents.frogtype.me${d.path === '/' ? '' : d.path})`);
  });

  it('llms-full.txt contains every page and every lesson, with absolute links only', () => {
    const txt = llmsFullTxt();
    for (const d of docs) expect(txt).toContain(`## ${d.h1}`);
    for (const l of lessons) expect(txt).toContain(l.id);
    expect(txt).not.toMatch(/\]\(\//);
    expect(txt).toContain(`${counts.lessons} lessons`);
  });
});

describe('secret achievements', () => {
  it('appear nowhere in the pages, JSON-LD or llms files: only their number', async () => {
    const { achievements } = await import('@frogtype/domain/achievements');
    const everything = [
      ...docs.flatMap((d) => [d.title, d.description, d.h1, ...allText(d.path), serializeJsonLd(jsonLd(d))]),
      llmsTxt(),
      llmsFullTxt(),
    ].join('\n');
    const secrets = achievements.filter((a) => a.secret);
    expect(secrets.length).toBeGreaterThan(0);
    for (const s of secrets) for (const leak of [s.id, s.title, s.description, s.short]) expect(everything, `${s.id}: ${leak}`).not.toContain(leak);
    expect(everything).toContain(`${secrets.length} secret achievements`);
  });
});

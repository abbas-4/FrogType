import { docs, navGroups } from './content';
import { docToMarkdown, plain } from './doc';
import { counts } from './facts';
import { ONE_LINER, PRODUCT_URL, REPO_URL, SITE_URL, abs, product } from './site';

const titleOf = (path: string) => docs.find((d) => d.path === path)!;

/** llmstxt.org format: H1, blockquote summary, then H2 sections of links. Built from the same docs as the pages. */
export function llmsTxt() {
  const groups = navGroups.map(
    (g) => `## ${g.title}\n\n${g.paths.map((p) => `- [${titleOf(p).h1}](${abs(p)}): ${plain(titleOf(p).description)}`).join('\n')}`,
  );
  return `# FrogType

> ${ONE_LINER}

This is FrogType's official knowledge base (${SITE_URL}), generated from the product's source code. The product itself is at ${PRODUCT_URL}. Every page below is server-rendered HTML; the whole site is also available as one Markdown file at ${SITE_URL}/llms-full.txt.

${groups.join('\n\n')}

## Product links

- [FrogType typing test](${PRODUCT_URL}): the product (start typing to begin)
- [Typing lessons](${product('lessons')}): all ${counts.lessons} lessons
- [Daily challenge](${product('lessons/daily')}): today's shared passage
- [Leaderboards](${product('leaderboards')}): server-verified rankings

## Optional

- [Full knowledge base as Markdown](${SITE_URL}/llms-full.txt)
- [Lesson curriculum as JSON](${SITE_URL}/lessons.json)
- [Source code (MIT)](${REPO_URL})
- [Product site llms.txt](${product('llms.txt')})
`;
}

/** Every page of the site in sidebar order, as one Markdown document. */
export function llmsFullTxt() {
  const order = navGroups.flatMap((g) => g.paths);
  const body = order.map((p) => docToMarkdown(titleOf(p), 2)).join('\n\n---\n\n');
  return `# FrogType: complete knowledge base

> ${ONE_LINER}

Product: ${PRODUCT_URL}
Knowledge base: ${SITE_URL}
Source code: ${REPO_URL} (MIT License)
Generated from the FrogType source code on ${new Date().toISOString().slice(0, 10)}. Every fact below is taken from or checked against the code; nothing is estimated.

---

${body}
`;
}

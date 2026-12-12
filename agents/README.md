# FrogType knowledge base (agents.frogtype.me)

FrogType's official documentation for search engines and AI systems: a small, fully static Next.js site that
describes the product at https://www.frogtype.me. It doesn't run any part of FrogType itself, and it holds no user data.

## How it stays in sync

There is one source of truth: FrogType's own code in this repository. Nothing about lessons, achievements, XP,
leaderboards or the keyboard is copied into this folder.

| Fact | Comes from |
| --- | --- |
| All 104 lessons, categories, levels, targets, keys | `../src/domain/lessons.ts` |
| Keys each lesson introduces | computed from the lessons' `keys` in course order (`lib/facts.ts`) |
| Finger assignments | `../src/domain/keyboard.ts` (the table the on-screen keyboard uses) |
| Achievements | `../src/domain/achievements.ts` |
| XP values and level formula | `../src/domain/progression.ts` |
| Daily challenge word count and target ranges | measured by running `../src/domain/daily.ts` over two years of dates |
| Recommendation thresholds | `../src/domain/analysis.ts` |
| Leaderboard boards, test presets | `../api/leaderboards.ts` (`BOARDS`) |
| Languages | `../src/data/wordlists.ts` |
| About text | `../src/domain/about.ts` (the same text the product's About page shows) |

The facts the code holds only as logic (custom ranges, invalid-test rules, settings options, the ranking rule in SQL)
are written in `lib/content.ts`, and `tests/drift.test.ts` fails if those source lines change.

Every page is a `Doc` object in `lib/content.ts`. The same object renders the HTML page, the matching section of
`llms-full.txt`, the sitemap entry, the `llms.txt` entry and the JSON-LD, so they can't disagree.

```
lib/site.ts      canonical URLs and the shared Schema.org @ids
lib/facts.ts     everything read or computed from FrogType's code
lib/content.ts   the pages (Doc objects) and sidebar order
lib/doc.ts       the Doc model and its Markdown renderer
lib/jsonld.ts    Schema.org graph per page
lib/llms.ts      llms.txt and llms-full.txt
components/DocView.tsx   HTML renderer
app/[[...slug]]/page.tsx every page, prerendered; unknown paths 404
app/{robots,sitemap}.ts, app/llms.txt, app/llms-full.txt, app/lessons.json
tests/           content, drift, and HTTP tests against the production build
```

## Routes

Pages: `/`, `/about`, `/ai`, `/features`, `/features/typing-test`, `/features/lessons`, `/features/daily-challenges`,
`/features/leaderboard`, `/features/achievements`, `/features/accounts-and-privacy`, `/lessons`, `/faq`, `/compare`,
`/compare/monkeytype`, `/compare/typing-com`, `/contact`.

Files: `/llms.txt`, `/llms-full.txt`, `/lessons.json`, `/sitemap.xml`, `/robots.txt`. Redirect: `/go` → https://www.frogtype.me/.

## Human visitors

Every visitor, person or crawler, gets the same HTML. Each page shows a notice and an "Open FrogType" button, and
`/go` is a short redirect to the product. There is deliberately no automatic redirect:

- A redirect that search crawlers also follow (server, meta refresh or JavaScript) would get these pages dropped
  from search in favour of the product site, which defeats the purpose.
- A redirect that only people get means detecting crawlers by user agent, which search engines treat as cloaking.

`tests/http.test.ts` checks that a browser, Googlebot, Bingbot, GPTBot, OAI-SearchBot, ClaudeBot and PerplexityBot
all get a 200 with byte-identical HTML and no redirect.

## Commands

```bash
npm install
npm run dev       # http://localhost:3000
npm run verify    # lint + typecheck + production build + all tests
```

`npm test` needs a production build (`npm run build`) because the HTTP tests start `next start` on port 3111.

## Deploying to Vercel (not done; needs your go-ahead)

1. Vercel → Add New → Project → import `abbas-4/FrogType` again, as a **new, separate project** (e.g. `frogtype-agents`).
   Don't touch the existing FrogType project.
2. Root Directory: `agents`. Framework preset: Next.js. Leave "Include files outside the root directory in the Build
   Step" **on** (the default): the build imports `../src` and `../api`.
3. No environment variables are needed. The site reads no secrets and never contacts Supabase.
4. Deploy, then Settings → Domains → add `agents.frogtype.me`.
5. Optional: give each Vercel project an "Ignored Build Step" so a change to one doesn't redeploy the other. Note that
   lesson changes in `../src` should still rebuild this site.

The free Hobby plan covers this site: it is fully static.

## DNS (at Namecheap, where frogtype.me's nameservers are)

Add one record. Don't change any existing record.

| Type | Host | Value | TTL |
| --- | --- | --- | --- |
| CNAME | `agents` | `cname.vercel-dns.com.` | Automatic |

If Vercel's Domains page shows a project-specific target instead (like the `….vercel-dns-017.com` value
`www.frogtype.me` uses today), use the value Vercel shows. Vercel issues the HTTPS certificate once the record resolves.

## After deploying

- Google Search Console and Bing Webmaster Tools: add `agents.frogtype.me` (or a Domain property for
  `frogtype.me`, which covers it) and submit `https://agents.frogtype.me/sitemap.xml`.
- Run Google's Rich Results Test and validator.schema.org on a few live URLs.
- Consider linking to `https://agents.frogtype.me/` from the product's `llms.txt` and About page, so crawlers find
  this site from the product.

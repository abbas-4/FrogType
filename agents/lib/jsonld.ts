import { plain, type Doc } from './doc';
import { getDoc } from './content';
import { counts, languageNames } from './facts';
import { IDS, ONE_LINER, PRODUCT_NAME, PRODUCT_URL, REPO_URL, SITE_NAME, SITE_URL, abs } from './site';

/** The entities every page refers to. @ids match the ones www.frogtype.me publishes, so they merge into one entity. */
const entities = [
  {
    '@type': 'Organization',
    '@id': IDS.organization,
    name: PRODUCT_NAME,
    url: PRODUCT_URL,
    logo: 'https://www.frogtype.me/apple-touch-icon.png',
    sameAs: [REPO_URL, SITE_URL],
  },
  {
    '@type': 'WebApplication',
    '@id': IDS.app,
    name: PRODUCT_NAME,
    url: PRODUCT_URL,
    description: ONE_LINER,
    applicationCategory: 'EducationalApplication',
    applicationSubCategory: 'Typing tutor',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    inLanguage: 'en',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    featureList: [
      'Typing test: time, words, zen and custom text modes',
      `${counts.lessons} typing lessons from the home row to real-world typing`,
      'On-screen keyboard with finger guide',
      'Daily typing challenge',
      'Server-verified leaderboards',
      `${counts.achievements} achievements, XP levels and streaks`,
      'Statistics and test history',
      `Word lists in ${languageNames.join(', ')}`,
    ],
    publisher: { '@id': IDS.organization },
    sameAs: [SITE_URL],
  },
  {
    '@type': 'SoftwareSourceCode',
    '@id': IDS.source,
    name: 'FrogType source code',
    codeRepository: REPO_URL,
    license: 'https://opensource.org/licenses/MIT',
    programmingLanguage: 'TypeScript',
    targetProduct: { '@id': IDS.app },
  },
  {
    '@type': 'WebSite',
    '@id': IDS.site,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description: 'Official documentation of FrogType for search engines and AI systems.',
    inLanguage: 'en',
    about: { '@id': IDS.app },
    publisher: { '@id': IDS.organization },
  },
];

function breadcrumbs(doc: Doc) {
  const trail: Doc[] = [];
  for (let d: Doc | undefined = doc; d; d = d.parent ? getDoc(d.parent) : undefined) trail.unshift(d);
  if (doc.path !== '/') trail.unshift(getDoc('/')!);
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((d, i) => ({ '@type': 'ListItem', position: i + 1, name: d.nav, item: abs(d.path) })),
  };
}

export function jsonLd(doc: Doc) {
  const url = abs(doc.path);
  const page: Record<string, unknown> = {
    '@type': doc.type ?? 'WebPage',
    '@id': `${url}#page`,
    url,
    name: doc.title,
    headline: doc.h1,
    description: doc.description,
    inLanguage: 'en',
    isPartOf: { '@id': IDS.site },
    about: { '@id': IDS.app },
    publisher: { '@id': IDS.organization },
    breadcrumb: breadcrumbs(doc),
  };
  if (doc.faq) {
    page.mainEntity = doc.faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } }));
  }
  return { '@context': 'https://schema.org', '@graph': [...entities, page] };
}

/** JSON for a <script> tag: escapes "<" so no string in it can close the tag. */
export const serializeJsonLd = (data: unknown) => JSON.stringify(data).replaceAll('<', '\\u003c');

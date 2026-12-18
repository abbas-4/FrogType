/** Canonical identity, kept identical everywhere (pages, JSON-LD, llms.txt) so every system sees one entity. */
export const SITE_URL = 'https://agents.frogtype.me';
export const SITE_NAME = 'FrogType Knowledge Base';
export const PRODUCT_NAME = 'FrogType';
// www is the canonical host: frogtype.me answers with a 308 to it.
export const PRODUCT_URL = 'https://www.frogtype.me/';
export const REPO_URL = 'https://github.com/abbas-4/FrogType';
export const SUPPORT_URL = 'https://ko-fi.com/frogtype';
export const OG_IMAGE = 'https://www.frogtype.me/og-image.png';
export const TAGLINE = 'Type faster. Get better.';
export const ONE_LINER =
  'FrogType is a free, browser-based typing practice website with typing tests, a structured lesson curriculum, a daily challenge, achievements, streaks and verified leaderboards.';

/** Same @ids the product site (www.frogtype.me) publishes, so both sites describe one Organization and one WebApplication. */
export const IDS = {
  organization: 'https://www.frogtype.me/#organization',
  app: 'https://www.frogtype.me/#app',
  productSite: 'https://www.frogtype.me/#website',
  site: `${SITE_URL}/#website`,
  source: `${SITE_URL}/#source`,
} as const;

export const abs = (path: string) => (path.startsWith('http') ? path : `${SITE_URL}${path === '/' ? '' : path}`);
export const product = (path = '') => `${PRODUCT_URL}${path.replace(/^\//, '')}`;

import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// Everything here is public documentation: every crawler, search or AI, may read all of it.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: '/' }], sitemap: `${SITE_URL}/sitemap.xml` };
}

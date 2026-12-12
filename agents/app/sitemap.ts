import type { MetadataRoute } from 'next';
import { docs } from '@/lib/content';
import { abs } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return docs.map((d) => ({ url: abs(d.path), priority: d.path === '/' ? 1 : d.parent ? 0.7 : 0.8 }));
}

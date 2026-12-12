import { categories, categoryTitle, counts, curriculum } from '@/lib/facts';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-static';

/** The real curriculum for agents that want structured data. Practice passages are left out: they live on each lesson's page. */
export function GET() {
  const level = (id: string) => categories.find((c) => c.id === id)?.level;
  return Response.json({
    source: `${SITE_URL}/lessons`,
    count: counts.lessons,
    categories: categories.map((c) => ({ id: c.id, title: c.title, level: c.level })),
    lessons: curriculum.map((l) => ({
      id: l.id,
      number: l.number,
      title: l.title,
      description: l.description,
      category: l.category,
      categoryTitle: categoryTitle(l.category),
      level: level(l.category),
      keys: [...new Set(l.keys)],
      newKeys: l.newKeys,
      targetWpm: l.targetWpm,
      targetAccuracy: l.targetAccuracy,
      url: l.url,
    })),
  });
}

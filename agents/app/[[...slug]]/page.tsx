import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DocView } from '@/components/DocView';
import { docs, getDoc } from '@/lib/content';
import { OG_IMAGE, SITE_NAME } from '@/lib/site';

// Every page is prerendered at build time; any other path is a real 404.
export const dynamicParams = false;

type Props = { params: Promise<{ slug?: string[] }> };

const pathOf = (slug?: string[]) => `/${(slug ?? []).join('/')}`;

export function generateStaticParams() {
  return docs.map((d) => ({ slug: d.path === '/' ? [] : d.path.slice(1).split('/') }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = getDoc(pathOf((await params).slug));
  if (!doc) return {};
  return {
    title: doc.title,
    description: doc.description,
    // replaces the layout's whole `alternates` object, so the llms.txt link is repeated here
    alternates: { canonical: doc.path, types: { 'text/plain': [{ url: '/llms.txt', title: 'llms.txt' }] } },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: doc.title,
      description: doc.description,
      url: doc.path,
      locale: 'en_US',
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: 'FrogType: free online typing test and practice' }],
    },
    twitter: { card: 'summary_large_image', title: doc.title, description: doc.description, images: [OG_IMAGE] },
  };
}

export default async function Page({ params }: Props) {
  const doc = getDoc(pathOf((await params).slug));
  if (!doc) notFound();
  return <DocView doc={doc} />;
}

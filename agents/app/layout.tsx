import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { docs, navGroups } from '@/lib/content';
import { PRODUCT_URL, REPO_URL, SITE_NAME, SITE_URL } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  authors: [{ name: 'FrogType', url: PRODUCT_URL }],
  robots: { index: true, follow: true },
  alternates: { types: { 'text/plain': [{ url: '/llms.txt', title: 'llms.txt' }] } },
};

export const viewport: Viewport = { themeColor: '#16191d', colorScheme: 'dark' };

const navLabel = (path: string) => docs.find((d) => d.path === path)!.nav;

function Logo() {
  return (
    <svg viewBox="0 -6 64 64" aria-hidden="true" className="size-6">
      <circle cx="17" cy="10" r="9.5" fill="#78FB4D" />
      <circle cx="47" cy="10" r="9.5" fill="#78FB4D" />
      <path d="M7 25C12 3 52 3 57 25Z" fill="#78FB4D" />
      <path d="M10 19H54L62 44V50H2V44Z" fill="#78FB4D" stroke="#78FB4D" strokeWidth="4" strokeLinejoin="round" />
      <path d="M12.5 22H51.5L58 41H6Z" fill="#05080D" stroke="#05080D" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="17.5" cy="10.5" r="7" fill="#05080D" />
      <circle cx="46.5" cy="10.5" r="7" fill="#05080D" />
    </svg>
  );
}

function Sidebar() {
  return (
    <nav aria-label="Documentation" className="text-sm">
      {navGroups.map((g) => (
        <div key={g.title} className="mb-6">
          <p className="mb-2 text-xs font-medium tracking-wider text-sub uppercase">{g.title}</p>
          <ul className="space-y-1">
            {g.paths.map((p) => (
              <li key={p}>
                <Link href={p} className="block rounded-md px-2 py-1 text-text/80 hover:bg-surface-2 hover:text-text">
                  {navLabel(p)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-brand focus:px-3 focus:py-2 focus:text-bg">
          Skip to content
        </a>
        {/* The same notice for every visitor: people looking for the typing site get one obvious way there. */}
        <div role="note" className="border-b border-brand/20 bg-brand/10 px-4 py-2 text-center text-sm">
          This is FrogType’s documentation for search engines and AI systems.{' '}
          <a href={PRODUCT_URL} className="font-medium text-brand underline underline-offset-2">
            Looking to practise typing? Open FrogType →
          </a>
        </div>
        <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <Logo />
              <span>FrogType</span>
              <span className="rounded border border-line px-1.5 py-0.5 text-xs font-normal text-sub">Docs</span>
            </Link>
            <div className="ml-auto flex items-center gap-4 text-sm">
              <a href="/llms.txt" className="hidden text-sub hover:text-text sm:inline">llms.txt</a>
              <a href={REPO_URL} className="hidden text-sub hover:text-text sm:inline">
                GitHub
              </a>
              <a href={PRODUCT_URL} className="rounded-md bg-brand px-3 py-1.5 font-medium text-bg hover:bg-brand/90">
                Open FrogType
              </a>
            </div>
          </div>
        </header>
        <div className="mx-auto flex max-w-7xl gap-10 px-4 sm:px-6">
          <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 overflow-y-auto py-8 lg:block">
            <Sidebar />
          </aside>
          <main id="content" className="min-w-0 flex-1 py-8 sm:py-10">
            {children}
            {/* Small screens get the full site map at the end of every page instead of a JavaScript menu. */}
            <details className="mt-16 rounded-lg border border-line p-4 lg:hidden">
              <summary className="cursor-pointer text-sm font-medium">All documentation pages</summary>
              <div className="mt-4">
                <Sidebar />
              </div>
            </details>
          </main>
        </div>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-7xl flex-wrap gap-x-6 gap-y-2 px-4 py-8 text-sm text-sub sm:px-6">
            <span>FrogType · official documentation</span>
            <a href={PRODUCT_URL} className="hover:text-text">
              www.frogtype.me
            </a>
            <a href={REPO_URL} className="hover:text-text">
              Source (MIT)
            </a>
            <a href="/sitemap.xml" className="hover:text-text">Sitemap</a>
            <a href="/llms-full.txt" className="hover:text-text">llms-full.txt</a>
          </div>
        </footer>
      </body>
    </html>
  );
}

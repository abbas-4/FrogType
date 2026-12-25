import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const dynamic = 'force-static';

/** Licences of the packages whose code or CSS this site sends to browsers, read from the installed packages at build time. */
const FILES = {
  next: 'license.md',
  react: 'LICENSE',
  'react-dom': 'LICENSE',
  scheduler: 'LICENSE',
  '@swc/helpers': 'LICENSE',
  tailwindcss: 'LICENSE',
};

export function GET() {
  const text = Object.entries(FILES).map(([name, file]) => `## ${name}\n\n${readFileSync(join(process.cwd(), 'node_modules', name, file), 'utf8').trim()}\n`);
  return new Response(`# Third-party licences\n\n${text.join('\n')}`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

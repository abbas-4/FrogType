import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';

export const PORT = 3111;
let server: ChildProcess | undefined;

export async function setup() {
  if (!existsSync('.next/BUILD_ID')) throw new Error('No production build: run `npm run build` first (or `npm run verify`).');
  server = spawn('node_modules/.bin/next', ['start', '-p', String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(`http://localhost:${PORT}/robots.txt`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error('next start did not come up');
}

export function teardown() {
  server?.kill();
}

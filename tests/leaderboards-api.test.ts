import { describe, expect, it, vi } from 'vitest';
import { BOARDS, MARKER, buildPage, cleanRows, loadBoards, renderBoards } from '../api/leaderboards';

const NOW = new Date('2026-12-07T12:00:00Z');
const TEMPLATE = `<html><head><meta charset="UTF-8" /></head><body><div id="root"><main><h1>Typing leaderboards</h1>${MARKER}</main></div></body></html>`;
const ENV = { url: 'https://example.supabase.co', key: 'anon-key' };
const row = (over: Record<string, unknown> = {}) => ({
  rank: 1, username: 'real_player', wpm: 88.25, accuracy: 97.5, mode: 'time', mode2: 60, duration_ms: 60000, created_at: '2026-12-01T09:30:00+00:00', ...over,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const silenceErrors = () => vi.spyOn(console, 'error').mockImplementation(() => {});

describe('cleanRows', () => {
  it('keeps only rank, username, wpm, accuracy and date', () => {
    expect(cleanRows([row({ email: 'secret@example.com', user_id: 'uuid-1' })])).toEqual([
      { rank: 1, username: 'real_player', wpm: 88.25, accuracy: 97.5, date: '2026-12-01' },
    ]);
  });

  it('drops demo rows and malformed rows instead of rendering them', () => {
    const rows = cleanRows([row({ seeded: true }), row({ wpm: 'NaN' }), row({ username: 42 }), row({ created_at: 'not a date' }), null, 'x', row({ username: 'ok' })]);
    expect(rows.map((r) => r.username)).toEqual(['ok']);
  });

  it('rejects a response that is not a list', () => {
    expect(() => cleanRows({ message: 'error' })).toThrow();
  });
});

describe('renderBoards', () => {
  it('escapes usernames so data cannot inject HTML', () => {
    const evil = `<script>alert(1)</script>"' onmouseover=x &amp;`;
    const html = renderBoards([{ mode: 'time', mode2: 60, rows: cleanRows([row({ username: evil })]) }], NOW);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain(`"' onmouseover`);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39; onmouseover=x &amp;amp;');
  });

  it('renders an accessible table per board and says demo rows are excluded', () => {
    const html = renderBoards([{ mode: 'time', mode2: 60, rows: cleanRows([row()]) }, { mode: 'words', mode2: 10, rows: [] }], NOW);
    expect(html).toContain('<h2>time 60</h2>');
    expect(html).toContain('<th scope="col">Player</th>');
    expect(html).toContain('<td>real_player</td><td>88.3</td><td>97.5%</td>');
    expect(html).toContain('<h2>words 10</h2><p>No verified results yet.</p>');
    expect(html).toContain('Sample (demo) rows shown in the app are not included.');
  });
});

describe('loadBoards', () => {
  it('asks the public RPC for the global top 10 of every board with the anon key only', async () => {
    const fetchImpl = vi.fn(async () => json([row()]));
    const boards = await loadBoards('https://example.supabase.co/some/path', 'anon-key', fetchImpl as unknown as typeof fetch);
    expect(boards).toHaveLength(BOARDS.length);
    expect(fetchImpl).toHaveBeenCalledTimes(BOARDS.length);
    for (const [url, init] of fetchImpl.mock.calls as unknown as [string, RequestInit][]) {
      expect(url).toBe('https://example.supabase.co/rest/v1/rpc/get_leaderboard');
      expect(JSON.parse(init.body as string)).toMatchObject({ p_scope: 'global', p_limit: 10 });
      expect(init.headers).toMatchObject({ apikey: 'anon-key', Authorization: 'Bearer anon-key' });
    }
  });

  it('caps each board at 10 rows even if the API sends more', async () => {
    const many = Array.from({ length: 30 }, (_, i) => row({ rank: i + 1, username: `p${i}` }));
    const boards = await loadBoards(ENV.url, ENV.key, (async () => json(many)) as unknown as typeof fetch);
    expect(boards[0]!.rows).toHaveLength(10);
  });
});

describe('buildPage', () => {
  it('writes the rankings at the marker and caches for 5 minutes', async () => {
    const { html, ttl } = await buildPage(TEMPLATE, ENV, (async () => json([row()])) as unknown as typeof fetch, NOW);
    expect(ttl).toBe(300);
    expect(html).not.toContain(MARKER);
    expect(html).toContain('<td>real_player</td>');
    expect(html.indexOf('<h1>')).toBeLessThan(html.indexOf('<td>real_player</td>'));
  });

  it('cannot be broken by $-replacement patterns in data', async () => {
    const { html } = await buildPage(TEMPLATE, ENV, (async () => json([row({ username: "$'$&$`" })])) as unknown as typeof fetch, NOW);
    expect(html).toContain("<td>$&#39;$&amp;$`</td>");
    expect(html.match(/<\/html>/g)).toHaveLength(1);
  });

  it.each([
    ['Supabase is down', async () => json({ message: 'unavailable' }, 503)],
    ['the request fails', async () => Promise.reject(new TypeError('fetch failed'))],
    ['the response is not a list', async () => json({ rows: [] })],
  ])('falls back to the static page, cached for 1 minute, when %s', async (_, impl) => {
    const errors = silenceErrors();
    const { html, ttl } = await buildPage(TEMPLATE, ENV, impl as unknown as typeof fetch, NOW);
    expect(html).toBe(TEMPLATE);
    expect(ttl).toBe(60);
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
  });

  it('falls back without calling anything when Supabase is not configured', async () => {
    const errors = silenceErrors();
    const fetchImpl = vi.fn();
    expect((await buildPage(TEMPLATE, {}, fetchImpl as unknown as typeof fetch, NOW)).html).toBe(TEMPLATE);
    expect(fetchImpl).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('refuses a template without exactly one marker', async () => {
    await expect(buildPage('<html></html>', ENV)).rejects.toThrow(MARKER);
  });
});

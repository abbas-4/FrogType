import { expect, test, type Page } from '@playwright/test';

async function wordsOnScreen(page: Page, n = Infinity): Promise<string[]> {
  await page.getByTestId('words').locator('.word').first().waitFor(); // lazy routes render after navigation
  const all = await page.getByTestId('words').locator('.word').allTextContents();
  return all.slice(0, n);
}

async function typeText(page: Page, text: string, delay = 70) {
  await page.getByTestId('typing-input').focus();
  await page.keyboard.type(text, { delay });
}

test('typing test is the landing page and starts on first key', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('words')).toBeVisible();
  await expect(page.getByTestId('progress')).toHaveText('30');
  const [first, second] = await wordsOnScreen(page, 2);
  await typeText(page, `${first} ${second!.slice(0, 2)}`);
  // only the words and the timer stay on screen while typing
  await expect(page.getByTestId('progress')).toBeVisible();
  await expect(page.getByTestId('live-wpm')).toHaveCount(0);
  await expect(page.getByRole('banner')).toBeHidden();
  await expect(page.getByRole('contentinfo')).toBeHidden();
  // caret sits on the next untyped letter (regression: offsets were once double-counted)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const caret = document.querySelector('.caret')!.getBoundingClientRect();
        const next = document.querySelector('[data-active]')!.children[2]!.getBoundingClientRect();
        return Math.abs(caret.left - next.left);
      }),
    )
    .toBeLessThan(2);
});

test('words mode completes, shows results and persists to statistics', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'words' }).click();
  await page.getByRole('radio', { name: '10', exact: true }).click();
  const words = await wordsOnScreen(page, 10);
  expect(words).toHaveLength(10);
  await typeText(page, words.join(' '), 90);
  await expect(page.getByTestId('results')).toBeVisible();
  await expect(page.getByTestId('result-acc')).toHaveText('100%');
  const wpm = Number(await page.getByTestId('result-wpm').textContent());
  expect(wpm).toBeGreaterThan(30);
  expect(wpm).toBeLessThan(300);

  await page.getByRole('link', { name: 'View statistics' }).click();
  await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();
  await page.reload();
  await expect(page.locator('table tbody tr')).toHaveCount(1);
  await expect(page.getByText('words 10')).toBeVisible();
});

test('a low-accuracy test shows full results, survives stray keys, saves, and restarts with Tab then Enter', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'words' }).click();
  await page.getByRole('radio', { name: '10', exact: true }).click();
  const words = await wordsOnScreen(page, 10);
  await typeText(page, words.map((w) => 'q'.repeat(w.length)).join(' ') + ' ', 90);
  const results = page.getByTestId('results');
  await expect(results).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(Number.parseInt((await page.getByTestId('result-acc').textContent())!)).toBeLessThan(50);
  await expect(results.getByText('consistency')).toBeVisible();

  // keys typed out of momentum after the finish never trigger an action
  await page.keyboard.type('asdf ', { delay: 30 });
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(results).toBeVisible();
  await expect(page.getByText('Tab → Enter to restart')).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Restart test' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(results).toHaveCount(0);
  expect(await wordsOnScreen(page, 10)).toEqual(words);

  await page.goto('/stats');
  await expect(page.locator('table tbody tr')).toHaveCount(1);
});

test('results icons repeat the same passage and start a new one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'words' }).click();
  await page.getByRole('radio', { name: '10', exact: true }).click();
  const first = await wordsOnScreen(page, 10);
  await typeText(page, first.join(' '), 40);
  await page.getByRole('button', { name: 'Restart test' }).click();
  expect(await wordsOnScreen(page, 10)).toEqual(first);
  await typeText(page, first.join(' '), 40);
  await page.getByRole('button', { name: 'Next test' }).click();
  expect(await wordsOnScreen(page, 10)).not.toEqual(first);
});

test('time mode ends automatically when the timer runs out', async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto('/');
  await page.getByRole('radio', { name: '15', exact: true }).click();
  await typeText(page, (await wordsOnScreen(page, 4)).join(' '));
  await expect(page.getByTestId('results')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('time 15s')).toBeVisible();
});

test('tab restarts the test', async ({ page }) => {
  await page.goto('/');
  await typeText(page, 'xyz');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('words').locator('.text-error')).toHaveCount(0);
  await expect(page.getByRole('banner')).toBeVisible();
});

test('settings persist across reloads', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Lily (light)' }).click();
  await page.getByRole('radio', { name: 'Block' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'lily');
  await expect(page.getByRole('radio', { name: 'Block' })).toHaveAttribute('aria-checked', 'true');
});

test('passing a lesson marks it complete and awards XP', async ({ page }) => {
  await page.goto('/lessons/home-1');
  await expect(page.getByRole('heading', { level: 2, name: 'How to practise' })).toBeVisible();
  await expect(page.getByText(/^This lesson uses the left hand alone: pinky on A/)).toBeVisible();
  const text = (await wordsOnScreen(page)).join(' ');
  await typeText(page, text, 80);
  await expect(page.getByTestId('results')).toBeVisible();
  // completion state lives in the lesson header; results carry the XP badge and no verdict box or Next link
  await expect(page.getByText('· passed')).toBeVisible();
  await expect(page.getByTestId('results').getByText(/\+\d+ XP/)).toBeVisible();
  // the first lesson also unlocks Student (and First Hop): each gets its own unlock card
  await expect(page.getByTestId('achievement-toast').filter({ hasText: 'Student' })).toBeVisible();
  await expect(page.getByText(/Lesson passed/)).toHaveCount(0);
  await expect(page.getByText(/Not yet|Invalid test/)).toHaveCount(0);
  await expect(page.getByTestId('results').getByRole('link', { name: /Next:/ })).toHaveCount(0);
  // Next moves on to the following lesson with its own text
  await page.getByRole('button', { name: 'Next test' }).click();
  await expect(page).toHaveURL(/\/lessons\/home-2$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Right hand home');
  expect((await wordsOnScreen(page)).join(' ')).not.toBe(text);
  await page.getByRole('link', { name: 'All lessons' }).click();
  await expect(page.getByRole('link', { name: /Left hand home/ }).getByLabel('Passed')).toBeVisible();
  await expect(page.getByRole('link', { name: /Left hand home/ })).toHaveAttribute('data-completed', 'true');
  await expect(page.getByRole('link', { name: /Right hand home/ })).not.toHaveAttribute('data-completed');
  // completion survives a reload
  await page.reload();
  await expect(page.getByRole('link', { name: /Left hand home/ })).toHaveAttribute('data-completed', 'true');
});

test('the lesson keyboard lights the next key, flags mistakes, and fits a phone', async ({ page }) => {
  await page.goto('/lessons/caps-1');
  const text = (await wordsOnScreen(page)).join(' ');
  const lit = page.locator('[data-state="target"], [data-state="fix"]');
  // capitals: the letter plus the other hand's Shift
  await expect(page.locator('[data-state="shift"]')).toHaveCount(1);
  await expect(page.getByTestId('key-hint')).toHaveText(/^Capital /);
  await typeText(page, text.slice(0, 1));
  await expect(page.locator('[data-state="shift"]')).toHaveCount(0);
  await expect(lit).toHaveAttribute('data-key', 'Space'); // the lesson opens with single capitals: A S D ...
  await typeText(page, '#');
  await expect(lit).toHaveAttribute('data-key', 'Backspace');
  await page.keyboard.press('Backspace');
  await typeText(page, text.slice(1), 80);
  await expect(page.getByTestId('results')).toBeVisible();
  await expect(page.getByTestId('results').getByText(/\+\d+ XP/)).toBeVisible();

  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/lessons/home-1');
  const kb = page.getByTestId('keyboard');
  await expect(kb).toBeVisible();
  expect((await kb.boundingBox())!.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: 'Hide keyboard' }).click();
  await expect(kb).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Show keyboard' })).toBeVisible();
});

test('online features explain they need configuration instead of faking data', async ({ page }) => {
  await page.goto('/leaderboards');
  await expect(page.getByText(/no rankings are shown/)).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByText(/Accounts are not configured/)).toBeVisible();
});

test('keyboard users can reach every page', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Lessons', 'Leaderboards']) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  // Profile and Settings live in the account menu on desktop, for guests too.
  for (const name of ['Profile', 'Settings']) {
    await page.getByRole('button', { name: 'Account', exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.locator('#account-menu').getByRole('link', { name }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  // Statistics and Achievements live behind the profile page's preview cards.
  for (const [link, heading] of [['All statistics', 'Statistics'], [/^See all \d+$/, 'Achievements']] as const) {
    await page.goto('/profile');
    await page.getByRole('link', { name: link }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
});

test('the top tabs keep their size on every page and the bubble slides to the clicked one', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main' });
  const bubble = page.getByTestId('nav-bubble');
  await page.evaluate(() => document.fonts.ready);
  const size = () => nav.evaluate((el: HTMLElement) => [el.offsetWidth, el.offsetHeight]);
  const before = await size();
  for (const name of ['Leaderboards', 'Lessons', 'Test']) {
    const slid = bubble.evaluate((el) => new Promise((done) => el.addEventListener('transitionrun', () => done(true), { once: true })));
    await nav.getByRole('link', { name }).click();
    expect(await slid).toBe(true);
    await expect
      .poll(async () => Math.abs((await bubble.boundingBox())!.x - (await nav.getByRole('link', { name }).boundingBox())!.x))
      .toBeLessThan(1);
    expect(await size()).toEqual(before);
  }
});

test('the header loads its own Roboto Mono, and nothing outside the header uses it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('words')).toBeVisible();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const uses = (el: Element) => getComputedStyle(el).fontFamily.includes('FrogType Header');
    const header = document.querySelector('header')!;
    return {
      loaded: [...document.fonts].some((f) => f.family.includes('FrogType Header') && f.status === 'loaded'),
      header: [...header.querySelectorAll('a, button')].every(uses),
      outside: [...document.body.querySelectorAll('*')].filter((el) => !header.contains(el) && uses(el)).length,
    };
  });
  expect(fonts).toEqual({ loaded: true, header: true, outside: 0 });
});

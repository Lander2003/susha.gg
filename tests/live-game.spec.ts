import { expect, test } from '@playwright/test';

async function openPlayer(page: import('@playwright/test').Page) {
  await page.route('**/getPlayer?**', route => route.fulfill({ json: {
    puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null, rankedFlex: null,
    profile: null, simplifiedMatches: [], pagination: { start: 0, count: 0, nextStart: 0, hasMore: false },
  } }));
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await page.getByRole('button', { name: 'Live Game' }).click();
}

test('only checks on demand, shows an active game and keeps the result across tabs', async ({ page }) => {
  let requests = 0;
  await page.route('https://ddragon.leagueoflegends.com/api/versions.json', route => route.fulfill({ json: ['16.24.1'] }));
  await page.route('**/data/en_US/champion.json', route => route.fulfill({ json: { data: {
    Ahri: { key: '103', name: 'Ahri', image: { full: 'Ahri.png' } },
    Zed: { key: '238', name: 'Zed', image: { full: 'Zed.png' } },
  } } }));
  await page.route('**/img/champion/*.png', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }));
  await page.route('**/live-game?**', async route => {
    requests++;
    await new Promise(resolve => setTimeout(resolve, 300));
    const now = Date.now();
    await route.fulfill({ json: { status: 'active', queueId: 420, gameMode: 'CLASSIC', elapsedSeconds: 640,
      participants: [{ teamId: 100, championId: 103, riotId: 'Example#EUW', isSearchedPlayer: true, isBot: false },
        { teamId: 200, championId: 238, riotId: null, isSearchedPlayer: false, isBot: false }],
      checkedAt: new Date(now).toISOString(), refreshAt: new Date(now + 5000).toISOString() } });
  });
  await openPlayer(page);
  expect(requests).toBe(0);
  await page.getByRole('button', { name: 'Check live game' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Checking for an active game' })).toBeVisible();
  await expect(page.getByText('In a game', { exact: true })).toBeVisible();
  await expect(page.getByText('Ranked Solo/Duo', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Estimated game time')).toBeVisible();
  const timer = page.locator('.live-game-details dd').last();
  await expect(timer).toContainText('10:');
  const initialTime = await timer.textContent();
  await expect.poll(() => timer.textContent()).not.toBe(initialTime);
  await expect(page.getByRole('heading', { name: 'Blue team' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Red team' })).toBeVisible();
  await expect(page.locator('.live-team').first()).toContainText('Example#EUW');
  await expect(page.locator('.live-team').first()).toContainText('Ahri');
  await expect(page.locator('.live-team').last()).toContainText('Anonymous player');
  await expect(page.locator('.live-team').last()).toContainText('Zed');
  await expect(page.locator('.live-team .is-searched')).toContainText('Searched');
  await expect.poll(() => page.locator('.live-team img').first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByRole('button', { name: /Check again in/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Match history' }).click();
  await page.getByRole('button', { name: 'Live Game' }).click();
  await expect(page.getByText('In a game', { exact: true })).toBeVisible();
  expect(requests).toBe(1);
  await expect(page.getByRole('button', { name: 'Refresh status' })).toBeEnabled({ timeout: 8000 });
  await page.getByRole('button', { name: 'Refresh status' }).click();
  await expect.poll(() => requests).toBe(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('shows no active game separately from an error and respects the retry cooldown', async ({ page }) => {
  let requests = 0;
  await page.route('**/live-game?**', async route => {
    requests++;
    if (requests === 1) {
      const now = Date.now();
      await route.fulfill({ json: { status: 'not_found', queueId: null, gameMode: null, elapsedSeconds: null, participants: null,
        checkedAt: new Date(now).toISOString(), refreshAt: new Date(now + 500).toISOString() } });
    } else await route.fulfill({ status: 429, headers: { 'Retry-After': '60', 'Access-Control-Expose-Headers': 'Retry-After' }, json: { error: 'Busy' } });
  });
  await openPlayer(page);
  await page.getByRole('button', { name: 'Check live game' }).click();
  await expect(page.getByText('No active game found')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh status' })).toBeEnabled({ timeout: 4000 });
  await page.getByRole('button', { name: 'Refresh status' }).click();
  await expect(page.getByRole('alert')).toContainText('Too many requests');
  await expect(page.getByRole('alert')).toContainText('last successful check');
  await expect(page.getByText('No active game found')).toBeVisible();
  await expect(page.getByRole('button', { name: /Check again in/ })).toBeDisabled();
  expect(requests).toBe(2);
});

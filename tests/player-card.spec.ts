import { expect, test } from '@playwright/test';

const makeMatch = (id: string, queueId: number, win: boolean) => {
  const player = { puuid: 'player', gameName: 'Example', gameTag: 'EUW', champion: 'Ahri', kills: 1, deaths: 1, assists: 1, win, role: 'MIDDLE', teamId: 100, cs: 100 };
  return { matchId: id, duration: 1800, queueId, searchedPlayer: player, players: [player] };
};
const rankedSolo = { tier: 'GOLD', rank: 'I', lp: 12, wins: 20, losses: 10, totalGames: 30 };
const rankedFlex = { tier: 'EMERALD', rank: 'II', lp: 42, wins: 8, losses: 6, totalGames: 14 };

test('profile, Flex and Solo/Duo form use the right data as more matches load', async ({ page }) => {
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'player', gameName: 'TrueLander12', gameTag: 'EUW', region: 'EUW', rankedSolo, rankedFlex,
    profile: { profileIconId: 29, summonerLevel: 512 }, simplifiedMatches: [makeMatch('1', 420, true), makeMatch('2', 450, false), makeMatch('3', 420, false), makeMatch('4', 440, true), makeMatch('5', 420, true)],
    pagination: { start: 0, count: 5, nextStart: 5, hasMore: true } } }));
  await page.route('**/getMatches?**', route => route.fulfill({ json: { simplifiedMatches: [makeMatch('6', 420, false), makeMatch('7', 420, true), makeMatch('8', 420, true)],
    pagination: { start: 5, count: 3, nextStart: 8, hasMore: false } } }));
  await page.route('https://ddragon.leagueoflegends.com/api/versions.json', route => route.fulfill({ json: ['16.24.1', 'lolpatch_7.20'] }));
  await page.route('**/img/profileicon/29.png', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  const profile = page.locator('.player-info');
  const icon = profile.locator('.profile-icon img');
  await expect(icon).toBeVisible();
  await expect.poll(() => icon.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  await expect(profile).toContainText('Level 512');
  await expect(profile.getByRole('heading', { name: 'TrueLander12' })).toBeVisible();
  expect(await profile.evaluate(element => getComputedStyle(element).position)).toBe('static');
  expect(await profile.locator('h1').evaluate(element => element.getBoundingClientRect().height <= parseFloat(getComputedStyle(element).lineHeight) * 1.2)).toBe(true);
  expect(await page.locator('.match-stats div').nth(1).locator('dd').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('player-card-desktop.png'), fullPage: true });
  await expect(profile).toContainText('GOLD I');
  await expect(profile).toContainText('EMERALD II · 42 LP');
  const form = profile.locator('.recent-ranked-form');
  await expect(form.locator('li')).toHaveText(['W', 'L', 'W']);
  await expect(form).toContainText('3 Solo/Duo games from 5 loaded matches');
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(form.locator('li')).toHaveText(['W', 'L', 'W', 'L', 'W']);
  await expect(form).toContainText('5 Solo/Duo games from 8 loaded matches');
  await page.getByLabel('Match history filters').getByLabel('Queue').selectOption('450');
  await expect(form.locator('li')).toHaveCount(5);
  for (const width of [1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await profile.evaluate(element => getComputedStyle(element).position)).toBe('static');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('player-card-mobile.png'), fullPage: true });
});

test('missing profiles, absent ranks and zero ranked games have clear fallbacks', async ({ page }) => {
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null, rankedFlex: null,
    profile: null, simplifiedMatches: [makeMatch('1', 450, true)], pagination: { start: 0, count: 1, nextStart: 1, hasMore: false } } }));
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  const profile = page.locator('.player-info');
  await expect(profile).toContainText('Level unavailable');
  await expect(profile).toContainText('No current Solo/Duo rank');
  await expect(profile.locator('.ranked-flex')).toContainText('Unranked');
  await expect(profile).toContainText('No Solo/Duo games among 1 loaded match.');
  await expect(profile).not.toContainText('NaN');
});

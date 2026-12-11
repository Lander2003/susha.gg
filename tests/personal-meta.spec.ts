import { test, expect } from '@playwright/test';

const url = process.env.META_TEST_URL || 'http://localhost:5173';
const stats = { games: 10, wins: 6, losses: 4, winRate: 60, kda: 3.1,
  deathsPerGame: 3, csPerMinute: 7, killParticipation: 55, visionPerMinute: 0.8,
  damagePerMinute: 650, goldPerMinute: 400 };
const emptyStats = { ...stats, games: 0, wins: 0, losses: 0, winRate: null };
const recentStats = { ...stats, games: 5, wins: 2, losses: 3, winRate: 40, deathsPerGame: 6, csPerMinute: 5 };
const earlierStats = { ...stats, games: 5, wins: 4, losses: 1, winRate: 80, deathsPerGame: 3, csPerMinute: 7 };
const player = { puuid: 'Example', gameName: 'Example', gameTag: 'EUW', champion: 'Ahri', kills: 5, deaths: 6, assists: 5, win: false, role: 'MIDDLE', teamId: 100, cs: 150 };
const reviewGame = (i: number, overrides = {}) => ({ matchId: `match-${i}`, champion: 'Ahri', role: 'MIDDLE', win: false, kills: 5, deaths: 6, assists: 5, minutes: 30, cs: 150, playedAt: 1789200000000, players: [player], ...overrides });
const report = (nextCount: number | null) => ({
  overall: stats, recent: stats, previous: emptyStats, primaryRole: 'MIDDLE',
  roles: [{ ...stats, role: 'MIDDLE' }, { ...stats, games: 1, role: 'UTILITY' }],
  champions: [{ ...stats, champion: 'Ahri', role: 'MIDDLE', recent: recentStats, previous: earlierStats },
    { ...stats, games: 1, wins: 0, losses: 1, winRate: 0, champion: 'Zed', role: 'MIDDLE', recent: { ...recentStats, games: 1 }, previous: emptyStats },
    { ...stats, games: 1, wins: 0, losses: 1, winRate: 0, champion: 'Zed', role: 'UTILITY', recent: { ...recentStats, games: 1 }, previous: emptyStats }],
  games: [reviewGame(1, { deaths: 10 }), reviewGame(2), reviewGame(3), reviewGame(4), reviewGame(5),
    reviewGame(6, { champion: 'Zed', role: 'UTILITY' }), reviewGame(7, { champion: 'Zed', role: 'MIDDLE' })],
  patches: ['16.17'], scanned: 10, excluded: 0, available: 20, nextCount,
  generatedAt: '2026-09-12T12:00:00.000Z', region: 'EUW', days: 90,
});

test('older-only picks stay reviewable and support farming is not flagged', async ({ page }) => {
  const data = report(null);
  data.roles = [{ ...stats, role: 'MIDDLE' }, { ...stats, role: 'UTILITY' }];
  data.champions = [
    { ...stats, champion: 'Ahri', role: 'MIDDLE', recent: recentStats, previous: earlierStats },
    { ...stats, champion: 'Zed', role: 'UTILITY', recent: { ...recentStats, deathsPerGame: 3 }, previous: earlierStats },
    { ...stats, champion: 'Lux', role: 'UTILITY', recent: emptyStats, previous: { ...earlierStats, games: 1 } },
  ];
  data.games = [...Array.from({ length: 20 }, (_, i) => reviewGame(i)), reviewGame(20, { champion: 'Lux', role: 'UTILITY' })];
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'Example', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [], pagination: { start: 0, count: 0, nextStart: 0, hasMore: false } } }));
  await page.route('**/personal-meta?**', route => route.fulfill({ json: data }));
  await page.goto(url);
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await page.getByRole('button', { name: 'Personal Meta', exact: true }).click();
  await page.getByRole('button', { name: 'Analyze my ranked games' }).click();
  await page.getByRole('button', { name: 'Improvement plan', exact: true }).click();
  await page.locator('.meta-selection').getByLabel('Role').selectOption('UTILITY');
  await expect(page.getByText('No large change in these measures', { exact: false })).toBeVisible();
  await expect(page.getByText('CS per minute decreased.')).not.toBeVisible();
  await page.locator('.meta-selection').getByLabel('Champion').selectOption('Lux');
  await expect(page.getByText('Not enough games for a comparison yet:', { exact: false })).toBeVisible();
  await expect(page.getByText('Here are earlier games from the analyzed sample.', { exact: false })).toBeVisible();
  await expect(page.locator('.meta-review-game')).toHaveCount(1);
});

test('match history is default; analysis preserves partial results and supports retry and all views', async ({ page }) => {
  let attempts = 0;
  const counts: string[] = [];
  await page.route('**/getPlayer?**', route => {
    const name = new URL(route.request().url()).searchParams.get('gameid')!.split('#')[0];
    return route.fulfill({ json: { puuid: name, gameName: name, gameTag: 'EUW', region: 'EUW', rankedSolo: null,
      simplifiedMatches: [], pagination: { start: 0, count: 0, nextStart: 0, hasMore: false } } });
  });
  await page.route('**/personal-meta?**', route => {
    const count = new URL(route.request().url()).searchParams.get('count')!;
    counts.push(count);
    attempts++;
    if (attempts === 2) return route.fulfill({ status: 429, json: { error: 'Analysis is busy. Try continuing shortly.' } });
    return new Promise(resolve => setTimeout(resolve, attempts === 1 ? 150 : 0)).then(() => route.fulfill({ json: report(count === '10' ? 20 : null) }));
  });
  await page.goto(url);
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await expect(page.getByRole('heading', { name: 'Recent matches' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Analyze my ranked games' })).not.toBeVisible();
  expect(attempts).toBe(0);
  await page.getByRole('button', { name: 'Personal Meta', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Analyze my ranked games' })).toBeVisible();
  await page.getByRole('button', { name: 'Analyze my ranked games' }).click();
  await expect(page.locator('.meta-loading')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('personal-meta-loading.png'), fullPage: true });
  await expect(page.getByRole('alert')).toContainText('Analysis is busy');
  await expect(page.getByRole('heading', { name: 'Ahri: 6 wins in 10 games' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue analysis' }).click();
  await expect(page.locator('.meta-coverage')).toContainText('Analysis complete');
  expect(counts).toEqual(['10', '20', '20']);
  await page.getByRole('button', { name: 'Statistics', exact: true }).click();
  await expect(page.locator('.meta-table').first()).toContainText('Ahri');
  await page.getByRole('button', { name: 'Improvement plan', exact: true }).click();
  await expect(page.getByText('Deaths increased.')).toBeVisible();
  await expect(page.getByText('CS per minute decreased.')).toBeVisible();
  await expect(page.locator('.meta-review-game')).toHaveCount(3);
  await expect(page.locator('.meta-review-game').first()).toContainText('5 / 10 / 5');
  await page.locator('.meta-review-game').first().getByRole('button', { name: 'Show players' }).click();
  await expect(page.locator('.meta-review-game').first().getByText('Searched')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('review-games-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath('review-games-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('.meta-selection').getByLabel('Champion').selectOption('Zed');
  await expect(page.getByRole('heading', { name: 'Zed in Mid: patterns to investigate' })).toBeVisible();
  await expect(page.getByText('Not enough games for a comparison yet:', { exact: false })).toBeVisible();
  await page.locator('.meta-selection').getByLabel('Role').selectOption('UTILITY');
  await expect(page.getByRole('heading', { name: 'Zed in Support: patterns to investigate' })).toBeVisible();
  await expect(page.getByText('Not enough games for a comparison yet:', { exact: false })).toBeVisible();
  await expect(page.getByText('CS per minute decreased.')).not.toBeVisible();
  expect(attempts).toBe(3);
  await page.locator('.meta-selection').getByLabel('Role').selectOption('MIDDLE');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: test.info().outputPath('personal-meta-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath('personal-meta-mobile.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Statistics', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByLabel('Riot ID').fill('Another#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await expect(page.getByRole('heading', { name: 'Recent matches' })).toBeVisible();
  await page.getByRole('button', { name: 'Personal Meta', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Analyze my ranked games' })).toBeVisible();
  await expect(page.locator('.meta-coverage')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';

const makeMatch = (id: string, champion: string, role: string, win: boolean, queueId: number) => {
  const player = { puuid: 'player', gameName: 'Example', gameTag: 'EUW', champion,
    kills: 5, deaths: 3, assists: 7, win, role, teamId: 100, cs: 150 };
  return { matchId: id, duration: 1800, queueId, searchedPlayer: player, players: [player] };
};

test('filters loaded matches, combines choices and updates after loading more', async ({ page }) => {
  let matchRequests = 0;
  await page.route('**/getPlayer?**', route => route.fulfill({ json: {
    puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [makeMatch('1', 'Ahri', 'MIDDLE', true, 420), makeMatch('2', 'Zed', 'MIDDLE', false, 420), makeMatch('3', 'Ahri', '', false, 450)],
    pagination: { start: 0, count: 3, nextStart: 3, hasMore: true },
  } }));
  await page.route('**/getMatches?**', route => {
    matchRequests++;
    return route.fulfill({ json: { simplifiedMatches: [makeMatch('4', 'Ahri', 'MIDDLE', false, 420)],
      pagination: { start: 3, count: 1, nextStart: 4, hasMore: false } } });
  });
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  const filters = page.getByLabel('Match history filters');
  await expect(filters).toContainText('Showing 3 of 3 loaded matches');
  await filters.getByLabel('Queue').selectOption('420');
  await filters.getByLabel('Champion').selectOption('Ahri');
  await filters.getByLabel('Role').selectOption('MIDDLE');
  await filters.getByLabel('Result').selectOption('loss');
  await expect(page.getByText('No loaded matches match these filters.', { exact: false })).toBeVisible();
  expect(matchRequests).toBe(0);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(filters).toContainText('Showing 1 of 4 loaded matches');
  await expect(page.locator('.match-card-header')).toHaveCount(1);
  await expect(page.locator('.match-card-header')).toContainText('Ahri');
  expect(matchRequests).toBe(1);
  await filters.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.match-card-header')).toHaveCount(4);
  await filters.getByLabel('Role').selectOption('UNKNOWN');
  await expect(page.locator('.match-card-header')).toHaveCount(1);
  await expect(page.locator('.match-card-header')).toContainText('ARAM');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

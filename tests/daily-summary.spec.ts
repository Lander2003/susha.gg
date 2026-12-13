import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Europe/Budapest' });
const match = (id: string, champion: string, win: boolean, playedAt: number | null, queueId = 420) => {
  const player = { puuid: 'player', gameName: 'Example', gameTag: 'EUW', champion, kills: 5, deaths: 3, assists: 7, win, role: 'MIDDLE', teamId: 100, cs: 150 };
  return { matchId: id, duration: 1800, playedAt, queueId, searchedPlayer: player, players: [player] };
};

test('summarizes loaded matches by local date and updates for filters and pagination', async ({ page }) => {
  let moreRequests = 0;
  await page.route('**/getPlayer?**', route => route.fulfill({ json: {
    puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [match('1', 'Ahri', true, Date.parse('2026-12-11T23:30:00Z')), match('2', 'Zed', false, Date.parse('2026-12-12T10:00:00Z')), match('3', 'Ahri', true, Date.parse('2026-12-11T12:00:00Z'), 450), match('4', 'Zed', false, null)],
    pagination: { start: 0, count: 4, nextStart: 4, hasMore: true },
  } }));
  await page.route('**/getMatches?**', route => { moreRequests++; return route.fulfill({ json: {
    simplifiedMatches: [match('5', 'Ahri', true, Date.parse('2026-12-12T08:00:00Z'))],
    pagination: { start: 4, count: 1, nextStart: 5, hasMore: false },
  } }); });
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await expect(page.getByRole('heading', { name: 'Recent matches' })).toBeVisible();
  await expect(page.locator('.match-card-header')).toHaveCount(4);
  await page.getByRole('button', { name: 'Daily Sessions' }).click();
  const groups = page.locator('.daily-group');
  await expect(groups).toHaveCount(3);
  await expect(groups.nth(0).locator('.daily-summary')).toContainText('2 loaded games');
  await expect(groups.nth(0).locator('.daily-summary')).toContainText('1W / 1L');
  await expect(groups.nth(0).locator('.daily-summary')).toContainText('50% win rate');
  await expect(groups.nth(0).locator('.daily-summary')).toContainText('1h 0m playtime');
  await expect(groups.nth(0).locator('.daily-summary')).toContainText('2 Ranked Solo');
  await expect(groups.nth(0).locator('.match-card-header')).toHaveCount(0);
  await groups.nth(0).getByRole('button', { name: 'Show games' }).click();
  await expect(groups.nth(0).locator('.match-card-header')).toHaveCount(2);
  await groups.nth(0).locator('.match-card-header').first().getByRole('button', { name: 'Match details' }).click();
  await expect(groups.nth(0).locator('.match-details')).toBeVisible();
  await expect(groups.last()).toContainText('Date unavailable');
  await expect(groups.last().getByRole('button', { name: 'Add note' })).toHaveCount(0);
  const firstDay = groups.first();
  await expect(firstDay.locator('.daily-summary .daily-note-editor')).toBeVisible();
  await firstDay.getByRole('button', { name: 'Add note' }).click();
  await firstDay.getByLabel('Your note for this day').fill('Review lane positioning.');
  await firstDay.getByRole('button', { name: 'Save note' }).click();
  await expect(firstDay).toContainText('Review lane positioning.');
  await firstDay.getByRole('button', { name: 'Edit note' }).click();
  await firstDay.getByLabel('Your note for this day').fill('Discard this edit');
  await firstDay.getByRole('button', { name: 'Cancel' }).click();
  await expect(firstDay).toContainText('Review lane positioning.');
  expect(moreRequests).toBe(0);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(groups.nth(0).locator('.daily-summary')).toContainText('3 loaded games');
  await expect(groups.nth(0).locator('.daily-summary')).toContainText('Ahri ×2');
  expect(moreRequests).toBe(1);
  await page.getByLabel('Match history filters').getByLabel('Queue').selectOption('450');
  await expect(groups).toHaveCount(1);
  await expect(groups.first().locator('.daily-summary')).toContainText('1 loaded game');
  await expect(page.locator('.daily-note')).toContainText('filtered');
  await page.getByRole('button', { name: 'Match history' }).click();
  await expect(page.locator('.daily-group')).toHaveCount(0);
  await expect(page.locator('.match-card-header')).toHaveCount(1);
  await page.getByRole('button', { name: 'Daily Sessions' }).click();
  await page.getByLabel('Match history filters').getByRole('button', { name: 'Clear filters' }).click();
  await expect(groups.first()).toContainText('Review lane positioning.');
  await page.reload();
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await page.getByRole('button', { name: 'Daily Sessions' }).click();
  await expect(groups.first()).toContainText('Review lane positioning.');
  await expect(groups.nth(1)).not.toContainText('Review lane positioning.');
  await groups.first().getByRole('button', { name: 'Edit note' }).click();
  await groups.first().getByLabel('Your note for this day').fill('Practice CS.');
  await groups.first().getByRole('button', { name: 'Save note' }).click();
  await expect(groups.first()).toContainText('Practice CS.');
  await groups.first().getByRole('button', { name: 'Delete note' }).click();
  await expect(groups.first()).not.toContainText('Practice CS.');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('keeps the draft when browser storage rejects a save', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = function () { throw new DOMException('Storage full', 'QuotaExceededError'); };
  });
  await page.route('**/getPlayer?**', route => route.fulfill({ json: {
    puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [match('1', 'Ahri', true, Date.parse('2026-12-12T10:00:00Z'))],
    pagination: { start: 0, count: 1, nextStart: 1, hasMore: false },
  } }));
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await page.getByRole('button', { name: 'Daily Sessions' }).click();
  await page.getByRole('button', { name: 'Add note' }).click();
  await page.getByLabel('Your note for this day').fill('Keep this draft');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save');
  await expect(page.getByLabel('Your note for this day')).toHaveValue('Keep this draft');
});

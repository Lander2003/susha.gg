import { expect, test } from '@playwright/test';

const player = { puuid: 'player', gameName: 'Example', gameTag: 'EUW', champion: 'Ahri', kills: 5, deaths: 3, assists: 7, win: true, role: 'MIDDLE', teamId: 100, cs: 150 };
const match = { matchId: 'match-1', duration: 1800, playedAt: 1760000000000, queueId: 420, searchedPlayer: player, players: [player] };

test('saves and edits a game, preserves snapshots, and manages reviewed games', async ({ page }) => {
  let includeMatch = true;
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: includeMatch ? [match] : [], pagination: { start: 0, count: 1, nextStart: 1, hasMore: false } } }));
  async function search() { await page.getByLabel('Riot ID').fill('Example#EUW'); await page.getByRole('button', { name: 'Search user' }).click(); }
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await search();
  const row = page.locator('.match-card-header').first();
  await row.getByRole('button', { name: 'Save for review' }).click();
  await row.getByLabel('Why do you want to review this game?').fill('Check my first recall');
  await row.getByRole('button', { name: 'Save note' }).click();
  await expect(row.getByRole('button', { name: 'Saved · Edit note' })).toBeVisible();
  await page.getByRole('button', { name: 'Personal Meta', exact: true }).click();
  const list = page.locator('.saved-review-list');
  await expect(list).toContainText('Check my first recall');
  await list.getByRole('button', { name: 'Show details' }).click();
  await expect(list.locator('.match-players')).toBeVisible();
  await list.getByRole('button', { name: 'Edit note' }).click();
  await list.getByLabel('Why do you want to review this game?').fill('Review lane trades');
  await list.getByRole('button', { name: 'Save note' }).click();
  includeMatch = false;
  await page.reload(); await search();
  await page.getByRole('button', { name: 'Personal Meta', exact: true }).click();
  await expect(list).toContainText('Review lane trades');
  await expect(list).toContainText('Full details unavailable until this match is loaded');
  await list.getByRole('button', { name: 'Mark reviewed', exact: true }).click();
  await expect(list.locator('summary')).toContainText('Reviewed (1)');
  await list.locator('summary').click();
  await list.getByRole('button', { name: 'Mark as not reviewed' }).click();
  await list.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(list).toContainText('No games waiting for review');
});

test('reports storage failure without claiming a match was saved', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = function () { throw new DOMException('Full', 'QuotaExceededError'); }; });
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [match], pagination: { start: 0, count: 1, nextStart: 1, hasMore: false } } }));
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  await page.getByRole('button', { name: 'Save for review' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save your review list');
  await expect(page.getByRole('button', { name: 'Save for review' })).toBeVisible();
});

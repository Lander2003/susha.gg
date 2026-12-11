import { expect, test } from '@playwright/test';

test('shows patch-aware builds and expandable details without fetching another match', async ({ page }) => {
  let apiCalls = 0;
  const player = { puuid: 'player', gameName: 'Example', gameTag: 'EUW', champion: 'Ahri', kills: 5, deaths: 3, assists: 7, win: true, role: 'MIDDLE', teamId: 100, cs: 150,
    items: [3157, 0, null, null, null, null, 3340], spells: [4, 14], damage: 12000,
    runes: { primaryStyle: 8100, secondaryStyle: 8000, primary: [8112, 8139], secondary: [9111], shards: [5008] } };
  const opponent = { ...player, puuid: 'opponent', gameName: 'Opponent', champion: 'Zed', teamId: 200, win: false, damage: 6000 };
  await page.route('**/getPlayer?**', route => { apiCalls++; return route.fulfill({ json: { puuid: 'player', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [{ matchId: 'match-1', duration: 1800, queueId: 420, playedAt: 1700000000000, gameVersion: '15.10.123.4', searchedPlayer: player, players: [player, opponent] }],
    pagination: { start: 0, count: 1, nextStart: 1, hasMore: false } } }); });
  await page.route('https://ddragon.leagueoflegends.com/api/versions.json', route => route.fulfill({ json: ['15.11.1', '15.10.2', '15.10.1', 'lolpatch_7.20', 'lolpatch_6.24'] }));
  // Return actual image bytes so the test checks decoding, not just generated URLs.
  await page.route(/https:\/\/ddragon\.leagueoflegends\.com\/cdn\/.*\.png$/, route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="blue"/></svg>',
  }));
  await page.route('**/15.10.2/data/en_US/item.json', route => route.fulfill({ json: { data: { '3157': { name: "Zhonya's Hourglass" }, '3340': { name: 'Stealth Ward' } } } }));
  await page.route('**/15.10.2/data/en_US/summoner.json', route => route.fulfill({ json: { data: { Flash: { key: '4', name: 'Flash', image: { full: 'SummonerFlash.png' } }, Ignite: { key: '14', name: 'Ignite', image: { full: 'SummonerDot.png' } } } } }));
  await page.route('**/15.10.2/data/en_US/runesReforged.json', route => route.fulfill({ json: [{ id: 8100, name: 'Domination', icon: 'perk/tree.png', slots: [{ runes: [{ id: 8112, name: 'Electrocute', icon: 'perk/electrocute.png' }, { id: 8139, name: 'Taste of Blood', icon: 'perk/taste.png' }] }] }, { id: 8000, name: 'Precision', icon: 'perk/precision.png', slots: [{ runes: [{ id: 9111, name: 'Presence of Mind', icon: 'perk/presence.png' }] }] }] }));
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  const card = page.locator('.match-card-header').first();
  await expect(card.getByRole('button', { name: "Zhonya's Hourglass" }).first()).toBeVisible();
  await expect(card.getByRole('button', { name: 'Flash' }).first()).toBeVisible();
  await expect(card.getByRole('button', { name: 'Electrocute' }).first()).toBeVisible();
  const imageIsLoaded = async (selector: string) => {
    const image = card.locator(selector).first();
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
  };
  await imageIsLoaded('.champion-info .match-champion-icon img');
  await imageIsLoaded('.match-card-build .build-items img');
  await imageIsLoaded('.match-card-build .build-loadout button[aria-label="Flash"] img');
  await imageIsLoaded('.match-card-build .build-loadout button[aria-label="Electrocute"] img');
  await expect(card).toContainText('5.0/m');
  await expect(card.locator('.build-items img').first()).toHaveAttribute('src', /15\.10\.2\/img\/item\/3157\.png/);
  await card.getByRole('button', { name: 'Match details' }).click();
  await expect(card).toContainText('Patch 15.10');
  await expect(card.getByText('Searched')).toBeVisible();
  await expect(card.getByText('Damage to champions: 12,000')).toBeVisible();
  await card.locator('.searched-player').getByText('Runes', { exact: true }).click();
  await expect(card.locator('.searched-player').getByText('Primary:')).toBeVisible();
  await expect(card.locator('.searched-player').getByRole('button', { name: 'Taste of Blood' })).toBeVisible();
  expect(apiCalls).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(card.locator('.searched-player .team-cs')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('match-builds-mobile.png'), fullPage: true });
});

test('old responses and unavailable assets keep match history usable', async ({ page }) => {
  const player = { puuid: 'old', gameName: 'Old', gameTag: 'EUW', champion: 'Ahri', kills: 0, deaths: 0, assists: 0, win: true, role: '', teamId: 100, cs: 0 };
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'old', gameName: 'Old', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [{ matchId: 'old-match', duration: 0, queueId: 420, searchedPlayer: player, players: [player] }],
    pagination: { start: 0, count: 1, nextStart: 1, hasMore: false } } }));
  await page.route('https://ddragon.leagueoflegends.com/**', route => route.abort());
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Old#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  const card = page.locator('.match-card-header').first();
  await expect(card.locator('.build-items [aria-label="item unavailable"]')).toHaveCount(6);
  await card.getByRole('button', { name: 'Match details' }).click();
  await expect(card).toContainText('Date unavailable');
  await expect(card).toContainText('Damage to champions: Unavailable');
  await card.locator('.searched-player').getByText('Runes', { exact: true }).click();
  await expect(card).toContainText('Rune data unavailable for this match.');
  await expect(card).not.toContainText('NaN');
});

test('a version list with no usable CDN versions falls back safely', async ({ page }) => {
  const player = { puuid: 'p', gameName: 'Example', gameTag: 'EUW', champion: 'Ahri', kills: 1, deaths: 1, assists: 1, win: true, role: 'MIDDLE', teamId: 100, cs: 100,
    items: [3157, 0, 0, 0, 0, 0, 0] };
  let metadataCalls = 0;
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'p', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [{ matchId: 'm', duration: 1800, queueId: 420, gameVersion: '15.10.123.4', searchedPlayer: player, players: [player] }],
    pagination: { start: 0, count: 1, nextStart: 1, hasMore: false } } }));
  await page.route('https://ddragon.leagueoflegends.com/cdn/**', route => { metadataCalls++; return route.abort(); });
  await page.route('https://ddragon.leagueoflegends.com/api/versions.json', route => route.fulfill({ json: ['lolpatch_7.20', 'lolpatch_6.24'] }));
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  const versionsResponse = page.waitForResponse('https://ddragon.leagueoflegends.com/api/versions.json');
  await page.getByRole('button', { name: 'Search user' }).click();
  await versionsResponse;
  const card = page.locator('.match-card-header').first();
  await expect(card.getByRole('button', { name: 'item 3157 (name unavailable)' })).toBeVisible();
  await expect(card.locator('.champion-info .match-champion-icon img')).toHaveCount(0);
  expect(metadataCalls).toBe(0);
  await card.getByRole('button', { name: 'Match details' }).click();
  await expect(card).toContainText('Patch 15.10');
});

test('live Data Dragon images load with its real version list', async ({ page }) => {
  test.skip(process.env.LIVE_DRAGON_TEST !== '1', 'Optional check requiring access to Riot Data Dragon');
  const player = { puuid: 'p', gameName: 'Example', gameTag: 'EUW', champion: 'Fizz', kills: 1, deaths: 1, assists: 1, win: true, role: 'MIDDLE', teamId: 100, cs: 100,
    items: [1001, 0, 0, 0, 0, 0, 0], spells: [4, 14], runes: { primaryStyle: 8100, secondaryStyle: 8000, primary: [8112], secondary: [9111], shards: [] } };
  await page.route('**/getPlayer?**', route => route.fulfill({ json: { puuid: 'p', gameName: 'Example', gameTag: 'EUW', region: 'EUW', rankedSolo: null,
    simplifiedMatches: [{ matchId: 'live-assets', duration: 1800, queueId: 420, searchedPlayer: player, players: [player] }],
    pagination: { start: 0, count: 1, nextStart: 1, hasMore: false } } }));
  await page.goto(process.env.META_TEST_URL || 'http://localhost:5173');
  await page.getByLabel('Riot ID').fill('Example#EUW');
  await page.getByRole('button', { name: 'Search user' }).click();
  const card = page.locator('.match-card-header').first();
  for (const selector of ['.champion-info .match-champion-icon img', '.match-card-build .build-items img', '.match-card-build button[aria-label="Flash"] img', '.match-card-build button[aria-label="Electrocute"] img']) {
    const image = card.locator(selector).first();
    await image.scrollIntoViewIfNeeded({ timeout: 20000 });
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0), { timeout: 20000 }).toBe(true);
    await expect(image).toBeVisible();
  }
});

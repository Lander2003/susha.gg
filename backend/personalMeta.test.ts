import assert from "node:assert/strict";
import test from "node:test";
import { analyzeGames, getPersonalMeta, summarize, type AnalysisGame } from "./personalMeta.js";
import { personalMetaQuerySchema } from "./schemas.js";

const game = (overrides: Partial<AnalysisGame> = {}): AnalysisGame => ({
  matchId: "m", champion: "Ahri", role: "MIDDLE", win: true,
  kills: 5, deaths: 2, assists: 5, minutes: 30, cs: 210,
  killParticipation: 50, vision: 20, damage: 18000, gold: 12000, patch: "16.17", ...overrides,
});
const games = (count: number, overrides: Partial<AnalysisGame> = {}) => Array.from({ length: count }, (_, i) => game({ matchId: String(i), ...overrides }));

test("empty and zero-death samples never produce NaN, Infinity or invented picks", () => {
  const empty = analyzeGames([]);
  assert.equal(empty.overall.winRate, null);
  assert.deepEqual(empty.champions, []);
  assert.deepEqual(empty.games, []);
  assert.equal(summarize(games(3, { deaths: 0, vision: null })).kda, null);
  assert.equal(summarize(games(3, { vision: null })).visionPerMinute, null);
});

test("champion roles stay separate regardless of results or sample size", () => {
  const report = analyzeGames([...games(2, { champion: "Zed" }), ...games(12), ...games(5, { role: "UTILITY" })]);
  assert.equal(report.champions.filter(c => c.champion === "Ahri").length, 2);
  assert.equal(report.champions.find(c => c.champion === "Zed")?.games, 2);
});

test("recent and previous observations are disjoint", () => {
  const report = analyzeGames([...games(20), ...games(30, { win: false })]);
  assert.equal(report.recent.winRate, 100);
  assert.equal(report.previous.winRate, 0);
  assert.equal(report.overall.winRate, 40);
});

test("comparisons and review games preserve selected champion, role and original order", () => {
  const report = analyzeGames([...games(5, { champion: "Zed", win: false }), ...games(15), ...games(5, { champion: "Zed", role: "UTILITY" }), ...games(5, { champion: "Zed", win: false, deaths: 8 })]);
  const zed = report.champions.find(c => c.champion === "Zed" && c.role === "MIDDLE")!;
  assert.equal(zed.recent.games, 5);
  assert.equal(zed.previous.games, 5);
  assert.equal(zed.previous.deathsPerGame, 8);
  assert.equal(report.games[0].champion, "Zed");
  assert.equal(report.games[20].role, "UTILITY");
});

test("analysis parameters reject unsupported sizes, array queries and regions", () => {
  assert.equal(personalMetaQuerySchema.safeParse({ puuid: "p", region: "euw", count: "20" }).success, true);
  for (const count of ["100", "0", "11", ["10"]]) assert.equal(personalMetaQuerySchema.safeParse({ puuid: "p", region: "EUW", count }).success, false);
});

test("cached match details are reused, non-ranked/remakes excluded, cold requests bounded", async () => {
  const { setCache } = await import("./cache.js");
  const puuid = "meta-cache-test";
  const ids = Array.from({ length: 12 }, (_, i) => `META_${i}`);
  const participant = { puuid, championName: "Ahri", kills: 5, deaths: 2, assists: 5, win: true,
    teamPosition: "MIDDLE", teamId: 100, totalMinionsKilled: 200, neutralMinionsKilled: 10 };
  ids.forEach((id, i) => setCache(`match:europe:${id}`, {
    metadata: { matchId: id }, info: { queueId: i === 0 ? 450 : 420, gameDuration: i === 1 ? 100 : 1800,
      participants: [{ ...participant, gameEndedInEarlySurrender: i === 2 }] },
  }, 60000));
  let calls = 0;
  const fetcher = async (url: string) => { calls++; assert.ok(url.includes("queue=420")); return ids; };
  const first = await getPersonalMeta(puuid, "EUW", "europe", 50, fetcher);
  assert.equal(first.scanned, 10);
  assert.equal(first.excluded, 3);
  assert.equal(first.overall.games, 7);
  assert.equal(first.games.length, 7);
  assert.equal(first.games[0].matchId, "META_3");
  assert.equal(first.games[0].players[0].puuid, puuid);
  assert.equal(first.games[0].playedAt, null);
  assert.equal(first.nextCount, 20);
  assert.equal(first.overall.visionPerMinute, null);
  const final = await getPersonalMeta(puuid, "EUW", "europe", 20, fetcher);
  assert.equal(final.scanned, 12);
  assert.equal(final.nextCount, null);
  assert.equal(calls, 1);
  assert.deepEqual(await getPersonalMeta(puuid, "EUW", "europe", 20, fetcher), final);
});

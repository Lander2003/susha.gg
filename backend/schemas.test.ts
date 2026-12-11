import assert from "node:assert/strict";
import test from "node:test";

import { RiotPayloadError } from "./errors.js";
import { getSimplifiedMatches } from "./getSimplifiedMatches.js";
import { getSummonerProfile, rankedQueue } from "./playerProfile.js";
import {
  leaderboardQuerySchema,
  matchesQuerySchema,
  parseRiotPayload,
  playerQuerySchema,
  riotAccountIdentitySchema,
  riotAccountSchema,
} from "./schemas.js";

test("normalizes a valid player query", () => {
  const query = playerQuerySchema.parse({
    gameid: " Hide on bush # KR1 ",
    region: "kr",
  });

  assert.deepEqual(query, {
    gameid: { gameName: "Hide on bush", gameTag: "KR1" },
    region: "KR",
  });
});

test("applies pagination defaults", () => {
  const matchesQuery = matchesQuerySchema.parse({
    puuid: "player-puuid",
    region: "EUW",
  });
  const leaderboardQuery = leaderboardQuerySchema.parse({ region: "KR" });

  assert.equal(matchesQuery.start, 0);
  assert.equal(matchesQuery.count, 5);
  assert.equal(leaderboardQuery.start, 0);
  assert.equal(leaderboardQuery.count, 25);
});

test("rejects malformed query parameters", () => {
  assert.equal(
    playerQuerySchema.safeParse({ gameid: "missing-tag", region: "EUW" })
      .success,
    false
  );
  assert.equal(
    matchesQuerySchema.safeParse({
      puuid: "player-puuid",
      region: "EUW",
      count: "11",
    }).success,
    false
  );
});

test("rejects malformed Riot payloads with a typed error", () => {
  assert.throws(
    () => parseRiotPayload(riotAccountSchema, { puuid: 123 }, "account"),
    RiotPayloadError
  );
});

test("validates a Riot account identity", () => {
  assert.deepEqual(
    riotAccountIdentitySchema.parse({
      puuid: "player-puuid",
      gameName: "Hide on bush",
      tagLine: "KR1",
    }),
    {
      puuid: "player-puuid",
      gameName: "Hide on bush",
      tagLine: "KR1",
    }
  );
});

test("ranked entries preserve Solo/Duo and Flex independently", () => {
  const entries = [{ queueType: "RANKED_FLEX_SR", tier: "EMERALD", rank: "II", leaguePoints: 42, wins: 8, losses: 6 },
    { queueType: "RANKED_SOLO_5x5", tier: "GOLD", rank: "I", leaguePoints: 12, wins: 20, losses: 10 }];
  assert.deepEqual(rankedQueue(entries, "RANKED_FLEX_SR"), { tier: "EMERALD", rank: "II", lp: 42, wins: 8, losses: 6, totalGames: 14 });
  assert.equal(rankedQueue(entries, "RANKED_SOLO_5x5")?.totalGames, 30);
  assert.equal(rankedQueue(entries.slice(0, 1), "RANKED_SOLO_5x5"), null);
  assert.equal(rankedQueue([], "RANKED_FLEX_SR"), null);
});

test("summoner profile lookups validate, coalesce, cache, and tolerate failure", async () => {
  let calls = 0;
  const fetcher = async (url: string, operation: string) => {
    calls++;
    assert.equal(operation, "summoner");
    assert.ok(url.includes("euw1.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/profile%2Ftest"));
    return { profileIconId: 29, summonerLevel: 512 };
  };
  const [first, second] = await Promise.all([
    getSummonerProfile("profile/test", "EUW", "euw1", fetcher),
    getSummonerProfile("profile/test", "EUW", "euw1", fetcher),
  ]);
  assert.deepEqual(first, { profileIconId: 29, summonerLevel: 512 });
  assert.deepEqual(second, first);
  assert.deepEqual(await getSummonerProfile("profile/test", "EUW", "euw1", fetcher), first);
  assert.equal(calls, 1);
  let badCalls = 0;
  const badFetcher = async () => { badCalls++; return { profileIconId: "not-an-id", summonerLevel: 10 }; };
  assert.equal(await getSummonerProfile("profile-invalid", "EUW", "euw1", badFetcher), null);
  assert.equal(await getSummonerProfile("profile-invalid", "EUW", "euw1", badFetcher), null);
  assert.equal(badCalls, 1);
  assert.equal(await getSummonerProfile("profile-failure", "EUW", "euw1", async () => { throw new Error("Unavailable"); }), null);
});

test("match summaries preserve builds and use no extra Riot requests", async () => {
  const participant = { puuid: "p", championName: "Ahri", kills: 4, deaths: 2, assists: 3, win: true,
    teamPosition: "MIDDLE", teamId: 100, totalMinionsKilled: 150, neutralMinionsKilled: 5,
    item0: 3157, item1: 0, item6: 3340, summoner1Id: 4, summoner2Id: 14, totalDamageDealtToChampions: 10000,
    perks: { styles: [{ description: "subStyle", style: 8000, selections: [{ perk: 9111 }] },
      { description: "primaryStyle", style: 8100, selections: [{ perk: 8112 }, { perk: 8139 }] }],
      statPerks: { offense: 5008, flex: 5008, defense: 5011 } } };
  let calls = 0;
  const riotFetch = async () => ++calls === 1 ? ["TEST_BUILD_1"] : { metadata: { matchId: "TEST_BUILD_1" }, info: { gameDuration: 1800, gameCreation: 12345, gameVersion: "15.10.1.1", queueId: 420, participants: [participant] } };
  const result = await getSimplifiedMatches({ puuid: "p", routingRegion: "europe", start: 0, count: 1, riotFetch });
  assert.equal(calls, 2);
  const match = result.simplifiedMatches[0];
  assert.equal(match.playedAt, 12345);
  assert.equal(match.gameVersion, "15.10.1.1");
  assert.deepEqual(match.searchedPlayer.items, [3157, 0, null, null, null, null, 3340]);
  assert.deepEqual(match.players[0].spells, [4, 14]);
  assert.deepEqual(match.players[0].runes, { primaryStyle: 8100, secondaryStyle: 8000, primary: [8112, 8139], secondary: [9111], shards: [5008, 5008, 5011] });
  assert.equal(match.players[0].damage, 10000);
  await getSimplifiedMatches({ puuid: "p", routingRegion: "europe", start: 0, count: 1, riotFetch: async () => { calls++; return ["TEST_BUILD_1"]; } });
  assert.equal(calls, 3, "cached match requires only a fresh match-list request");
});

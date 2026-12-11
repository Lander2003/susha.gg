import assert from "node:assert/strict";
import test from "node:test";
import { getLiveGame } from "./liveGame.js";
import { RiotApiError, RiotPayloadError } from "./errors.js";
import { liveGameQuerySchema } from "./schemas.js";

test("validates player and region inputs", () => {
  assert.equal(liveGameQuerySchema.safeParse({ puuid: "", region: "EUW" }).success, false);
  assert.equal(liveGameQuerySchema.safeParse({ puuid: "test", region: "invalid" }).success, false);
  assert.equal(liveGameQuerySchema.parse({ puuid: "test", region: "euw" }).region, "EUW");
});

test("returns teams without observer credentials, deduplicates concurrent requests, and caches the result", async () => {
  let calls = 0;
  const fetcher = async (url: string) => {
    calls++;
    assert.match(url, /euw1\.api\.riotgames\.com\/lol\/spectator\/v5\/active-games\/by-summoner\/test%2Fplayer$/);
    await new Promise(resolve => setTimeout(resolve, 10));
    return { gameId: 123, gameQueueConfigId: 420, gameMode: "CLASSIC", gameLength: 301,
      participants: [{ teamId: 100, championId: 103, puuid: "test/player", riotId: "Player#EUW", bot: false },
        { teamId: 200, championId: 238, puuid: null, riotId: "hidden#EUW", bot: false }], observers: { encryptionKey: "not returned" } };
  };
  const [first, second] = await Promise.all([getLiveGame("test/player", "EUW", "euw1", fetcher), getLiveGame("test/player", "EUW", "euw1", fetcher)]);
  assert.deepEqual(first, second);
  assert.equal(first.status, "active");
  assert.equal(first.elapsedSeconds, 301);
  assert.equal(first.queueId, 420);
  assert.equal(Date.parse(first.refreshAt) - Date.parse(first.checkedAt), 30000);
  assert.deepEqual(first.participants, [
    { teamId: 100, championId: 103, riotId: "Player#EUW", isSearchedPlayer: true, isBot: false },
    { teamId: 200, championId: 238, riotId: null, isSearchedPlayer: false, isBot: false },
  ]);
  assert.doesNotMatch(JSON.stringify(first), /observers|encryptionKey|test\/player|hidden#EUW/);
  await getLiveGame("test/player", "EUW", "euw1", fetcher);
  assert.equal(calls, 1);
});

test("treats a Riot 404 as no active game and caches it", async () => {
  let calls = 0;
  const fetcher = async () => { calls++; throw new RiotApiError(404, "live-game", null); };
  const result = await getLiveGame("not-in-game", "NA", "na1", fetcher);
  assert.equal(result.status, "not_found");
  assert.equal(result.gameMode, null);
  await getLiveGame("not-in-game", "NA", "na1", fetcher);
  assert.equal(calls, 1);
});

test("rejects malformed data and does not cache errors", async () => {
  let calls = 0;
  const bad = async () => { calls++; return {}; };
  await assert.rejects(getLiveGame("bad-payload", "NA", "na1", bad), RiotPayloadError);
  await assert.rejects(getLiveGame("bad-payload", "NA", "na1", bad), RiotPayloadError);
  assert.equal(calls, 2);
  const limited = new RiotApiError(429, "live-game", "60");
  await assert.rejects(getLiveGame("limited", "NA", "na1", async () => { throw limited; }), error => error === limited);
});

test("does not present a negative game length as a duration", async () => {
  const result = await getLiveGame("loading-game", "KR", "kr", async () => ({ gameId: 1, gameLength: -10 }));
  assert.equal(result.status, "active");
  assert.equal(result.elapsedSeconds, null);
});

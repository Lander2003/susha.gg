import { getFromCache, setCache } from "./cache.js";
import { RiotApiError, type RiotOperation } from "./errors.js";
import { parseRiotPayload, riotLiveGameSchema, type Region } from "./schemas.js";

type RiotFetch = (url: string, operation: RiotOperation) => Promise<unknown>;
type LiveResult = {
  status: "active" | "not_found";
  queueId: number | null;
  gameMode: string | null;
  elapsedSeconds: number | null;
  participants: { teamId: number; championId: number; riotId: string | null; isSearchedPlayer: boolean; isBot: boolean }[] | null;
  checkedAt: string;
  refreshAt: string;
};
const CACHE_MS = 30_000;
const pending = new Map<string, Promise<LiveResult>>();

export async function getLiveGame(puuid: string, region: Region, platform: string, riotFetch: RiotFetch): Promise<LiveResult> {
  const key = `live-game:${region}:${puuid}`;
  const cached = getFromCache<LiveResult>(key);
  if (cached) return cached;
  const ongoing = pending.get(key);
  if (ongoing) return ongoing;
  const request = (async () => {
    let active: ReturnType<typeof riotLiveGameSchema.parse> | null;
    try {
      active = parseRiotPayload(riotLiveGameSchema, await riotFetch(
        `https://${platform}.api.riotgames.com/lol/spectator/v5/active-games/by-summoner/${encodeURIComponent(puuid)}`,
        "live-game"), "live-game");
    } catch (error) {
      if (!(error instanceof RiotApiError && error.status === 404)) throw error;
      active = null;
    }
    const now = Date.now();
    // Riot may return a negative value while the game is loading.
    const length = active?.gameLength;
    const result: LiveResult = { status: active ? "active" : "not_found", queueId: active?.gameQueueConfigId ?? null,
      gameMode: active?.gameMode ?? null, elapsedSeconds: length != null && length > 0 && length <= 86_400 ? Math.floor(length) : null,
      participants: active?.participants?.map(player => ({ teamId: player.teamId, championId: player.championId,
        riotId: player.puuid ? player.riotId?.trim() || null : null, isSearchedPlayer: player.puuid === puuid,
        isBot: player.bot === true })) ?? null,
      checkedAt: new Date(now).toISOString(), refreshAt: new Date(now + CACHE_MS).toISOString() };
    setCache(key, result, CACHE_MS);
    return result;
  })();
  pending.set(key, request);
  try { return await request; } finally { pending.delete(key); }
}

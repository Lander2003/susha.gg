import { getFromCache, setCache } from "./cache.js";
import type { RankedEntry } from "./apiTypes.js";
import { RiotApiError, type RiotOperation } from "./errors.js";
import { parseRiotPayload, riotSummonerProfileSchema, type Region } from "./schemas.js";

type RiotFetch = (url: string, operation: RiotOperation) => Promise<unknown>;
type Profile = { profileIconId: number; summonerLevel: number };
type LeagueEntry = { queueType: string; tier: string; rank: string; leaguePoints: number; wins: number; losses: number };
const pendingProfiles = new Map<string, Promise<Profile | null>>();

export function rankedQueue(entries: LeagueEntry[], queue: string): RankedEntry | null {
  const entry = entries.find(item => item.queueType === queue);
  return entry ? { tier: entry.tier, rank: entry.rank, lp: entry.leaguePoints,
    wins: entry.wins, losses: entry.losses, totalGames: entry.wins + entry.losses } : null;
}

export async function getSummonerProfile(puuid: string, region: Region, platform: string, riotFetch: RiotFetch): Promise<Profile | null> {
  const key = `summoner-profile:${region}:${puuid}`;
  const cached = getFromCache<{ profile: Profile | null }>(key);
  if (cached) return cached.profile;
  const pending = pendingProfiles.get(key);
  if (pending) return pending;

  const request = (async () => {
    try {
      const profile = parseRiotPayload(riotSummonerProfileSchema,
        await riotFetch(`https://${platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`, "summoner"), "summoner");
      setCache(key, { profile }, 15 * 60 * 1000);
      return profile;
    } catch (error) {
      // The optional profile must not prevent rank and match data from loading.
      console.warn("Summoner profile lookup unavailable:", error instanceof Error ? error.message : "Unknown error");
      const retrySeconds = error instanceof RiotApiError && error.status === 429 ? Number(error.retryAfter) : 0;
      const cooldown = Number.isFinite(retrySeconds) && retrySeconds > 0 ? Math.max(30_000, Math.min(retrySeconds * 1000, 86_400_000)) : 30_000;
      setCache(key, { profile: null }, cooldown);
      return null;
    }
  })();
  pendingProfiles.set(key, request);
  try { return await request; } finally { pendingProfiles.delete(key); }
}

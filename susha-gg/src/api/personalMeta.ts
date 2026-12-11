import { z } from "zod";
import { matchPlayerSchema } from "./contracts";

const numberOrNull = z.number().finite().nullable();
const stats = z.object({
  games: z.number().int().nonnegative(), wins: z.number().int().nonnegative(), losses: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(100).nullable(), kda: numberOrNull,
  deathsPerGame: numberOrNull, csPerMinute: numberOrNull, killParticipation: numberOrNull,
  visionPerMinute: numberOrNull, damagePerMinute: numberOrNull, goldPerMinute: numberOrNull,
});
const reportSchema = z.object({
  overall: stats, recent: stats, previous: stats,
  roles: z.array(stats.extend({ role: z.string() })),
  champions: z.array(stats.extend({ champion: z.string(), role: z.string(), recent: stats, previous: stats })),
  primaryRole: z.string().nullable(),
  patches: z.array(z.string()), scanned: z.number().int().min(0).max(50), excluded: z.number().int().nonnegative(),
  games: z.array(z.object({ matchId: z.string(), champion: z.string(), role: z.string(), win: z.boolean(),
    kills: z.number().int().nonnegative(), deaths: z.number().int().nonnegative(), assists: z.number().int().nonnegative(),
    minutes: z.number().positive(), cs: z.number().int().nonnegative(), playedAt: z.number().nonnegative().nullable(),
    players: z.array(matchPlayerSchema) })).max(50),
  available: z.number().int().min(0).max(50), nextCount: z.number().int().min(10).max(50).nullable(),
  generatedAt: z.string(), region: z.string(), days: z.number(),
});
export type MetaReport = z.infer<typeof reportSchema>;

export async function getPersonalMeta(puuid: string, region: string, count: number, signal: AbortSignal) {
  const query = new URLSearchParams({ puuid, region, count: String(count) });
  const response = await fetch(`${import.meta.env.VITE_API_URL}/personal-meta?${query}`, { signal });
  const body: unknown = await response.json();
  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(body);
    throw new Error(error.success ? error.data.error : "Analysis could not be loaded. Please try again.");
  }
  const result = reportSchema.safeParse(body);
  if (!result.success) throw new Error("The server returned an unexpected analysis response.");
  return result.data;
}

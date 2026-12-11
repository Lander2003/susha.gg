import { z } from "zod";

const liveGameSchema = z.object({
  status: z.enum(["active", "not_found"]),
  queueId: z.number().int().nonnegative().nullable(),
  gameMode: z.string().nullable(),
  elapsedSeconds: z.number().int().nonnegative().nullable(),
  participants: z.array(z.object({
    teamId: z.number().int().nonnegative(), championId: z.number().int().nonnegative(),
    riotId: z.string().nullable(), isSearchedPlayer: z.boolean(), isBot: z.boolean(),
  })).nullable(),
  checkedAt: z.string().datetime(),
  refreshAt: z.string().datetime(),
});

export type LiveGameResult = z.infer<typeof liveGameSchema>;

export class LiveGameError extends Error {
  readonly retryAfterSeconds: number | null;
  constructor(message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function checkLiveGame(puuid: string, region: string, signal: AbortSignal): Promise<LiveGameResult> {
  const query = new URLSearchParams({ puuid, region });
  const response = await fetch(`${import.meta.env.VITE_API_URL}/live-game?${query}`, { signal });
  if (!response.ok) {
    if (response.status === 429) {
      const header = response.headers.get("Retry-After");
      const seconds = header && /^\d+$/.test(header) ? Number(header) : header ? Math.ceil((Date.parse(header) - Date.now()) / 1000) : 0;
      throw new LiveGameError("Too many requests right now. Please try again after the cooldown.", Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 86400) : 30);
    }
    throw new LiveGameError("We couldn't check the live game right now. Please try again.");
  }
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new LiveGameError("The server returned an unexpected response. Please try again."); }
  const parsed = liveGameSchema.safeParse(payload);
  if (!parsed.success) throw new LiveGameError("The server returned an unexpected response. Please try again.");
  return parsed.data;
}

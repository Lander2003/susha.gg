import { z } from "zod";

import { RiotPayloadError, type RiotOperation } from "./errors.js";

const nonNegativeInteger = z.number().int().nonnegative();
const regionSchema = z.enum(["NA", "BR", "OCE", "EUNE", "EUW", "KR"], {
  error: "Invalid region",
});

const riotIdSchema = z
  .string({ error: "Invalid Riot ID" })
  .trim()
  .min(3, "Invalid Riot ID")
  .max(30, "Invalid Riot ID")
  .refine((value) => value.split("#").length === 2, {
    message: "Invalid Riot ID. Use format: Name#Tag",
  })
  .transform((value) => {
    const [gameName, gameTag] = value.split("#").map((part) => part.trim());
    return { gameName, gameTag };
  })
  .refine(({ gameName, gameTag }) => Boolean(gameName && gameTag), {
    message: "Invalid Riot ID. Use format: Name#Tag",
  });

function integerQuery(defaultValue: number, maximum: number) {
  return z
    .preprocess(
      (value) => (value === undefined ? String(defaultValue) : value),
      z.string().regex(/^\d+$/, "Must be an integer")
    )
    .transform(Number)
    .pipe(z.number().int().min(0).max(maximum));
}

export const playerQuerySchema = z.object({
  gameid: riotIdSchema,
  region: z
    .string({ error: "Invalid region" })
    .transform((value) => value.toUpperCase())
    .pipe(regionSchema),
});

export const matchesQuerySchema = z.object({
  puuid: z
    .string({ error: "Invalid player identifier" })
    .trim()
    .min(1, "Invalid player identifier")
    .max(100, "Invalid player identifier"),
  region: z
    .string({ error: "Invalid region" })
    .transform((value) => value.toUpperCase())
    .pipe(regionSchema),
  start: integerQuery(0, Number.MAX_SAFE_INTEGER),
  count: integerQuery(5, 10).refine((value) => value >= 1, {
    message: "Count must be at least 1",
  }),
});

export const liveGameQuerySchema = matchesQuerySchema.pick({ puuid: true, region: true });

export const riotLiveGameSchema = z.object({
  gameId: z.number().int().positive(),
  gameQueueConfigId: nonNegativeInteger.nullish(),
  gameMode: z.string().max(80).nullish(),
  gameLength: z.number().finite().nullish(),
  participants: z.array(z.object({
    teamId: nonNegativeInteger,
    championId: nonNegativeInteger,
    puuid: z.string().min(1).nullish(),
    riotId: z.string().max(100).nullish(),
    bot: z.boolean().nullish(),
  })).max(100).nullish(),
});

export const leaderboardQuerySchema = z.object({
  region: z
    .string({ error: "Invalid region" })
    .transform((value) => value.toUpperCase())
    .pipe(regionSchema),
  start: integerQuery(0, Number.MAX_SAFE_INTEGER),
  count: integerQuery(25, 50).refine((value) => value >= 1, {
    message: "Count must be at least 1",
  }),
});

export type Region = z.infer<typeof regionSchema>;

export const riotAccountSchema = z.object({
  puuid: z.string().min(1),
});

export const riotAccountIdentitySchema = riotAccountSchema.extend({
  gameName: z.string().min(1),
  tagLine: z.string().min(1),
});

export const riotSummonerProfileSchema = z.object({
  profileIconId: nonNegativeInteger,
  summonerLevel: nonNegativeInteger,
});

export const riotLeagueEntriesSchema = z.array(
  z.object({
    queueType: z.string(),
    tier: z.string(),
    rank: z.string(),
    leaguePoints: nonNegativeInteger,
    wins: nonNegativeInteger,
    losses: nonNegativeInteger,
  })
);

const riotParticipantSchema = z.object({
  puuid: z.string(),
  riotIdGameName: z.string().nullish(),
  riotIdTagline: z.string().nullish(),
  championName: z.string().min(1),
  kills: nonNegativeInteger,
  deaths: nonNegativeInteger,
  assists: nonNegativeInteger,
  win: z.boolean(),
  teamPosition: z.string(),
  teamId: z.number().int(),
  totalMinionsKilled: nonNegativeInteger,
  neutralMinionsKilled: nonNegativeInteger,
  goldEarned: nonNegativeInteger.optional(),
  totalDamageDealtToChampions: nonNegativeInteger.optional(),
  visionScore: nonNegativeInteger.optional(),
  gameEndedInEarlySurrender: z.boolean().optional(),
  item0: nonNegativeInteger.nullish(), item1: nonNegativeInteger.nullish(),
  item2: nonNegativeInteger.nullish(), item3: nonNegativeInteger.nullish(),
  item4: nonNegativeInteger.nullish(), item5: nonNegativeInteger.nullish(), item6: nonNegativeInteger.nullish(),
  summoner1Id: nonNegativeInteger.nullish(), summoner2Id: nonNegativeInteger.nullish(),
  perks: z.object({
    styles: z.array(z.object({
      description: z.string(), style: nonNegativeInteger,
      selections: z.array(z.object({ perk: nonNegativeInteger })),
    })).nullish(),
    statPerks: z.object({ offense: nonNegativeInteger.nullish(), flex: nonNegativeInteger.nullish(), defense: nonNegativeInteger.nullish() }).nullish(),
  }).nullish(),
});

export const riotMatchIdsSchema = z.array(z.string().min(1));

export const riotMatchSchema = z.object({
  metadata: z.object({
    matchId: z.string().min(1),
  }),
  info: z.object({
    gameDuration: nonNegativeInteger,
    queueId: z.number().int(),
    gameCreation: nonNegativeInteger.optional(),
    gameVersion: z.string().optional(),
    participants: z.array(riotParticipantSchema),
  }),
});

export const personalMetaQuerySchema = matchesQuerySchema.pick({ puuid: true, region: true }).extend({
  count: integerQuery(10, 50).refine(value => [10, 20, 30, 40, 50].includes(value), {
    message: "Analysis count must be 10, 20, 30, 40 or 50",
  }),
});

export const riotLeaderboardSchema = z.object({
  tier: z.string(),
  queue: z.string(),
  entries: z.array(
    z.object({
      puuid: z.string().min(1),
      leaguePoints: nonNegativeInteger,
      wins: nonNegativeInteger,
      losses: nonNegativeInteger,
    })
  ),
});

export function parseRiotPayload<T>(
  schema: z.ZodType<T>,
  payload: unknown,
  operation: RiotOperation
): T {
  const result = schema.safeParse(payload);

  if (!result.success) {
    throw new RiotPayloadError(operation, z.prettifyError(result.error));
  }

  return result.data;
}

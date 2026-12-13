import { useState } from "react";
import { z } from "zod";
import type { PlayerData } from "../api/contracts";

type Match = PlayerData["simplifiedMatches"][number];
const snapshotSchema = z.object({ matchId: z.string().min(1), champion: z.string(), win: z.boolean(),
  kills: z.number().int().nonnegative(), deaths: z.number().int().nonnegative(), assists: z.number().int().nonnegative(),
  queueId: z.number().int(), playedAt: z.number().nullable(), gameVersion: z.string().nullable(),
  note: z.string().max(1000), reviewed: z.boolean() });
const listSchema = z.array(snapshotSchema).max(200);
export type SavedGame = z.infer<typeof snapshotSchema>;

export function useReviewList(puuid: string, region: string) {
  const key = `susha:review-list:v1:${encodeURIComponent(region)}:${encodeURIComponent(puuid)}`;
  const [initial] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return { games: [] as SavedGame[], error: "" };
      const parsed = listSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) return { games: [] as SavedGame[], error: "Your saved review list could not be read. It has not been overwritten." };
      return { games: parsed.data, error: "" };
    } catch { return { games: [] as SavedGame[], error: "Your saved review list could not be read. Check your browser storage." }; }
  });
  const [games, setGames] = useState(initial.games);
  const [error, setError] = useState(initial.error);
  function persist(next: SavedGame[]) {
    if (initial.error) { setError(initial.error); return false; }
    if (next.length > 200) { setError("Your review list is full. Remove a game before adding another."); return false; }
    try { localStorage.setItem(key, JSON.stringify(next)); setGames(next); setError(""); return true; }
    catch { setError("Could not save your review list. Check your browser storage and try again."); return false; }
  }
  function add(match: Match) {
    if (games.some(game => game.matchId === match.matchId)) return true;
    const player = match.searchedPlayer;
    return persist([{ matchId: match.matchId, champion: player.champion, win: player.win, kills: player.kills,
      deaths: player.deaths, assists: player.assists, queueId: match.queueId, playedAt: match.playedAt ?? null,
      gameVersion: match.gameVersion ?? null, note: "", reviewed: false }, ...games]);
  }
  function update(id: string, changes: Partial<Pick<SavedGame, "note" | "reviewed">>) {
    return persist(games.map(game => game.matchId === id ? { ...game, ...changes } : game));
  }
  function remove(id: string) { return persist(games.filter(game => game.matchId !== id)); }
  return { games, error, add, update, remove };
}

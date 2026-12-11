import { useEffect, useRef, useState } from "react";
import { checkLiveGame, LiveGameError, type LiveGameResult } from "../api/liveGame";
import { getChampionAssets } from "../api/gameAssets";

function modeLabel(result: LiveGameResult) {
  const queues: Record<number, string> = { 400: "Normal Draft", 420: "Ranked Solo/Duo", 430: "Normal Blind", 440: "Ranked Flex", 450: "ARAM" };
  if (result.queueId !== null && queues[result.queueId]) return queues[result.queueId];
  if (result.gameMode === "ARAM") return "ARAM";
  if (result.gameMode === "CLASSIC") return "Summoner's Rift";
  return "Other game mode";
}

function durationLabel(seconds: number | null) {
  if (seconds === null) return "Unavailable";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

type ChampionAsset = { name: string; image: string };

function ChampionPortrait({ asset }: { asset?: ChampionAsset }) {
  const [failedUrl, setFailedUrl] = useState("");
  return <span className="live-champion-icon" aria-hidden="true">
    <span>{asset?.name.slice(0, 2).toUpperCase() ?? "?"}</span>
    {asset && failedUrl !== asset.image && <img src={asset.image} alt="" onError={() => setFailedUrl(asset.image)} />}
  </span>;
}

export default function LiveGame({ puuid, region, visible }: { puuid: string; region: string; visible: boolean }) {
  const [result, setResult] = useState<LiveGameResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [champions, setChampions] = useState<Record<number, ChampionAsset>>({});
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!visible || (!cooldownUntil && result?.status !== "active")) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (result?.status !== "active" && time >= cooldownUntil) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil, result?.status, visible]);
  const hasParticipants = Boolean(result?.participants?.length);
  useEffect(() => {
    if (!hasParticipants || !visible) return;
    let active = true;
    getChampionAssets().then(data => { if (active) setChampions(data); }).catch(() => {});
    return () => { active = false; };
  }, [hasParticipants, visible]);
  const remaining = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const estimatedDuration = result?.elapsedSeconds == null ? null : result.elapsedSeconds + Math.max(0, Math.floor((now - Date.parse(result.checkedAt)) / 1000));
  const teams = result?.participants ? [...new Set(result.participants.map(player => player.teamId))].sort((a, b) => a - b) : [];

  async function check() {
    if (controller.current || Date.now() < cooldownUntil) return;
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError("");
    try {
      const data = await checkLiveGame(puuid, region, request.signal);
      if (request.signal.aborted) return;
      setResult(data);
      const time = Date.now();
      setNow(time);
      setCooldownUntil(time + Math.min(30000, Math.max(0, Date.parse(data.refreshAt) - time)));
    } catch (caught) {
      if (request.signal.aborted) return;
      setError(caught instanceof LiveGameError ? caught.message : "We couldn't connect to the server. Please try again.");
      const time = Date.now();
      setNow(time);
      setCooldownUntil(time + Math.max(30, caught instanceof LiveGameError ? caught.retryAfterSeconds ?? 0 : 0) * 1000);
    } finally {
      if (!request.signal.aborted) setLoading(false);
      controller.current = null;
    }
  }

  const buttonText = loading ? "Checking…" : remaining > 0 ? `Check again in ${remaining}s` : result ? "Refresh status" : error ? "Try again" : "Check live game";
  return <section className="live-game">
    <span className="section-label">Player activity</span>
    <h2>Live game</h2>
    <p className="live-game-intro">Check whether this player is currently in a game. Results are only updated when you check.</p>
    {loading && <p className="live-game-message" role="status">Checking for an active game…</p>}
    {error && <p className="live-game-error" role="alert">{error}{result && " Showing the last successful check below."}</p>}
    {result && <div className={`live-game-result ${result.status === "active" ? "is-active" : ""}`}>
      <div className="live-game-result-heading"><span className="live-game-dot" aria-hidden="true" /><strong>{result.status === "active" ? "In a game" : "No active game found"}</strong></div>
      {result.status === "active" && <dl className="live-game-details"><div><dt>Game mode</dt><dd>{modeLabel(result)}</dd></div><div><dt>Estimated game time</dt><dd>{durationLabel(estimatedDuration)}</dd></div></dl>}
      <p>Last checked at {new Date(result.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}.</p>
      {result.status === "active" && <p>The timer is an estimate; the game may have ended since the last check.</p>}
    </div>}
    {result?.status === "active" && (teams.length ? <div className="live-teams" aria-label="Live game teams">{teams.map(teamId => <section key={teamId} className={`live-team ${teamId === 200 ? "is-red" : ""}`}>
      <h3>{teamId === 100 ? "Blue team" : teamId === 200 ? "Red team" : `Team ${teamId}`}</h3>
      <ul>{result.participants?.filter(player => player.teamId === teamId).map((player, index) => {
        const champion = champions[player.championId];
        return <li key={`${teamId}-${index}`} className={player.isSearchedPlayer ? "is-searched" : ""}>
          <ChampionPortrait asset={champion} />
          <div className="live-player"><strong>{player.riotId || (player.isBot ? "Bot" : "Anonymous player")}</strong><span>{champion?.name ?? `Champion ${player.championId}`}</span></div>
          {player.isSearchedPlayer && <span className="searched-player-label">Searched</span>}
        </li>;
      })}</ul>
    </section>)}</div> : <p className="live-game-intro">Team information is unavailable for this game.</p>)}
    <button className="live-game-button" type="button" onClick={check} disabled={loading || remaining > 0}>{buttonText}</button>
  </section>;
}

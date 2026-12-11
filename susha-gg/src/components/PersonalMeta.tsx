import { useEffect, useRef, useState } from "react";
import { getPersonalMeta, type MetaReport } from "../api/personalMeta";
import { getLatestDataDragonVersion } from "../api/gameAssets";

const roleName = (role: string | null) => ({ TOP: "Top", JUNGLE: "Jungle", MIDDLE: "Mid", BOTTOM: "Bot", UTILITY: "Support" }[role ?? ""] ?? "Unknown");
const value = (n: number | null, suffix = "") => n === null ? "—" : `${n}${suffix}`;
const tabs = ["Overview", "Statistics", "Improvement plan"] as const;
type Tab = typeof tabs[number];
export type MetaLoadStatus = "idle" | "loading" | "partial" | "ready";
type ReviewGame = MetaReport["games"][number];

const championAssetNames: Record<string, string> = {
  "Bel'Veth": "Belveth", "Cho'Gath": "Chogath", "Kai'Sa": "Kaisa", "Kha'Zix": "Khazix",
  "Kog'Maw": "KogMaw", LeBlanc: "Leblanc", "Nunu & Willump": "Nunu", "Rek'Sai": "RekSai",
  "Renata Glasc": "Renata", "Vel'Koz": "Velkoz", Wukong: "MonkeyKing",
};
function ChampionPortrait({ champion, className, version }: { champion: string; className: string; version: string | null }) {
  const [loadedUrl, setLoadedUrl] = useState("");
  const [failedUrl, setFailedUrl] = useState("");
  const assetName = championAssetNames[champion] ?? champion.replace(/[^a-zA-Z0-9]/g, "");
  const url = version ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${encodeURIComponent(assetName)}.png` : "";
  return <span className={`${className} champion-portrait`}>
    <span className="champion-portrait-fallback" aria-hidden="true">{champion.slice(0, 2).toUpperCase()}</span>
    {url && failedUrl !== url && <img className={loadedUrl === url ? "is-loaded" : ""} src={url} alt={`${champion} portrait`} loading="lazy" onLoad={() => setLoadedUrl(url)} onError={() => setFailedUrl(url)} />}
  </span>;
}

function ReviewCard({ game, puuid, version, onPlayerClick }: { game: ReviewGame; puuid: string; version: string | null; onPlayerClick: (name: string, tag: string) => void }) {
  const [open, setOpen] = useState(false);
  return <article className={`meta-review-game ${game.win ? "is-win" : "is-loss"}`}>
    <div className="meta-review-summary">
      <div><strong>{game.win ? "Victory" : "Defeat"}</strong><span>{game.playedAt !== null ? new Date(game.playedAt).toLocaleDateString() : "Date unavailable"} · {Math.floor(game.minutes)}m {Math.round((game.minutes * 60) % 60)}s</span></div>
      <div><strong>{game.kills} / {game.deaths} / {game.assists}</strong><span>K / D / A</span></div>
      <div><strong>{(game.cs / game.minutes).toFixed(1)} CS/min</strong><span>{game.cs} CS</span></div>
      {game.players.length > 0 && <button type="button" className="meta-review-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide players" : "Show players"}</button>}
    </div>
    {open && <div className="match-players">{[100, 200].map(teamId => {
      const team = game.players.filter(p => p.teamId === teamId);
      return <section className={`team-section ${team[0]?.win ? "team-won" : "team-lost"}`} key={teamId}>
        <header className="team-heading"><h3>{teamId === 100 ? "Blue Team" : "Red Team"}</h3><span>{team.length ? team[0].win ? "Victory" : "Defeat" : "No data"}</span></header>
        {team.map(player => <div className={`match-player${player.puuid === puuid ? " searched-player" : ""}`} key={player.puuid}>
          <ChampionPortrait key={player.champion} champion={player.champion} className="meta-table-portrait" version={version} />
          <div className="match-player-identity"><button type="button" className="player-name" disabled={!player.gameName || !player.gameTag} onClick={() => onPlayerClick(player.gameName, player.gameTag)}>{player.gameName || "Guest"}</button>{player.puuid === puuid && <span className="searched-player-label">Searched</span>}</div>
          <span className="team-kda">{player.kills} / {player.deaths} / {player.assists}</span><span className="team-cs">{player.cs} CS</span>
        </div>)}
      </section>;
    })}</div>}
  </article>;
}

export default function PersonalMeta({ puuid, region, onStatusChange, onPlayerClick }: { puuid: string; region: string; onStatusChange?: (status: MetaLoadStatus) => void; onPlayerClick: (name: string, tag: string) => void }) {
  const [report, setReport] = useState<MetaReport | null>(null);
  const [tab, setTab] = useState<Tab>("Overview");
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [selectedChampion, setSelectedChampion] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [championVersion, setChampionVersion] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { onStatusChange?.(loading ? "loading" : !report ? "idle" : report.nextCount !== null ? "partial" : "ready"); }, [loading, onStatusChange, report]);
  const hasReport = report !== null;
  useEffect(() => {
    if (!hasReport) return;
    let active = true;
    getLatestDataDragonVersion().then(version => { if (active) setChampionVersion(version); }).catch(() => {});
    return () => { active = false; };
  }, [hasReport]);

  async function analyze() {
    if (loading) return;
    const request = new AbortController(); controller.current = request; setLoading(true); setError("");
    try {
      let count: number | null = report?.nextCount ?? 10;
      while (count !== null && !request.signal.aborted) {
        const result = await getPersonalMeta(puuid, region, count, request.signal);
        if (request.signal.aborted) return;
        setReport(result); count = result.nextCount;
      }
    } catch (err) { if (!request.signal.aborted) setError(err instanceof Error ? err.message : "Could not load analysis."); }
    finally { if (!request.signal.aborted) setLoading(false); }
  }

  const roles = report?.roles ?? [];
  const role = roles.some(r => r.role === selectedRole) ? selectedRole! : report?.primaryRole ?? roles[0]?.role ?? "";
  const choices = report?.champions.filter(c => c.role === role) ?? [];
  const champion = choices.find(c => c.champion === selectedChampion) ?? choices[0];
  const comparable = !!champion && champion.recent.games >= 5 && champion.previous.games >= 5;
  const deathRise = comparable && champion.recent.deathsPerGame !== null && champion.previous.deathsPerGame !== null && champion.recent.deathsPerGame - champion.previous.deathsPerGame >= 1;
  const csDrop = comparable && role !== "UTILITY" && champion.recent.csPerMinute !== null && champion.previous.csPerMinute !== null && champion.previous.csPerMinute - champion.recent.csPerMinute >= 0.7;
  const recentGames = report?.games.slice(0, 20).filter(g => g.role === role && g.champion === champion?.champion) ?? [];
  const selectedGames = report?.games.filter(g => g.role === role && g.champion === champion?.champion) ?? [];
  const reviewGames = [...(recentGames.length ? recentGames : selectedGames)].sort((a, b) => deathRise ? b.deaths - a.deaths : csDrop ? a.cs / a.minutes - b.cs / b.minutes : 0).slice(0, 3);

  return <section className="personal-meta" aria-labelledby="meta-title">
    <div className="meta-heading"><div><span className="section-label">Explore your recent games</span><h2 id="meta-title">Personal Meta</h2><p>Find patterns in your results and games to review.</p></div>
      {(!report || report.nextCount !== null) && <button className="load-button" type="button" disabled={loading} onClick={() => void analyze()}>{loading ? "Analyzing…" : report ? "Continue analysis" : "Analyze my ranked games"}</button>}
    </div>
    <p className="meta-method">Based on up to 50 ranked Solo/Duo games from the last 90 days. Recent means the latest 20 eligible games across all champions. Results arrive in batches; a first analysis may take over a minute.</p>
    {loading && <div role="status" className="meta-loading"><div className="meta-loading-copy"><span className="section-label">Analysis in progress</span><h3>{report ? `${report.scanned} of ${report.available} matches checked` : "Finding your recent ranked games"}</h3><p>{report ? "Your current results are ready below. We’re adding the next batch now." : "We’re collecting your match results before comparing your games."}</p></div><div className={`meta-progress-track${report ? "" : " is-indeterminate"}`} aria-hidden="true"><span style={report ? { width: `${report.available ? Math.round(report.scanned / report.available * 100) : 0}%` } : undefined} /></div></div>}
    {error && <p role="alert" className="error-message">{error}</p>}
    {report && <><div className="meta-coverage">{report.overall.games} ranked games analyzed · {report.excluded} skipped · {report.nextCount !== null ? "Still analyzing — results may change" : "Analysis complete"}<span>Generated {new Date(report.generatedAt).toLocaleString()} · Patches {report.patches.join(", ") || "—"}</span></div>
      {report.overall.games === 0 ? <p className="meta-empty">No eligible ranked Solo/Duo matches found in this window. Remakes, very short games and early-surrender flags are excluded.</p> : <>
        <div className="meta-selection"><label>Role<select value={role} onChange={event => { setSelectedRole(event.target.value); setSelectedChampion(null); }}>{roles.map(r => <option key={r.role} value={r.role}>{roleName(r.role)} · {r.games} games</option>)}</select></label>
          <label>Champion<select value={champion?.champion ?? ""} onChange={event => setSelectedChampion(event.target.value)}>{choices.map(c => <option key={c.champion} value={c.champion}>{c.champion} · {c.games} games</option>)}</select></label></div>
        <div className="meta-tabs" aria-label="Analysis views">{tabs.map(name => <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</div>
        {champion && tab === "Overview" && <><div className="meta-direction"><ChampionPortrait key={champion.champion} champion={champion.champion} className="meta-featured-champion" version={championVersion} /><div><span className="section-label">Selected champion · {roleName(role)}</span><h3>{champion.champion}: {champion.wins} wins in {champion.games} games</h3><p>{value(champion.winRate, "%")} win rate in this sample. Matchups, teams and patch changes can affect results; this is not a prediction of future games.</p></div></div>
          <dl className="meta-stats meta-selected-stats"><div><dt>Games</dt><dd>{champion.games}</dd></div><div><dt>Win rate</dt><dd>{value(champion.winRate, "%")}</dd></div><div><dt>Deaths/game</dt><dd>{value(champion.deathsPerGame)}</dd></div><div><dt>CS/min</dt><dd>{value(champion.csPerMinute)}</dd></div></dl>
          <p className="meta-method">{champion.games < 10 ? "This is a small sample; treat the numbers as a starting point, not a verdict." : "These numbers describe only the analyzed games, not your whole season."}</p></>}
        {tab === "Statistics" && <><dl className="meta-stats"><div><dt>Win rate in analysis</dt><dd>{value(report.overall.winRate, "%")}</dd></div><div><dt>Latest {report.recent.games} games</dt><dd>{value(report.recent.winRate, "%")}</dd></div><div><dt>Earlier {report.previous.games} games</dt><dd>{value(report.previous.winRate, "%")}</dd></div><div><dt>Most-played role</dt><dd>{roleName(report.primaryRole)}</dd></div></dl>
          <div className="meta-table-wrap"><table className="meta-table"><caption>Results by champion and role · recent covers up to 20 games overall</caption><thead><tr><th scope="col">Champion / role</th><th scope="col">Games</th><th scope="col">W / L</th><th scope="col">Win rate</th><th scope="col">Recent W / L</th><th scope="col">KDA</th><th scope="col">CS/min</th><th scope="col">KP</th></tr></thead><tbody>{report.champions.map(c => <tr key={`${c.champion}:${c.role}`}><th scope="row"><span className="meta-table-champion"><ChampionPortrait champion={c.champion} className="meta-table-portrait" version={championVersion} /><span>{c.champion} · {roleName(c.role)}</span></span></th><td>{c.games}</td><td>{c.wins} / {c.losses}</td><td>{value(c.winRate, "%")}</td><td>{c.recent.games ? `${c.recent.wins} / ${c.recent.losses}` : "—"}</td><td>{value(c.kda)}</td><td>{value(c.csPerMinute)}</td><td>{value(c.killParticipation, "%")}</td></tr>)}</tbody></table></div>
          <div className="meta-table-wrap"><table className="meta-table"><caption>Results by role</caption><thead><tr><th scope="col">Role</th><th scope="col">Games</th><th scope="col">Win rate</th><th scope="col">Deaths/game</th><th scope="col">CS/min</th><th scope="col">Vision/min</th><th scope="col">Damage/min</th><th scope="col">Gold/min</th></tr></thead><tbody>{report.roles.map(r => <tr key={r.role}><th scope="row">{roleName(r.role)}</th><td>{r.games}</td><td>{value(r.winRate, "%")}</td><td>{value(r.deathsPerGame)}</td><td>{value(r.csPerMinute)}</td><td>{value(r.visionPerMinute)}</td><td>{value(r.damagePerMinute)}</td><td>{value(r.goldPerMinute)}</td></tr>)}</tbody></table></div>
          <p className="meta-method">KDA combines kills and assists for every death. KP is the percentage of your team’s kills you helped secure. A dash means the value was unavailable.</p></>}
        {champion && tab === "Improvement plan" && <><div className="meta-comparison"><h3>{champion.champion} in {roleName(role)}: patterns to investigate</h3>
          {comparable ? <><p>Comparing {champion.recent.games} games in your latest 20 eligible matches with {champion.previous.games} earlier games on the same champion and role.</p>
            <dl className="meta-stats"><div><dt>Recent deaths/game</dt><dd>{value(champion.recent.deathsPerGame)}</dd></div><div><dt>Earlier deaths/game</dt><dd>{value(champion.previous.deathsPerGame)}</dd></div><div><dt>Recent CS/min</dt><dd>{value(champion.recent.csPerMinute)}</dd></div><div><dt>Earlier CS/min</dt><dd>{value(champion.previous.csPerMinute)}</dd></div></dl>
            {deathRise && <p><strong>Deaths increased.</strong> Review a few recent games with more deaths and look for repeated situations.</p>}
            {csDrop && <p><strong>CS per minute decreased.</strong> Review a few recent games for missed waves or recall timing.</p>}
            {!deathRise && !csDrop && <p>No large change in these measures met our review thresholds. You can still explore your recent games below.</p>}</> : <p>Not enough games for a comparison yet: {champion.recent.games} recent and {champion.previous.games} earlier. We need at least five in each group on this champion and role.</p>}
          <p className="meta-method">These are patterns, not proof of mistakes or why a game was won or lost.</p></div>
          <div className="meta-review"><h3>Games to review</h3><p className="meta-method">{deathRise ? "Recent games with the most deaths in the comparison above." : csDrop ? "Recent games with the lowest CS per minute in the comparison above." : recentGames.length ? "Your latest games on this champion and role; these were not selected as mistakes." : "No games on this champion and role in your latest 20 eligible matches. Here are earlier games from the analyzed sample."} {" "}Open the players to explore the match; review the replay in the League client for context.</p>
            {reviewGames.length ? reviewGames.map(game => <ReviewCard key={game.matchId} game={game} puuid={puuid} version={championVersion} onPlayerClick={onPlayerClick} />) : <p className="meta-empty">No games on this champion and role in your latest 20 eligible matches. Choose another combination to see recent games.</p>}</div></>}
      </>}
      <details className="meta-rules"><summary>How this analysis works</summary><p>Recent and earlier groups do not overlap. They are split across all eligible games first, then filtered to the selected champion and role. Comparisons need five games in each group. We flag an increase of at least one death per game or a drop of at least 0.7 CS/min; farming prompts are not shown for support.</p><p>These fixed thresholds are prompts for review, not measures of skill or guarantees. Small samples, different opponents, game lengths and patches can change the results.</p></details>
    </>}
  </section>;
}

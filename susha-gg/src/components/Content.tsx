import type { PlayerData } from "../api/contracts";
import { getMatchesRequest } from "../api/getMatches";
import { useState } from "react";
import RankedSoloCard from "./RankedSoloCard";
import PersonalMeta, { type MetaLoadStatus } from "./PersonalMeta";
import { ChampionIcon, MatchAssetNote, MatchBuild } from "./MatchBuild";
import PlayerIdentity from "./PlayerIdentity";
import LiveGame from "./LiveGame";
import DailyNote from "./DailyNote";
import ReviewList, { ReviewNote } from "./ReviewList";
import { useReviewList } from "./useReviewList";

type ContentProps = {
  playerData: PlayerData | null;
  updateData: (newData: PlayerData) => void;
  searchPlayer: (
    gameName: string,
    gameTag: string,
    region: string
  ) => Promise<void>;
};

type MatchPlayer = PlayerData["simplifiedMatches"][number]["players"][number];
type Match = PlayerData["simplifiedMatches"][number];

function groupByLocalDay(matches: Match[]) {
  const groups = new Map<string, { date: Date | null; matches: Match[] }>();
  for (const match of matches) {
    const date = match.playedAt != null ? new Date(match.playedAt) : null;
    const valid = date && Number.isFinite(date.getTime()) ? date : null;
    const key = valid ? `${valid.getFullYear()}-${valid.getMonth()}-${valid.getDate()}` : "unknown";
    const group = groups.get(key) ?? { date: valid, matches: [] };
    group.matches.push(match);
    groups.set(key, group);
  }
  return [...groups.entries()].sort(([, a], [, b]) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity));
}

function DailySummary({ date, matches, expanded, onToggle, puuid, region, day }: { date: Date | null; matches: Match[]; expanded: boolean; onToggle: () => void; puuid: string; region: string; day: string }) {
  const wins = matches.filter(match => match.searchedPlayer.win).length;
  const duration = Math.floor(matches.reduce((total, match) => total + match.duration, 0) / 60);
  const championCounts = new Map<string, { count: number; version: string | null | undefined }>();
  const queueCounts = new Map<number, number>();
  for (const match of matches) {
    queueCounts.set(match.queueId, (queueCounts.get(match.queueId) ?? 0) + 1);
    const name = match.searchedPlayer.champion;
    const current = championCounts.get(name);
    championCounts.set(name, { count: (current?.count ?? 0) + 1, version: current?.version ?? match.gameVersion });
  }
  return <header className="daily-summary">
    <div className="daily-summary-heading"><h3>{date ? date.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : "Date unavailable"}</h3>
      <span>{matches.length} loaded {matches.length === 1 ? "game" : "games"}</span></div>
    <div className="daily-summary-stats"><strong>{wins}W / {matches.length - wins}L</strong><span>{Math.round(wins / matches.length * 100)}% win rate</span><span>{Math.floor(duration / 60) > 0 ? `${Math.floor(duration / 60)}h ` : ""}{duration % 60}m playtime</span></div>
    <p className="daily-queues">{[...queueCounts.entries()].map(([id, count]) => `${count} ${getQueueLabel(id)}`).join(" · ")}</p>
    <div className="daily-champions" aria-label="Champions played">{[...championCounts.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])).map(([name, data]) => <span className="daily-champion" key={name}><ChampionIcon champion={name} version={data.version} /><span>{name} <strong>×{data.count}</strong></span></span>)}</div>
    <button className="daily-toggle" type="button" aria-expanded={expanded} onClick={onToggle}>{expanded ? "Hide games" : "Show games"} <span aria-hidden="true">{expanded ? "−" : "+"}</span></button>
    {date && <DailyNote puuid={puuid} region={region} day={day} />}
  </header>;
}

function getQueueLabel(queueId: number) {
  if (queueId === 420) return "Ranked Solo";
  if (queueId === 440) return "Ranked Flex";
  if (queueId === 450) return "ARAM";
  return `Queue ${queueId}`;
}

function getRoleLabel(role: string) {
  return ({ TOP: "Top", JUNGLE: "Jungle", MIDDLE: "Mid", BOTTOM: "Bot", UTILITY: "Support" } as Record<string, string>)[role] ?? (role || "Unknown");
}

type TeamProps = {
  title: string;
  players: MatchPlayer[];
  won: boolean | undefined;
  searchedPlayerPuuid: string;
  version?: string | null;
  duration: number;
  maxDamage: number;
  onPlayerClick: (gameName: string, gameTag: string) => void;
};

function MatchTeam({
  title,
  players,
  won,
  searchedPlayerPuuid,
  version,
  duration,
  maxDamage,
  onPlayerClick,
}: TeamProps) {
  return (
    <section className={`team-section ${won ? "team-won" : "team-lost"}`}>
      <header className="team-heading">
        <h3>{title}</h3>
        <span>{won ? "Victory" : "Defeat"}</span>
      </header>

      {players.map((player) => {
        const isSearchedPlayer = player.puuid === searchedPlayerPuuid;
        const displayName = player.gameName
          ? player.gameName.length > 12
            ? `${player.gameName.slice(0, 12)}...`
            : player.gameName
          : "Guest";

        return (
          <div
            className={`match-player${isSearchedPlayer ? " searched-player" : ""}`}
            key={player.puuid}
          >
            <ChampionIcon champion={player.champion} version={version} />
            <div className="match-player-identity">
              <button
                type="button"
                className="player-name"
                title={`${player.gameName}#${player.gameTag}`}
                disabled={!player.gameName || !player.gameTag}
                onClick={() => onPlayerClick(player.gameName, player.gameTag)}
              >
                {displayName}
              </button>
              {isSearchedPlayer && (
                <span className="searched-player-label">Searched</span>
              )}
            </div>
            <span className="team-kda">
              {player.kills} / {player.deaths} / {player.assists}
            </span>
            <span className="team-cs">{player.cs} CS{duration > 0 ? ` · ${(player.cs / (duration / 60)).toFixed(1)}/m` : ""}</span>
            <div className="match-player-details"><MatchBuild player={player} version={version} full />
              <div className="player-damage"><span>Damage to champions: {player.damage == null ? "Unavailable" : player.damage.toLocaleString()}</span>{player.damage != null && <span className="damage-track" aria-hidden="true"><span style={{ width: `${maxDamage > 0 ? player.damage / maxDamage * 100 : 0}%` }} /></span>}</div>
            </div>
          </div>
        );
      })}
    </section>
  );
}

export default function Content({ playerData, updateData, searchPlayer }: ContentProps) {

  const [openMatchId, setOpenMatchId] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [activeView, setActiveView] = useState<"matches" | "sessions" | "meta" | "live">("matches");
  const [openDays, setOpenDays] = useState<Set<string>>(() => new Set());
  const [metaStatus, setMetaStatus] = useState<MetaLoadStatus>("idle");
  const [queue, setQueue] = useState("");
  const [champion, setChampion] = useState("");
  const [role, setRole] = useState("");
  const [result, setResult] = useState("");
  const [noteMatchId, setNoteMatchId] = useState<string | null>(null);
  const review = useReviewList(playerData?.puuid ?? "", playerData?.region ?? "");
  async function searchMatchPlayer(
  gameName: string,
  gameTag: string
) {
  if (!playerData) return;
  setOpenMatchId(null);
  await searchPlayer(gameName, gameTag, playerData.region);
}

  async function loadMoreMatches() {
  if (!playerData || !playerData.pagination.hasMore || isLoadingMore) {
    return;
  }

  setIsLoadingMore(true);

  try {
    const data = await getMatchesRequest(
      playerData.puuid,
      playerData.region,
      playerData.pagination.nextStart
    );

    updateData({
      ...playerData,
      simplifiedMatches: [
        ...playerData.simplifiedMatches,
        ...data.simplifiedMatches,
      ],
      pagination: data.pagination,
    });
  } catch (error) {
    console.error(error);
  } finally {
    setIsLoadingMore(false);
  }
}

  if (!playerData) {
    return null;
  }
  const matches = playerData.simplifiedMatches;
  const queues = [...new Set(matches.map(match => match.queueId))].sort((a, b) => a - b);
  const champions = [...new Set(matches.map(match => match.searchedPlayer.champion))].sort((a, b) => a.localeCompare(b));
  const roles = [...new Set(matches.map(match => match.searchedPlayer.role || "UNKNOWN"))].sort((a, b) => getRoleLabel(a).localeCompare(getRoleLabel(b)));
  const visibleMatches = matches.filter(match =>
    (!queue || String(match.queueId) === queue) &&
    (!champion || match.searchedPlayer.champion === champion) &&
    (!role || (match.searchedPlayer.role || "UNKNOWN") === role) &&
    (!result || (result === "win") === match.searchedPlayer.win)
  );
  const hasFilters = Boolean(queue || champion || role || result);
  const dailyGroups = groupByLocalDay(visibleMatches);
  const loadedIds = new Set(matches.map(match => match.matchId));
  function renderSavedDetails(id: string) {
    const match = matches.find(item => item.matchId === id);
    if (!match || !playerData) return null;
    const blueTeam = match.players.filter(player => player.teamId === 100);
    const redTeam = match.players.filter(player => player.teamId === 200);
    const maxDamage = Math.max(0, ...match.players.map(player => player.damage ?? 0));
    return <><div className="match-card-build"><span className="build-label">End-of-game build</span><MatchBuild player={match.searchedPlayer} version={match.gameVersion} /><MatchAssetNote version={match.gameVersion} /></div>
      <div className="match-players">{[blueTeam, redTeam].map((team, index) => <MatchTeam key={index} title={index === 0 ? "Blue Team" : "Red Team"} players={team} won={team[0]?.win} searchedPlayerPuuid={playerData.puuid} version={match.gameVersion} duration={match.duration} maxDamage={maxDamage} onPlayerClick={searchMatchPlayer} />)}</div></>;
  }
  const displayGroups = activeView === "sessions" ? dailyGroups : [["all", { date: null, matches: visibleMatches }] as const];
  function toggleDay(key: string) {
    setOpenDays(previous => { const next = new Set(previous); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  }
  function clearFilters() {
    setQueue(""); setChampion(""); setRole(""); setResult("");
  }
  return (
    <div className="content-container">
      <div className="player-info">
        <PlayerIdentity player={playerData} />

        <RankedSoloCard rankedSolo={playerData.rankedSolo} rankedFlex={playerData.rankedFlex} matches={matches} />
        <button className="meta-entry" type="button" onClick={() => setActiveView("meta")}>
          <span><span className="section-label">Personal Meta</span>Explore your results and find games to review.</span>
          <strong>{metaStatus === "loading" ? "Analyzing…" : metaStatus === "ready" ? "Ready" : metaStatus === "partial" ? "Continue" : "Explore"}<span aria-hidden="true">→</span></strong>
        </button>
      </div>
      <div className="result-main">
        <nav className="result-view-tabs" aria-label="Player result views">
          <button type="button" aria-pressed={activeView === "matches"} onClick={() => setActiveView("matches")}>Match history</button>
          <button type="button" aria-pressed={activeView === "sessions"} onClick={() => setActiveView("sessions")}>Daily Sessions</button>
          <button type="button" aria-pressed={activeView === "meta"} onClick={() => setActiveView("meta")}>
            Personal Meta{metaStatus === "loading" ? <span className="tab-status">Analyzing</span> : metaStatus === "ready" ? <span className="tab-status">Ready</span> : null}
          </button>
          <button type="button" aria-pressed={activeView === "live"} onClick={() => setActiveView("live")}>Live Game</button>
        </nav>
        <div className="result-view-content" hidden={activeView !== "matches" && activeView !== "sessions"}>
      <div className="player-matches">
        <div className="matches-heading">
          <div>
            <span className="section-label">Performance</span>
            <h2>{activeView === "sessions" ? "Daily Sessions" : "Recent matches"}</h2>
          </div>
          <span>{playerData.simplifiedMatches.length} loaded</span>
        </div>
        {matches.length > 0 && <div className="match-filters" aria-label="Match history filters">
          <div className="match-filter-controls">
            <label>Queue<select value={queue} onChange={event => setQueue(event.target.value)}><option value="">All queues</option>{queues.map(id => <option value={id} key={id}>{getQueueLabel(id)}</option>)}</select></label>
            <label>Champion<select value={champion} onChange={event => setChampion(event.target.value)}><option value="">All champions</option>{champions.map(name => <option value={name} key={name}>{name}</option>)}</select></label>
            <label>Role<select value={role} onChange={event => setRole(event.target.value)}><option value="">All roles</option>{roles.map(name => <option value={name} key={name}>{name === "UNKNOWN" ? "Unknown" : getRoleLabel(name)}</option>)}</select></label>
            <label>Result<select value={result} onChange={event => setResult(event.target.value)}><option value="">All results</option><option value="win">Victory</option><option value="loss">Defeat</option></select></label>
            <button type="button" className="match-filter-clear" onClick={clearFilters} disabled={!hasFilters}>Clear filters</button>
          </div>
          <p role="status">Showing {visibleMatches.length} of {matches.length} loaded matches. Filters apply to loaded matches only.</p>
        </div>}
  {matches.length === 0 && <p className="match-filter-empty">No matches found for this player.</p>}
  {matches.length > 0 && visibleMatches.length === 0 && <p className="match-filter-empty">No loaded matches match these filters. {playerData.pagination.hasMore ? "Try loading more matches or clearing the filters." : "Try clearing the filters."}</p>}
  {review.error && <p role="alert" className="error-message">{review.error}</p>}
  {activeView === "sessions" && visibleMatches.length > 0 && <p className="daily-note">Grouped by game start date in your local time zone. Summaries cover loaded{hasFilters ? ", filtered" : ""} games only; a day may be incomplete.</p>}
  {displayGroups.map(([key, group]) => <section className={activeView === "sessions" ? "daily-group" : undefined} key={key} aria-label={activeView === "sessions" ? group.date ? `Matches on ${group.date.toLocaleDateString()}` : "Matches with unavailable dates" : undefined}>
    {activeView === "sessions" && <DailySummary date={group.date} matches={group.matches} expanded={openDays.has(key)} onToggle={() => toggleDay(key)} puuid={playerData.puuid} region={playerData.region} day={key} />}
    {(activeView === "matches" || openDays.has(key)) && group.matches.map((match) => {
    const searchedPlayer = match.searchedPlayer;
    const saved = review.games.find(game => game.matchId === match.matchId);

    const isOpen = openMatchId === match.matchId;
    const blueTeam = match.players.filter(
      (player) => player.teamId === 100
    );
    const redTeam = match.players.filter(
      (player) => player.teamId === 200
    );

    const blueTeamWon = blueTeam[0]?.win;
    const redTeamWon = redTeam[0]?.win;
    const maxDamage = Math.max(0, ...match.players.map(player => player.damage ?? 0));

    return (
      <article
        className={`match-card-header ${searchedPlayer.win ? "victory" : "defeat"}`}
        key={match.matchId}
      >
        <div className="match-card">
          <div className="champion-info">
            <ChampionIcon champion={searchedPlayer.champion} version={match.gameVersion} />
            <div>
              <span className="match-result">
                {searchedPlayer.win ? "Victory" : "Defeat"}
              </span>
              <h3>{searchedPlayer.champion}</h3>
              <span className="queue-name">{getQueueLabel(match.queueId)}{match.playedAt != null ? ` · ${new Date(match.playedAt).toLocaleDateString()}` : ""}</span>
            </div>
          </div>

          <div className="kda-block">
            <strong>{searchedPlayer.kills} / {searchedPlayer.deaths} / {searchedPlayer.assists}</strong>
            <span>K / D / A</span>
          </div>

          <dl className="match-stats">
            <div><dt>Role</dt><dd>{searchedPlayer.role || "—"}</dd></div>
            <div><dt>CS</dt><dd>{searchedPlayer.cs}{match.duration > 0 ? ` · ${(searchedPlayer.cs / (match.duration / 60)).toFixed(1)}/m` : ""}</dd></div>
            <div><dt>Duration</dt><dd>{Math.floor(match.duration / 60)}m</dd></div>
          </dl>

          <button
            className="btn-show"
            type="button"
            aria-expanded={isOpen}
            onClick={() =>
              setOpenMatchId(isOpen ? null : match.matchId)
            }
          >
            {isOpen ? "Hide details" : "Match details"}
            <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
          </button>
        </div>
        <div className="match-card-build"><span className="build-label">End-of-game build</span><MatchBuild player={searchedPlayer} version={match.gameVersion} /><MatchAssetNote version={match.gameVersion} /></div>
        <div className="match-review-action"><button type="button" onClick={() => { if (saved || review.add(match)) setNoteMatchId(noteMatchId === match.matchId ? null : match.matchId); }}>{saved ? "Saved · Edit note" : "Save for review"}</button>
          {noteMatchId === match.matchId && saved && <ReviewNote key={match.matchId} initial={saved.note} onSave={note => review.update(match.matchId, { note })} onCancel={() => setNoteMatchId(null)} />}
        </div>

        {isOpen && (
          <div className="match-details"><p className="match-overview">{getQueueLabel(match.queueId)} · {match.playedAt != null ? new Date(match.playedAt).toLocaleDateString() : "Date unavailable"} · {Math.floor(match.duration / 60)}m {match.duration % 60}s · {match.gameVersion ? `Patch ${match.gameVersion.split(".").slice(0, 2).join(".")}` : "Patch unavailable"}<br />Damage bars are relative to the highest champion damage in this match.</p>
          <div className="match-players">
            <MatchTeam
              title="Blue Team"
              players={blueTeam}
              won={blueTeamWon}
              searchedPlayerPuuid={searchedPlayer.puuid}
              version={match.gameVersion}
              duration={match.duration}
              maxDamage={maxDamage}
              onPlayerClick={searchMatchPlayer}
            />
            <MatchTeam
              title="Red Team"
              players={redTeam}
              won={redTeamWon}
              searchedPlayerPuuid={searchedPlayer.puuid}
              version={match.gameVersion}
              duration={match.duration}
              maxDamage={maxDamage}
              onPlayerClick={searchMatchPlayer}
            />
          </div></div>
        )}
      </article>
    );
  })}</section>)}

  {playerData.pagination.hasMore && (
    <button
      type="button"
      onClick={loadMoreMatches}
      disabled={isLoadingMore}
      className="load-button"
    >
      {isLoadingMore ? "Loading..." : "Load more"}
    </button>
  )}
</div>
        </div>
        <div className="result-view-content" hidden={activeView !== "meta"}>
          <PersonalMeta puuid={playerData.puuid} region={playerData.region} onStatusChange={setMetaStatus} onPlayerClick={searchMatchPlayer} />
          <ReviewList games={review.games} error={review.error} loadedIds={loadedIds} queueLabel={getQueueLabel} update={review.update} remove={review.remove} renderDetails={renderSavedDetails} />
        </div>
        <div className="result-view-content" hidden={activeView !== "live"}>
          <LiveGame puuid={playerData.puuid} region={playerData.region} visible={activeView === "live"} />
        </div>
      </div>
    </div>
  )

}

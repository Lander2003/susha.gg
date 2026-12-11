import type { PlayerData } from "../api/contracts";

type RankedSoloCardProps = {
  rankedSolo: PlayerData["rankedSolo"];
  rankedFlex: PlayerData["rankedFlex"];
  matches: PlayerData["simplifiedMatches"];
};

export default function RankedSoloCard({ rankedSolo, rankedFlex, matches }: RankedSoloCardProps) {
  const recentRanked = matches.filter(match => match.queueId === 420).slice(0, 5);
  const winRate = rankedSolo && rankedSolo.wins + rankedSolo.losses > 0
    ? `${Math.round((rankedSolo.wins / (rankedSolo.wins + rankedSolo.losses)) * 100)}%` : "—";

  return (
    <div className="ranked-card">
      <span className="section-label">Ranked Solo/Duo</span>

      {rankedSolo ? <>
      <div className="rank-emblem-wrapper">
        <img
          src={`https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-emblem/emblem-${rankedSolo.tier.toLowerCase()}.png`}
          alt={`${rankedSolo.tier} emblem`}
          className="rank-emblem"
        />
      </div>

      <div className="rank-heading">
        <h2>{rankedSolo.tier} {rankedSolo.rank}</h2>
        <p>{rankedSolo.lp} LP</p>
      </div>

      <dl className="rank-stats">
        <div><dt>Wins</dt><dd>{rankedSolo.wins}</dd></div>
        <div><dt>Losses</dt><dd>{rankedSolo.losses}</dd></div>
        <div><dt>Win rate</dt><dd>{winRate}</dd></div>
        <div><dt>Games</dt><dd>{rankedSolo.totalGames}</dd></div>
      </dl>
      </> : <div className="unranked-state"><h2>Unranked</h2><p>No current Solo/Duo rank</p></div>}

      <section className="recent-ranked-form" aria-labelledby="recent-ranked-title">
        <h3 id="recent-ranked-title" className="section-label">Recent Solo/Duo</h3>
        {recentRanked.length > 0 ? <>
          <ol className="recent-ranked-results" aria-label="Recent Solo/Duo results, most recent first">
            {recentRanked.map(match => <li key={match.matchId} className={match.searchedPlayer.win ? "form-win" : "form-loss"} aria-label={match.searchedPlayer.win ? "Victory" : "Defeat"} title={match.searchedPlayer.win ? "Victory" : "Defeat"}>{match.searchedPlayer.win ? "W" : "L"}</li>)}
          </ol>
          <p>Showing {recentRanked.length} Solo/Duo {recentRanked.length === 1 ? "game" : "games"} from {matches.length} loaded {matches.length === 1 ? "match" : "matches"}.</p>
        </> : <p>{matches.length ? `No Solo/Duo games among ${matches.length} loaded ${matches.length === 1 ? "match" : "matches"}.` : "No matches loaded yet."}</p>}
      </section>
      <section className="ranked-flex" aria-labelledby="ranked-flex-title">
        <h3 id="ranked-flex-title" className="section-label">Ranked Flex</h3>
        {rankedFlex ? <><strong>{rankedFlex.tier} {rankedFlex.rank} · {rankedFlex.lp} LP</strong><span>{rankedFlex.wins}W / {rankedFlex.losses}L</span></> : <strong>{rankedFlex === null ? "Unranked" : "Rank unavailable"}</strong>}
      </section>
    </div>
  );
}

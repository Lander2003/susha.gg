import { useEffect, useState } from "react";
import type { PlayerData } from "../api/contracts";
import { getLatestDataDragonVersion } from "../api/gameAssets";

export default function PlayerIdentity({ player }: { player: PlayerData }) {
  const [version, setVersion] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState("");
  const iconId = player.profile?.profileIconId;
  useEffect(() => {
    if (iconId == null) return;
    let active = true;
    getLatestDataDragonVersion().then(value => { if (active) setVersion(value); }).catch(() => {});
    return () => { active = false; };
  }, [iconId]);
  const iconUrl = iconId != null && version ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/profileicon/${iconId}.png` : "";
  return <div className="player-identity">
    <div className="profile-icon" aria-label={iconUrl && iconUrl !== failedUrl ? "Player profile icon" : "Profile icon unavailable"} role="img">
      <span aria-hidden="true">{player.gameName.slice(0, 2).toUpperCase()}</span>
      {iconUrl && iconUrl !== failedUrl && <img src={iconUrl} alt="" onError={() => setFailedUrl(iconUrl)} />}
      {player.profile && <span className="profile-level">{player.profile.summonerLevel}</span>}
    </div>
    <div className="player-identity-copy"><span className="section-label">Current player</span>
      <h1>{player.gameName}</h1><p>#{player.gameTag}<span className="region-badge">{player.region}</span></p>
      {player.profile ? <span className="sr-only">Level {player.profile.summonerLevel}</span> : <span className="profile-level-label">Level unavailable</span>}
    </div>
  </div>;
}

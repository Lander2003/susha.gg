import { useEffect, useState } from "react";
import type { z } from "zod";
import type { matchPlayerSchema } from "../api/contracts";
import { getGameAssets, type GameAssets } from "../api/gameAssets";

type Player = z.infer<typeof matchPlayerSchema>;
type Asset = { name: string; image: string };
// Data Dragon's rune list does not include stat shards.
const shardNames: Record<number, string> = { 5001: "Scaling health", 5002: "Armor", 5003: "Magic resistance", 5005: "Attack speed", 5007: "Ability haste", 5008: "Adaptive force", 5010: "Movement speed", 5011: "Health", 5013: "Tenacity and slow resistance" };

function useAssets(version?: string | null) {
  const [result, setResult] = useState<{ key: string; data: GameAssets | null } | null>(null);
  const key = version ?? "latest";
  useEffect(() => {
    let active = true;
    getGameAssets(version).then(data => { if (active) setResult({ key, data }); }).catch(() => { if (active) setResult({ key, data: null }); });
    return () => { active = false; };
  }, [key, version]);
  return result?.key === key ? result.data : null;
}

function AssetIcon({ id, asset, kind }: { id: number | null | undefined; asset?: Asset; kind: string }) {
  const [open, setOpen] = useState(false);
  if (id === 0) return <span className="build-empty" aria-label={`Empty ${kind} slot`} title={`Empty ${kind} slot`} />;
  if (id == null) return <span className="build-empty" aria-label={`${kind} unavailable`} title={`${kind} unavailable`}>—</span>;
  const label = asset?.name ?? `${kind} ${id} (name unavailable)`;
  return <span className="build-icon-wrap"><button type="button" className="build-icon" aria-label={label} aria-pressed={open} title={label} onClick={() => setOpen(!open)} onBlur={() => setOpen(false)}>
    <span aria-hidden="true">?</span>{asset?.image && <img src={asset.image} alt="" loading="lazy" onError={event => { event.currentTarget.style.display = "none"; }} />}
  </button>{open && <span className="build-tooltip" role="tooltip">{label}</span>}</span>;
}

export function ChampionIcon({ champion, version }: { champion: string; version?: string | null }) {
  const assets = useAssets(version);
  const [failedVersion, setFailedVersion] = useState("");
  const url = assets ? `https://ddragon.leagueoflegends.com/cdn/${assets.version}/img/champion/${encodeURIComponent(champion)}.png` : "";
  return <span className="match-champion-icon" aria-label={champion} role="img"><span aria-hidden="true">{champion.slice(0, 2).toUpperCase()}</span>{url && failedVersion !== url && <img src={url} alt="" loading="lazy" onError={() => setFailedVersion(url)} />}</span>;
}

export function MatchAssetNote({ version }: { version?: string | null }) {
  const assets = useAssets(version);
  const patch = version?.match(/^(\d+\.\d+)\./)?.[1];
  if (!assets || !patch || assets.version.startsWith(`${patch}.`)) return null;
  return <p className="match-asset-note">Assets for patch {patch} are unavailable; showing version {assets.version} where possible.</p>;
}

export function MatchBuild({ player, version, full = false }: { player: Player; version?: string | null; full?: boolean }) {
  const assets = useAssets(version);
  const runes = player.runes;
  return <div className={`match-build${full ? " match-build-full" : ""}`}>
    <div className="build-items" aria-label="End-of-game items">{(player.items ?? Array(7).fill(null)).map((id, index) => <span className={index === 6 ? "build-trinket" : ""} key={index}><AssetIcon id={id} asset={id != null ? assets?.items[id] : undefined} kind={index === 6 ? "trinket" : "item"} /></span>)}</div>
    <div className="build-loadout" aria-label="Summoner spells and runes">{(player.spells ?? [null, null]).map((id, index) => <AssetIcon key={index} id={id} asset={id != null ? assets?.spells[id] : undefined} kind="summoner spell" />)}
      <AssetIcon id={runes?.primary[0]} asset={runes?.primary[0] != null ? assets?.runes[runes.primary[0]] : undefined} kind="keystone" />
      <AssetIcon id={runes?.secondaryStyle} asset={runes?.secondaryStyle != null ? assets?.runes[runes.secondaryStyle] : undefined} kind="secondary rune tree" />
    </div>
    {full && <details className="rune-details"><summary>Runes</summary>{runes ? <div className="rune-page">
      <p><strong>Primary:</strong> {runes.primaryStyle == null ? "Unavailable" : assets?.runes[runes.primaryStyle]?.name ?? `Tree ${runes.primaryStyle}`}</p>
      <div className="rune-icons">{runes.primary.length ? runes.primary.map((id, i) => <AssetIcon key={`${id}-${i}`} id={id} asset={assets?.runes[id]} kind="rune" />) : <span>Unavailable</span>}</div>
      <p><strong>Secondary:</strong> {runes.secondaryStyle == null ? "Unavailable" : assets?.runes[runes.secondaryStyle]?.name ?? `Tree ${runes.secondaryStyle}`}</p>
      <div className="rune-icons">{runes.secondary.length ? runes.secondary.map((id, i) => <AssetIcon key={`${id}-${i}`} id={id} asset={assets?.runes[id]} kind="rune" />) : <span>Unavailable</span>}</div>
      <p><strong>Stat shards:</strong> {runes.shards.length ? runes.shards.map(id => shardNames[id] ?? `Unknown shard (${id})`).join(", ") : "Unavailable"}</p>
    </div> : <p className="rune-page">Rune data unavailable for this match.</p>}</details>}
  </div>;
}

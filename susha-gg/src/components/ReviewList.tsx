import { useId, useState, type ReactNode } from "react";
import { ChampionIcon } from "./MatchBuild";
import type { SavedGame } from "./useReviewList";

export function ReviewNote({ initial, onSave, onCancel }: { initial: string; onSave: (note: string) => boolean; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial);
  const id = useId();
  return <div className="review-note-editor"><label htmlFor={id}>Why do you want to review this game? <span>(optional)</span></label>
    <textarea id={id} rows={3} maxLength={1000} value={draft} onChange={event => setDraft(event.target.value)} />
    <span className="review-note-count">{draft.length} / 1000</span>
    <div className="review-actions"><button type="button" onClick={() => { if (onSave(draft.trim())) onCancel(); }}>Save note</button><button type="button" onClick={onCancel}>Cancel</button></div>
  </div>;
}

type ReviewProps = { games: SavedGame[]; error: string; loadedIds: Set<string>; queueLabel: (id: number) => string;
  update: (id: string, changes: Partial<Pick<SavedGame, "note" | "reviewed">>) => boolean;
  remove: (id: string) => boolean; renderDetails: (id: string) => ReactNode };

function ReviewCard({ game, loaded, queueLabel, update, remove, renderDetails }: Omit<ReviewProps, "games" | "error" | "loadedIds"> & { game: SavedGame; loaded: boolean }) {
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  return <article className="saved-review-card">
    <div className="saved-review-heading"><ChampionIcon champion={game.champion} version={game.gameVersion} /><div><strong>{game.champion} · {game.win ? "Victory" : "Defeat"}</strong><span>{queueLabel(game.queueId)} · {game.playedAt !== null && Number.isFinite(new Date(game.playedAt).getTime()) ? new Date(game.playedAt).toLocaleDateString() : "Date unavailable"}</span></div><strong>{game.kills} / {game.deaths} / {game.assists}</strong></div>
    <p className="saved-review-snapshot">Saved snapshot{loaded ? " · Full details available from loaded matches" : " · Full details unavailable until this match is loaded"}</p>
    {editing ? <ReviewNote initial={game.note} onSave={note => update(game.matchId, { note })} onCancel={() => setEditing(false)} /> : <>{game.note && <p className="saved-review-note">{game.note}</p>}<div className="review-actions">
      <button type="button" onClick={() => setEditing(true)}>{game.note ? "Edit note" : "Add note"}</button>
      <button type="button" onClick={() => update(game.matchId, { reviewed: !game.reviewed })}>{game.reviewed ? "Mark as not reviewed" : "Mark reviewed"}</button>
      <button type="button" onClick={() => remove(game.matchId)}>Remove</button>
      {loaded && <button type="button" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? "Hide details" : "Show details"}</button>}
    </div></>}
    {loaded && details && <div className="saved-review-details">{renderDetails(game.matchId)}</div>}
  </article>;
}

export default function ReviewList({ games, error, loadedIds, queueLabel, update, remove, renderDetails }: ReviewProps) {
  const active = games.filter(game => !game.reviewed);
  const reviewed = games.filter(game => game.reviewed);
  const card = (game: SavedGame) => <ReviewCard key={game.matchId} game={game} loaded={loadedIds.has(game.matchId)} queueLabel={queueLabel} update={update} remove={remove} renderDetails={renderDetails} />;
  return <section className="personal-meta saved-review-list" aria-labelledby="review-list-title">
    <span className="section-label">Your saved games</span><h2 id="review-list-title">Review List</h2>
    <p className="meta-method">Games you choose to save, separate from analysis suggestions. Stored only in this browser on this device; clearing site data deletes them.</p>
    {error && <p role="alert" className="error-message">{error}</p>}
    {active.length ? active.map(card) : <p className="meta-empty">No games waiting for review. Save a game from match history to add it here.</p>}
    {reviewed.length > 0 && <details className="saved-reviewed"><summary>Reviewed ({reviewed.length})</summary>{reviewed.map(card)}</details>}
  </section>;
}

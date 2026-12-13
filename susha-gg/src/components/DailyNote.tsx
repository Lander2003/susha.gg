import { useId, useState } from "react";

const MAX_LENGTH = 1000;

export default function DailyNote({ puuid, region, day }: { puuid: string; region: string; day: string }) {
  const storageKey = `susha:daily-note:v1:${encodeURIComponent(region)}:${encodeURIComponent(puuid)}:${day}`;
  const inputId = useId();
  const [initial] = useState(() => {
    try { return { note: localStorage.getItem(storageKey) ?? "", unavailable: false }; }
    catch { return { note: "", unavailable: true }; }
  });
  const [note, setNote] = useState(initial.note);
  const [draft, setDraft] = useState(initial.note);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(initial.unavailable ? "Notes are unavailable because browser storage could not be accessed." : "");

  function save() {
    const value = draft.trim();
    if (!value) { setError("Write a note before saving, or choose Cancel."); return; }
    try {
      localStorage.setItem(storageKey, value);
      setNote(value); setDraft(value); setEditing(false); setError("");
    } catch { setError("Could not save your note. Your draft is still here; check your browser storage and try again."); }
  }
  function remove() {
    try { localStorage.removeItem(storageKey); setNote(""); setDraft(""); setError(""); }
    catch { setError("Could not delete your note. Please check your browser storage and try again."); }
  }
  function cancel() { setDraft(note); setEditing(false); setError(""); }

  return <div className="daily-note-editor">
    <div className="daily-note-heading"><strong>Daily note</strong><span>Saved only in this browser on this device. Clearing site data deletes notes.</span></div>
    {editing ? <>
      <label className="daily-note-label" htmlFor={inputId}>Your note for this day</label>
      <textarea id={inputId} value={draft} maxLength={MAX_LENGTH} onChange={event => setDraft(event.target.value)} rows={3} />
      <div className="daily-note-counter">{draft.length} / {MAX_LENGTH}</div>
      <div className="daily-note-actions"><button type="button" onClick={save}>Save note</button><button type="button" onClick={cancel}>Cancel</button></div>
    </> : <>
      {note && <p className="daily-note-preview">{note}</p>}
      <div className="daily-note-actions"><button type="button" onClick={() => { setEditing(true); setError(""); }}>{note ? "Edit note" : "Add note"}</button>{note && <button type="button" onClick={remove}>Delete note</button>}</div>
    </>}
    {error && <p className="daily-note-error" role="alert">{error}</p>}
  </div>;
}

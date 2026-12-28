"use client";

import { useEffect, useState } from "react";
import { anki } from "@/lib/anki/connect";
import { cleanField, htmlToText } from "@/lib/anki/fields";
import { listeningOnlyField, readingField } from "@/lib/anki/noteType";
import { pbTags, type VocabNote } from "@/lib/anki/vocab";

const language = "Thai";
// How many notes are ticked to begin with, so a long list doesn't turn into
// hundreds of new cards at once.
const batch = 20;
// Anki calls a card mature once its interval is this many days.
const knownDays = 21;

// Romanization or English written in the Thai field, which would be on the
// front of the card.
const givesAway = (note: VocabNote) => /[a-z]/i.test(cleanField(note.fields[language] || "", language).leftover);

// The Thai reading tab: gives notes a reading card, with the Thai in a
// loopless font, by filling their Reading field.
export function ReadingCards({ ready }: { ready: boolean }) {
  const [query, setQuery] = useState("");
  const [knownOnly, setKnownOnly] = useState(true);
  const [tags, setTags] = useState<string[]>([]);
  const [notes, setNotes] = useState<VocabNote[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  useEffect(() => { void anki.getTags().then(setTags).catch(() => {}); }, []);

  const firstBatch = (list: VocabNote[]) => new Set(list.filter((note) => !givesAway(note)).slice(0, batch).map((note) => note.noteId));

  async function find() {
    setBusy(true);
    setStatus("Finding notes...");
    try {
      const known = knownOnly ? `"card:${language} → English" prop:ivl>=${knownDays} ` : "";
      // In brackets, so an "or" in the learner's search stays inside it.
      const search = query.trim() ? `(${query.trim()})` : "";
      const found = (await anki.notesMatching(`${language}:_* -${readingField}:_* -${listeningOnlyField}:_* ${known}${search}`)).sort((a, b) => a.noteId - b.noteId);
      setNotes(found);
      setPicked(firstBatch(found));
      setStatus(found.length ? "" : `No ${knownOnly ? "well-known " : ""}${language} notes without a reading card${query.trim() ? " match that search" : " were found"}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Notes could not be loaded from Anki.");
    } finally {
      setBusy(false);
    }
  }

  async function addCards() {
    if (!notes || !picked.size) return;
    setBusy(true);
    setDone(0);
    setStatus("Adding reading cards...");
    const finished = new Set<number>();
    let message = "";
    try {
      for (const note of notes.filter((item) => picked.has(item.noteId))) {
        await anki.updateFields(note.noteId, { [readingField]: "yes" });
        finished.add(note.noteId);
        await anki.addTags([note.noteId], [pbTags.reading]);
        setDone(finished.size);
      }
      message = `Gave ${finished.size} note${finished.size === 1 ? "" : "s"} a reading card in Polyglot::Reading::${language}. Their usual cards are unchanged. Sync Anki to get them on your phone.`;
    } catch (error) {
      message = `${error instanceof Error ? error.message : "Anki could not be updated."} ${finished.size} of ${picked.size} notes were done.`;
    } finally {
      setNotes(notes.filter((note) => !finished.has(note.noteId)));
      setPicked(new Set([...picked].filter((noteId) => !finished.has(noteId))));
      setStatus(message);
      setBusy(false);
    }
  }

  const toggle = (noteId: number) => setPicked((current) => {
    const next = new Set(current);
    if (next.has(noteId)) next.delete(noteId); else next.add(noteId);
    return next;
  });

  if (!ready) return <div className="settings-panel anki-panel"><p className="anki-note">Your Polyglot Vocab note type doesn&apos;t have Thai reading cards yet. Click <b>Add Thai reading cards</b> above first.</p></div>;

  return (
    <div className="settings-panel anki-panel">
      <p className="anki-note">Practise reading the <b>loopless</b> Thai letters used on signs and in subtitles. A reading card shows the Thai in a loopless font, which changes from day to day; the back shows the same text in a looped font, with the audio. The cards go in <code>Polyglot::Reading::{language}</code>, and the notes keep their usual cards.</p>
      <div className="book-audio-pick">
        <label className="book-audio-tag">
          <span>Anki search (optional)</span>
          <input list="reading-tags" value={query} placeholder="tag:source::TSP::3" disabled={busy} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void find(); }} />
          <datalist id="reading-tags">{tags.map((item) => <option key={item} value={`tag:${item}`} />)}</datalist>
        </label>
        <button className="save-input-button" type="button" disabled={busy} onClick={() => void find()}>Find notes</button>
      </div>
      <label className="anki-checkbox">
        <input type="checkbox" checked={knownOnly} disabled={busy} onChange={(event) => setKnownOnly(event.target.checked)} />
        Only words I already know (Thai → English card at {knownDays} days or more), so the script is the only hard part
      </label>
      {status && <p className="example-status" role="status">{status}</p>}
      {notes && notes.length > 0 && (
        <>
          <div className="input-action-row">
            <span className="anki-note">{picked.size} of {notes.length} ticked</span>
            <button className="text-button" type="button" disabled={busy} onClick={() => setPicked(firstBatch(notes))}>Select first {batch}</button>
            <button className="text-button" type="button" disabled={busy} onClick={() => setPicked(new Set(notes.map((note) => note.noteId)))}>Select all</button>
            <button className="text-button" type="button" disabled={busy} onClick={() => setPicked(new Set())}>Select none</button>
          </div>
          <ul className="listening-existing-list">
            {notes.map((note) => (
              <li key={note.noteId}>
                <label className="anki-checkbox">
                  <input type="checkbox" checked={picked.has(note.noteId)} disabled={busy} onChange={() => toggle(note.noteId)} />
                  <span><b>{cleanField(note.fields[language] || "", language).text}</b> — {htmlToText(note.fields.English || "").replace(/\n/g, " ")}{givesAway(note) && <em> (the Thai field also has Latin letters, which would show on the front: tidy it first)</em>}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="input-action-row">
            <button className="save-input-button" type="button" disabled={busy || !picked.size} onClick={() => void addCards()}>Give {picked.size} note{picked.size === 1 ? "" : "s"} a reading card</button>
            {busy && done > 0 && <span className="anki-progress"><progress max={picked.size} value={done} /> {done} of {picked.size}</span>}
          </div>
        </>
      )}
    </div>
  );
}

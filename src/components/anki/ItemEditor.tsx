"use client";

import { useEffect, useState } from "react";
import { analyze, describeSelection, type AnalysisOptions } from "@/components/anki/api";
import { playData } from "@/components/anki/ClipMatcher";
import { itemEnglishNoteHtml, itemNotesHtml, saveItem, type ItemDraft, type ItemOutcome } from "@/components/anki/saveItem";
import { BranchQueue } from "@/components/anki/BranchQueue";
import { DictEntriesEditor } from "@/components/dictionary/DictEntriesEditor";
import { JapaneseDictionaryPanel } from "@/components/dictionary/JapaneseDictionaryPanel";
import { TagInput, parseTags, useSelectionMenu } from "@/components/anki/selection";
import { useJapaneseLookup } from "@/components/dictionary/LookupPopups";
import { classifyItem, type ItemKind } from "@/lib/anki/classify";
import { cleanField } from "@/lib/anki/fields";
import { lookUpDictItems } from "@/lib/dictionary/client";
import { isJapaneseTerm } from "@/lib/dictionary/japanese";
import { mergeDictItems, type DictNoteItem } from "@/lib/dictionary/notesBlock";
import type { BranchItem } from "@/lib/anki/prompts";
import { notesField, readingLabel, readingLanguages, sentenceTemplateId, wordTemplateId, type AnkiLanguage, type VocabNote } from "@/lib/anki/vocab";

export type { ItemOutcome };

type ItemEditorProps = {
  item: BranchItem;
  language: AnkiLanguage;
  // Where the item was seen, for the back-reference line, e.g. "ลาก่อน (goodbye)".
  seenIn: string;
  // An existing note with exactly this text, if any.
  match: VocabNote | null;
  options: AnalysisOptions;
  // Depth of the branch this item belongs to.
  depth: number;
  tagSuggestions: string[];
  onDone: (outcome: ItemOutcome) => void;
  // Given for saved-for-later items: delete it from the list instead of
  // skipping it (which keeps it for later).
  onDelete?: () => void;
  // Japanese word cards start with their dictionary entries looked up.
  autoDictionary?: boolean;
};

// The one-line fields wrap as textareas, but a pasted line break becomes a space.
const oneLine = (value: string) => value.replace(/\s*\n\s*/g, " ");

// Adds one item found in an analysis to Anki: as a new note with its brief
// comment, as a new note with a fresh full analysis, or — when the item is
// already in Anki — as a comment appended to that note. New notes get
// learning-language audio straight away. An item with a full analysis can
// itself be branched from, one level deeper.
export function ItemEditor({ item, language, seenIn, match, options, depth, tagSuggestions, onDone, onDelete, autoDictionary = false }: ItemEditorProps) {
  const [text, setText] = useState(item.text);
  const [english, setEnglish] = useState(item.english);
  const [reading, setReading] = useState(item.reading);
  const [comment, setComment] = useState(item.comment);
  const [explanation, setExplanation] = useState(item.explanation);
  const [target, setTarget] = useState<"new" | "existing">(match ? "existing" : "new");
  const [kind, setKind] = useState<ItemKind>(() => classifyItem(item.text, language).kind);
  const [analysis, setAnalysis] = useState("");
  const [newTags, setNewTags] = useState((item.tags || []).join(" "));
  const [subBranch, setSubBranch] = useState<{ items?: BranchItem[] } | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  // Japanese dictionary entries for the card: looked up with the button, or
  // added from a right-click lookup box; editable before saving.
  const [dict, setDict] = useState<DictNoteItem[]>([]);
  const japanese = language === "Japanese";
  const canBranch = target === "new" && Boolean(analysis.trim());
  const lookup = useJapaneseLookup(japanese ? (items) => setDict((current) => mergeDictItems(current, items)) : undefined);
  const selectionMenu = useSelectionMenu(canBranch ? (selected) => void branchSelection(selected) : undefined, undefined, japanese ? lookup.open : undefined);

  const usesReading = readingLanguages.has(language);
  const matchEnglish = match ? cleanField(match.fields.English || "", "English").text : "";

  const draft: ItemDraft = { language, text, english, reading, comment, explanation, seenIn, match, target, analysis, kind, tags: parseTags(newTags), dict, audio: item.audio, audio2: item.audio2, audio2Voice: item.audio2Voice };

  async function addDictionary(mode: "word" | "sentence") {
    setBusy(true);
    setStatus("Looking up the dictionary...");
    try {
      const items = await lookUpDictItems(text.trim(), mode);
      setDict(items);
      setStatus(items.length ? "" : mode === "word" ? "Not found in the dictionary." : "Nothing hard enough here: no kanji beyond elementary school and no uncommon words.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The dictionary couldn't be looked up.");
    } finally {
      setBusy(false);
    }
  }

  // "Add dictionary entries to word cards": a word card opens with them.
  useEffect(() => {
    if (!autoDictionary || !japanese || !isJapaneseTerm(item.text)) return;
    let cancelled = false;
    lookUpDictItems(item.text.trim(), "word").then((items) => { if (!cancelled) setDict((current) => current.length ? current : items); }, () => {});
    return () => { cancelled = true; };
  }, [autoDictionary, japanese, item.text]);
  const preview = itemNotesHtml(draft);
  const englishPreview = itemEnglishNoteHtml(draft);

  async function runAnalysis() {
    setBusy(true);
    setStatus("Analyzing...");
    try {
      setAnalysis(await analyze(text.trim(), language, kind === "word" ? wordTemplateId(language) : sentenceTemplateId(language), options));
      setStatus("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The analysis could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  async function branchSelection(selected: string) {
    if (!canBranch) return;
    setBusy(true);
    setStatus(`Looking up “${selected.slice(0, 40)}”...`);
    try {
      const found = await describeSelection(selected, analysis, language, options.providerId);
      setStatus("");
      setSubBranch({ items: [found] });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The selection could not be looked up.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setStatus("Saving to Anki...");
    try {
      const { outcome, audioFailed } = await saveItem(draft, setStatus);
      if (audioFailed) window.alert("The note was added, but its audio couldn't be recorded. A Bulk audio run will add it later.");
      onDone(outcome);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The note could not be saved.");
      setBusy(false);
    }
  }

  // A deeper branch replaces this editor until it finishes; this item's
  // unsaved work is kept and shown again afterwards.
  if (subBranch) {
    return (
      <BranchQueue
        language={language}
        parentText={text.trim()}
        parentEnglish={english.trim()}
        analysis={analysis}
        options={options}
        items={subBranch.items}
        depth={depth + 1}
        tagSuggestions={tagSuggestions}
        onFinish={() => setSubBranch(null)}
      />
    );
  }

  return (
    <div className="anki-item-editor">
      {match && (
        <div className="anki-warning" role="note">
          <p><b>Already in Anki:</b> a note has exactly this {language} text{matchEnglish ? <> (&ldquo;{matchEnglish}&rdquo;)</> : ""}.</p>
          <label className="anki-checkbox"><input type="radio" checked={target === "existing"} onChange={() => setTarget("existing")} /> Add the explanations to that note ({notesField(language)} and its English note)</label>
          <label className="anki-checkbox"><input type="radio" checked={target === "new"} onChange={() => setTarget("new")} /> Add a new note anyway</label>
        </div>
      )}

      <div className="anki-item-fields">
        <label className="anki-field-edit">{language}
          <textarea className="anki-short-input" rows={1} value={text} disabled={target === "existing"} onChange={(event) => setText(oneLine(event.target.value))} onContextMenu={japanese ? selectionMenu.onContextMenu : undefined} />
        </label>
        {target === "new" && (
          <label className="anki-field-edit">English
            <textarea className="anki-short-input" rows={1} value={english} onChange={(event) => setEnglish(oneLine(event.target.value))} />
          </label>
        )}
        {target === "new" && usesReading && (
          <label className="anki-field-edit">{readingLabel(language)}
            <textarea className="anki-short-input" rows={1} value={reading} onChange={(event) => setReading(oneLine(event.target.value))} />
          </label>
        )}
        <label className="anki-field-edit">Brief explanation in {language} (goes in {notesField(language)})
          <textarea className="anki-short-input" rows={2} value={explanation} onChange={(event) => setExplanation(event.target.value)} />
        </label>
        <label className="anki-field-edit">Brief explanation in English (goes in the English note)
          <textarea className="anki-short-input" rows={2} value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
      </div>
      {item.audio && (
        <p className="anki-note">Audio: the source&apos;s own recording, not text-to-speech{target === "existing" ? " (it replaces the existing note's audio)" : ""}. <button className="text-button" type="button" onClick={() => playData(item.audio!)}>▶ Play</button>{item.audio2 && <> <button className="text-button" type="button" onClick={() => playData(item.audio2!)}>▶ Audio 2</button></>}</p>
      )}

      {japanese && (
        <>
          <div onContextMenu={selectionMenu.onContextMenu}><JapaneseDictionaryPanel text={text} /></div>
          <div className="anki-dict-tool">
            <div className="input-action-row">
              <button className="preview-prompt-button" type="button" disabled={busy || !text.trim()} onClick={() => void addDictionary(isJapaneseTerm(text) ? "word" : "sentence")}>{dict.length ? "Look up dictionary entries again" : "Add dictionary entries"}</button>
              {dict.length > 0 && <button className="text-button" type="button" disabled={busy} onClick={() => setDict([])}>Remove dictionary entries</button>}
            </div>
            <p className="anki-note">
              {isJapaneseTerm(text) ? "The word's JMdict entries and each of its kanji with other words that use it" : "Only the hard parts: the hardest kanji and the words that use them or aren't everyday words"} — no AI, saved under the reading.
              {" "}Or select a word in the {language} text or the dictionary panel, right-click → Look up, and click <b>Add to this card</b>.
            </p>
            {dict.length > 0 && (
              <>
                <p className="anki-note">Edit any line, or click × to leave it out.</p>
                <DictEntriesEditor items={dict} disabled={busy} onChange={setDict} />
              </>
            )}
          </div>
        </>
      )}

      {target === "new" && (
        <div className="anki-template-choice" role="radiogroup" aria-label="Analysis template">
          <label><input type="radio" checked={kind === "word"} onChange={() => setKind("word")} /> Word analysis</label>
          <label><input type="radio" checked={kind === "sentence"} onChange={() => setKind("sentence")} /> Sentence guide</label>
          <button className="preview-prompt-button" type="button" disabled={busy || !text.trim()} onClick={() => void runAnalysis()}>{analysis ? "Regenerate analysis" : "Analyze fully (optional)"}</button>
          {analysis && <button className="text-button" type="button" disabled={busy} onClick={() => setAnalysis("")}>Drop analysis</button>}
        </div>
      )}
      {canBranch && (
        <label className="anki-field-edit">Analysis (Markdown, editable)
          <textarea value={analysis} onChange={(event) => setAnalysis(event.target.value)} />
        </label>
      )}

      <p className="result-label">{notesField(language)} as it will appear under &ldquo;more&rdquo;</p>
      <div className="anki-card-preview" onContextMenu={canBranch || japanese ? selectionMenu.onContextMenu : undefined} dangerouslySetInnerHTML={{ __html: preview }} />
      {selectionMenu.element}
      {lookup.element}
      {englishPreview && (
        <>
          <p className="result-label">English note</p>
          <div className="anki-card-preview" dangerouslySetInnerHTML={{ __html: englishPreview }} />
        </>
      )}
      {canBranch && (
        <div className="input-action-row">
          <button className="preview-prompt-button" type="button" disabled={busy} onClick={() => setSubBranch({})}>Branch from examples</button>
          <span className="anki-note">Or right-click selected text in the preview. You&apos;ll come back here afterwards.</span>
        </div>
      )}

      <div className="anki-tag-row">
        <TagInput id={`anki-item-tags-${depth}`} value={newTags} onChange={setNewTags} current={target === "existing" && match ? match.tags : []} suggestions={tagSuggestions} />
      </div>

      <div className="result-actions">
        <button className="save-input-button" type="button" disabled={busy} onClick={() => void save()}>
          {target === "existing" ? "Add explanations to existing note" : analysis ? "Add note with analysis" : "Add note with brief explanations"}
        </button>
        <button className="text-button" type="button" disabled={busy} onClick={() => onDone({ kind: "skipped" })}>{onDelete ? "Skip, keep for later" : "Skip"}</button>
        {onDelete && <button className="text-button" type="button" disabled={busy} onClick={onDelete}>Delete from list</button>}
        {status && <span className="example-status" role="status">{status}</span>}
      </div>
    </div>
  );
}

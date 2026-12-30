import type { AnkiLanguage } from "@/lib/anki/vocab";

// The one Thai romanization style used everywhere in the Anki notes,
// modeled on "thêe dâi rúu jàk". Edit here to change it everywhere.
export const thaiRomanizationStyle = `Romanize in this exact style (example: ยินดีที่ได้รู้จัก -> "yin dee thêe dâi rúu jàk"; สบายดีไหม -> "sà-baai dee mǎi"; ลาก่อน -> "laa gàwn"):
- Tones as diacritics on the vowel: mid unmarked, low à, falling â, high á, rising ǎ.
- Consonants: ก g, ข/ค kh, จ j, ฉ/ช ch, ด d, ต dt, ถ/ท th, บ b, ป bp, ผ/พ ph, ฟ f, ง ng, ย y, ว w, ร r, ล l, ส/ซ s, ห h, อ (silent). Final stops as k, t, p.
- Romanize the actual spoken pronunciation of each syllable, not the spelling letter by letter. Work it out syllable by syllable in your head, without writing the steps: the vowel's length (the ็ mark and short vowel forms make it short), any final consonant or final ว/ย glide, then the tone.
- Plain vowels, short/long: i/ee (ดี dee), u/uu (รู้ rúu), a/aa (มา maa), e/ay (เล็ก lék, เพลง phlayng), ae/aae (แข็ง khǎeng, และ láe, แดง daaeng), aw/aw (เพราะ phráw, ก่อน gàwn), o/oh (โต๊ะ dtó, โทร thoh), eu/euu (มือ meuu), er/er (เงิน ngern), ia (เรียน rian), ua (ตัว dtua), eua (เรือ reua, เหนือ nǔea).
- Vowel + final ว/ย glide: eo (เร็ว reo, เลว leo), aaeo (แมว maaeo, แล้ว láaeo), iu (หิว hǐu), ao/aao (เขา khǎo, ขาว khǎao), ai/aai (ไป bpai, สบาย sà-baai), awy (ร้อย ráwy, หน่อย nàwy), oy (โดย doy), ui (คุย khui), uay (สวย sǔay), oei (เลย loei).
- ๆ repeats the preceding word (มาเร็วๆ -> "maa reo reo").
- Hyphens between the syllables of one word (ขอบคุณ khàwp-khun, สบาย sà-baai), spaces between words. All lowercase.`;

// Mandarin readings: standard Hanyu Pinyin with tone marks.
export const pinyinStyle = "Use Hanyu Pinyin with tone marks (nǐ hǎo, not ni3 hao3), applying tone sandhi as spoken only where the standard writes it (e.g. 不 and 一 keep their dictionary tones). Write the syllables of one word together and separate words with spaces (我们明天去市场 → wǒmen míngtiān qù shìchǎng). All lowercase except proper nouns.";

export function readingPrompt(text: string, language: AnkiLanguage) {
  if (language === "Thai") {
    return [
      "Romanize the following Thai text for a language learner.",
      thaiRomanizationStyle,
      "Thai text:",
      text,
      "Reply with the romanization only, on one line, as plain text: no Thai script, no quotes or Markdown, no tone names, no notes on how you worked it out.",
    ].join("\n\n");
  }
  if (language === "Mandarin") {
    return [
      "Give the pinyin for the following Chinese text, as a learner would read it aloud.",
      pinyinStyle,
      "Chinese text:",
      text,
      "Reply with the pinyin only, as plain text: no characters, no quotes or Markdown, no notes on how you worked it out.",
    ].join("\n\n");
  }
  return [
    "Give the hiragana reading of the following Japanese text, as a learner would read it aloud.",
    "Japanese text:",
    text,
    "Reply with the hiragana only, as plain text: no kanji, no romaji, no quotes or Markdown, no notes on how you worked it out.",
  ].join("\n\n");
}

export function glossPrompt(text: string, language: AnkiLanguage) {
  return [
    `Give the English meaning of the following ${language} text for the English side of a flashcard.`,
    "For a single word or short term, give a short gloss (a few words; separate distinct senses with semicolons). For a sentence, give one natural English translation. For a longer passage, translate all of it, keeping its line breaks.",
    "Reply with the English only: no quotes, no labels, no explanation.",
    `${language} text:`,
    text,
  ].join("\n\n");
}

// A flashcard translation into another language the note has a field for,
// working from the note's other filled fields.
export function translatePrompt(sources: string, target: AnkiLanguage) {
  return [
    `Here is one flashcard item as it appears in several languages:`,
    sources,
    `Give the same item in natural, everyday ${target}, as a native speaker would say it, keeping the same register and length (a word stays a word, a sentence stays a sentence).`,
    target === "Thai" ? "Write Thai without spaces between words; use a space only between sentences." : "",
    target === "Mandarin" ? "Use simplified characters." : "",
    `Reply with the ${target} only, in its native script: no romanization, quotes, labels, or explanation.`,
  ].filter(Boolean).join("\n\n");
}

// "vocabulary" and "sentence" come from flashcard lists; the rest from analyses.
export type BranchItemKind = "example" | "related" | "register" | "vocabulary" | "sentence";

// One learnable item found inside an analysis.
export type BranchItem = {
  text: string;
  reading: string;
  english: string;
  // A brief explanation in English (saved to the English note) and the same
  // in the item's own language (saved to that language's notes field).
  comment: string;
  explanation: string;
  // Where this item was seen, when items in one batch come from different
  // places (the saved-for-later list); otherwise the batch's own source.
  seenIn?: string;
  // Its entry in the saved-for-later list, if it came from there.
  laterId?: string;
  kind: BranchItemKind;
  // Tags suggested for the note (flashcard lists carry topic tags).
  tags?: string[];
  // The textbook's recording of it (base64 MP3), used instead of
  // text-to-speech when it's added.
  audio?: string;
  // A second recording (base64 MP3), played after the first, and the voice
  // that read it if it's text-to-speech.
  audio2?: string;
  audio2Voice?: string;
};

function readingInstruction(language: AnkiLanguage) {
  if (language === "Thai") return `"reading": its romanization. ${thaiRomanizationStyle}`;
  if (language === "Japanese") return `"reading": its hiragana reading.`;
  if (language === "Mandarin") return `"reading": its pinyin. ${pinyinStyle}`;
  return `"reading": an empty string (${language} needs no reading).`;
}

function itemFields(language: AnkiLanguage) {
  return [
    `"text": the ${language} exactly as written in native script, with no romanization, translation, or labels.`,
    readingInstruction(language),
    `"english": a short, natural English meaning, suitable for the English side of a flashcard.`,
    `"comment": a brief explanation in English (one short sentence) of what it means or when it's used — its nuance or register — based on what the analysis says.`,
    `"explanation": the same brief explanation written in ${language} itself, in simple ${language} a learner can read (no English, no romanization).`,
  ].join("\n");
}

export function extractItemsPrompt(analysis: string, parentText: string, language: AnkiLanguage) {
  return [
    `Below is a ${language} language-learning analysis of "${parentText}".`,
    `List every separate ${language} item it presents for the learner: example sentences, synonyms or related words, and alternative versions in other registers (casual, polite, formal...). Leave out "${parentText}" itself and fragments that are only explained as parts of it.`,
    "Return a JSON array of objects with these fields:",
    itemFields(language),
    `"kind": "example" for an example sentence, "related" for a synonym or related word, "register" for a version in another register.`,
    "Reply with the JSON array only.",
    "Analysis:",
    analysis,
  ].join("\n\n");
}

export type FollowUpExchange = { question: string; answer: string };

// A follow-up question about a note, asked after its analysis. Every
// <language> phrase in the answer is written so the learner can right-click
// it into a flashcard: native script, then its reading, then the English.
export function followUpPrompt(input: {
  question: string;
  item: string;
  english: string;
  analysis: string;
  earlier: FollowUpExchange[];
  language: AnkiLanguage;
  learnerLevel: string;
  outputStyle: string;
}) {
  const { language } = input;
  const reading = language === "Thai" ? `its romanization. ${thaiRomanizationStyle}`
    : language === "Japanese" ? "its hiragana reading"
    : language === "Mandarin" ? `its pinyin. ${pinyinStyle}`
    : "";
  return [
    `You are a careful ${language} tutor. A ${input.learnerLevel.toLowerCase()} learner is studying the ${language} item "${input.item}"${input.english ? ` ("${input.english}")` : ""} and has read the analysis below. Answer their follow-up question.`,
    `Style: ${input.outputStyle}. Use natural, everyday ${language} as a native speaker would say it, and explain in English.`,
    `Format the answer in Markdown. Put each ${language} phrase or sentence you give on its own line in bold, in native script with no romanization mixed in${language === "Thai" ? " and no spaces between words" : ""}; ${reading ? `on the next line give ${reading}, then ` : "on the next line give "}its English meaning. Keep explanations short and after the phrases they explain.`,
    "Analysis:",
    input.analysis,
    ...input.earlier.flatMap((exchange) => ["Earlier question:", exchange.question, "Your earlier answer:", exchange.answer]),
    "Follow-up question:",
    input.question,
  ].join("\n\n");
}

// pieces: one numbered line per piece of the recording. The reply is only
// numbers, so the model can't change what was said.
export function sentenceGroupsPrompt(pieces: string, language: AnkiLanguage) {
  return [
    `A recording of spoken ${language} was cut wherever the speaker paused, and each piece was transcribed separately. The numbered pieces below are in order. A piece may be a whole sentence, part of one, or a short remark.`,
    `Group neighbouring pieces so that each group is short enough to learn on one flashcard: a single thought, usually one or two pieces and never more than three.`,
    `Keep a piece on its own whenever it works alone, even if it relies on what came before. Join pieces only when one is grammatically unfinished without the other (such as "if someone asks" without what they ask), or when the speaker stops and restarts the same thought. Each item in a list of reasons or examples is its own group, and so is each line of a greeting or sign-off. Don't join pieces just because they're on the same topic.`,
    `${language === "Thai" ? "Thai doesn't mark the end of a sentence with punctuation, so decide from the grammar and meaning. " : ""}A transcription may contain small errors: don't let those change the grouping.`,
    `Reply with JSON only, in this exact shape: {"groups":[[1,2],[3],[4,5,6]]}. Use every number exactly once, in order. Don't return any of the text.`,
    "Pieces:",
    pieces,
  ].join("\n\n");
}

export function describeSelectionPrompt(selection: string, analysis: string, language: AnkiLanguage) {
  return [
    `A learner selected this ${language} text in the language-learning analysis below: "${selection}".`,
    `Describe exactly that text as a flashcard item — not the item the analysis is about, and not a shorter or longer piece of it. Use what the analysis says about it where it can; otherwise describe it yourself.`,
    "Return one JSON object with these fields:",
    itemFields(language),
    `"kind": "example", "related", or "register", whichever fits best.`,
    "Reply with the JSON object only.",
    "Analysis:",
    analysis,
  ].join("\n\n");
}

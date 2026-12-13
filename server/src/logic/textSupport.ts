import type { TextSupportResult } from '../../../shared/types.js';

// Rule-based stand-in for the AI text support tool in the design doc.
// It finds vocabulary, key sentences and cloze questions with simple heuristics,
// so the teacher review workflow can be demonstrated without an AI service.

const STOP = new Set(
  `a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself however another something everything sometimes because people different important without within around through usually really`.split(
    /\s+/,
  ),
);

const PREFIXES: [string, string][] = [
  ['anti', 'against'], ['auto', 'self'], ['bio', 'life'], ['contra', 'against'], ['counter', 'against'],
  ['dis', 'not, apart'], ['geo', 'earth'], ['hydro', 'water'], ['inter', 'between'], ['micro', 'small'],
  ['mis', 'wrongly'], ['multi', 'many'], ['non', 'not'], ['photo', 'light'], ['pre', 'before'],
  ['re', 'again, back'], ['sub', 'under'], ['super', 'above'], ['tele', 'far'], ['trans', 'across'],
  ['un', 'not'], ['in', 'not, into'], ['im', 'not, into'], ['ex', 'out'], ['de', 'down, away'], ['con', 'with'],
];
const SUFFIXES: [string, string][] = [
  ['ation', 'the act of'], ['tion', 'the act of'], ['sion', 'the act of'], ['ment', 'result of'],
  ['ness', 'state of'], ['ology', 'study of'], ['ity', 'state of'], ['ible', 'able to be'], ['able', 'able to be'],
  ['ous', 'full of'], ['ive', 'tending to'], ['less', 'without'], ['ful', 'full of'], ['ize', 'to make'],
  ['ist', 'person who'], ['ism', 'belief in'], ['al', 'related to'], ['er', 'one who'], ['or', 'one who'], ['ly', 'in a way'],
];

export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function wordParts(word: string): string | null {
  const w = word.toLowerCase();
  const parts: string[] = [];
  let rest = w;
  for (const [p, meaning] of PREFIXES) {
    if (rest.startsWith(p) && rest.length - p.length >= 4) {
      parts.push(`${p}- (${meaning})`);
      rest = rest.slice(p.length);
      break;
    }
  }
  let suffix: string | null = null;
  for (const [s, meaning] of SUFFIXES) {
    if (rest.endsWith(s) && rest.length - s.length >= 3) {
      suffix = `-${s} (${meaning})`;
      rest = rest.slice(0, rest.length - s.length);
      break;
    }
  }
  if (parts.length === 0 && !suffix) return null;
  parts.push(rest);
  if (suffix) parts.push(suffix);
  return parts.join(' + ');
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=["'“A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.split(' ').length >= 3);
}

function words(text: string): string[] {
  return (text.match(/[A-Za-z][A-Za-z'-]*/g) ?? []).map((w) => w.replace(/'s$/, ''));
}

function stem(w: string): string {
  return w.toLowerCase().replace(/(ies|es|s)$/, '');
}

export function analyzeText(text: string, rand: () => number = Math.random): TextSupportResult {
  const sentences = splitSentences(text);
  const allWords = words(text);
  const wordCount = allWords.length;
  const sentenceCount = Math.max(1, sentences.length);
  const syllables = allWords.reduce((s, w) => s + countSyllables(w), 0);
  const avgSentenceLength = wordCount / sentenceCount;
  // Flesch-Kincaid grade level
  const gradeLevel = wordCount ? 0.39 * avgSentenceLength + 11.8 * (syllables / wordCount) - 15.59 : 0;

  // Word frequency on content words
  const freq = new Map<string, { word: string; count: number }>();
  for (const w of allWords) {
    const lw = w.toLowerCase();
    if (STOP.has(lw) || lw.length < 4) continue;
    const key = stem(lw);
    const entry = freq.get(key) ?? { word: lw, count: 0 };
    entry.count++;
    freq.set(key, entry);
  }

  // Vocabulary: longer, less common words; repeated ones first.
  const vocabulary = [...freq.values()]
    .map((e) => ({ ...e, syllables: countSyllables(e.word) }))
    .filter((e) => e.syllables >= 3 || e.word.length >= 9)
    .sort((a, b) => b.count - a.count || b.syllables - a.syllables || a.word.localeCompare(b.word))
    .slice(0, 8)
    .map((e) => ({ word: e.word, count: e.count, syllables: e.syllables, parts: wordParts(e.word) }));

  // Key sentences: score by the frequency of content words they contain.
  const scored = sentences.map((s, index) => {
    const ws = words(s).map((w) => stem(w.toLowerCase())).filter((w) => freq.has(w));
    const score = ws.reduce((t, w) => t + (freq.get(w)?.count ?? 0), 0) / Math.max(4, words(s).length) + (index === 0 ? 0.5 : 0);
    return { s, index, score };
  });
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, Math.min(4, scored.length));
  const keySentences = [...top].sort((a, b) => a.index - b.index).map((t) => t.s);
  const shortSummary = [...top]
    .slice(0, 2)
    .sort((a, b) => a.index - b.index)
    .map((t) => t.s)
    .join(' ');

  // Cloze questions from key sentences, blanking a vocabulary word.
  const vocabWords = vocabulary.map((v) => v.word);
  const questions: TextSupportResult['questions'] = [];
  for (const sentence of keySentences) {
    const target = vocabWords.find((v) => new RegExp(`\\b${v}\\b`, 'i').test(sentence) && !questions.some((q) => q.answer === v));
    if (!target) continue;
    const distractors = vocabWords.filter((v) => v !== target).sort(() => rand() - 0.5).slice(0, 3);
    if (distractors.length < 2) continue;
    const options = [target, ...distractors].sort(() => rand() - 0.5);
    questions.push({
      id: `q${questions.length + 1}`,
      prompt: sentence.replace(new RegExp(`\\b${target}\\b`, 'i'), '_____'),
      answer: target,
      options,
    });
    if (questions.length >= 3) break;
  }

  const longSentences = sentences.filter((s) => words(s).length >= 28).slice(0, 3);

  return {
    wordCount,
    sentenceCount: sentences.length,
    gradeLevel: Math.round(Math.max(0, gradeLevel) * 10) / 10,
    avgSentenceLength: Math.round(avgSentenceLength * 10) / 10,
    vocabulary,
    keySentences,
    shortSummary,
    questions,
    longSentences,
  };
}

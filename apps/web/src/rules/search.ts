import { allSections, type RuleSection, type Rules, sectionPassages, sectionText } from '@game/data';

/** A stretch of text, and whether it is one of the words looked for. */
export interface Piece {
  text: string;
  hit: boolean;
}

export interface RuleHit {
  id: string;
  title: string;
  /** The larger section it belongs to. */
  within: string | null;
  snippet: Piece[];
}

export interface Found {
  hits: RuleHit[];
  /** False when no section has every word, and these only come closest. */
  exact: boolean;
}

const SNIPPET = 170;
/** A word in the title says more about a section than any number of mentions in its text, and most if it is the whole title. */
const TITLE_WEIGHT = 12;
const MOST_MENTIONS = 4;

/** Lower case and without accents, letter for letter, so that places still match the original. */
const fold = (text: string) => Array.from(text, (letter) => letter.normalize('NFD')[0]!.toLowerCase()[0]!).join('');

/** Whole words, whatever their ending: "tie" also finds "ties", and "prophecies" finds "prophecy". */
const wholeWord = (stem: string) => {
  const forms = stem.length > 2 && stem.endsWith('y') ? `${stem.slice(0, -1)}(?:y|ies|ied)` : `${stem}(?:s|es|d|ed)?`;
  return new RegExp(`(?<![a-z0-9])${forms}(?![a-z0-9])`, 'g');
};
/** A word that is still being typed. */
const beginning = (stem: string) => new RegExp(`(?<![a-z0-9])${stem}[a-z0-9]*`, 'g');

function patternsFor(query: string, everything: string): RegExp[] {
  const words = fold(query)
    .replace(/['’]s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return [...new Set(words)].map((word) => {
    const stem = word.length > 5 && word.endsWith('ies') ? `${word.slice(0, -3)}y` : word.length > 3 ? word.replace(/s$/, '') : word;
    const whole = wholeWord(stem);
    return word.length === 1 || mentions(everything, whole) > 0 ? whole : beginning(stem);
  });
}

const mentions = (text: string, pattern: RegExp) => (fold(text).match(pattern) ?? []).length;

function marked(text: string, patterns: RegExp[]): Piece[] {
  const folded = fold(text);
  const hits = patterns
    .flatMap((pattern) => Array.from(folded.matchAll(pattern), (match) => ({ from: match.index, to: match.index + match[0].length })))
    .sort((a, b) => a.from - b.from);
  const pieces: Piece[] = [];
  let at = 0;
  for (const { from, to } of hits) {
    if (from < at) continue;
    if (from > at) pieces.push({ text: text.slice(at, from), hit: false });
    pieces.push({ text: text.slice(from, to), hit: true });
    at = to;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), hit: false });
  return pieces;
}

/** The part of a passage around the first word found. */
function cut(passage: string, patterns: RegExp[]): string {
  if (passage.length <= SNIPPET) return passage;
  const folded = fold(passage);
  const first = Math.min(...patterns.map((pattern) => folded.search(pattern)).filter((at) => at >= 0), passage.length);
  const from = first === passage.length ? 0 : Math.max(0, Math.min(first - SNIPPET / 3, passage.length - SNIPPET));
  const begin = from <= 0 ? 0 : passage.indexOf(' ', from) + 1;
  const end = begin + SNIPPET >= passage.length ? passage.length : passage.lastIndexOf(' ', begin + SNIPPET);
  return `${begin > 0 ? '… ' : ''}${passage.slice(begin, end)}${end < passage.length ? ' …' : ''}`;
}

/** Looks the words up in every rule. The best match comes first. */
export function searchRules(book: RuleSection[], rules: Rules, query: string): Found {
  const everything = allSections(book)
    .map(({ section }) => sectionText(section, rules))
    .join(' ');
  const patterns = patternsFor(query, everything);
  if (patterns.length === 0) return { hits: [], exact: true };
  const parents = new Map(allSections(book).flatMap(({ section }) => section.parts.map((part) => [part.id, section.title] as const)));

  const scored = allSections(book).map(({ section }) => {
    const passages = sectionPassages(section, rules);
    let words = 0;
    let score = 0;
    const titleWords = section.title.split(' ').length;
    for (const pattern of patterns) {
      const inTitle = mentions(section.title, pattern) > 0;
      const inText = passages.reduce((sum, passage) => sum + mentions(passage, pattern), 0);
      if (inTitle || inText > 0) words++;
      score += (inTitle ? TITLE_WEIGHT * (1 + 1 / titleWords) : 0) + Math.min(inText, MOST_MENTIONS);
    }
    return { section, passages, words, score };
  });
  const most = Math.max(...scored.map(({ words }) => words));
  if (most === 0) return { hits: [], exact: true };

  const hits = scored
    .filter(({ words }) => words === most)
    .sort((a, b) => b.score - a.score)
    .map(({ section, passages }): RuleHit => {
      const wordsIn = (passage: string) => patterns.filter((pattern) => mentions(passage, pattern) > 0).length;
      const best = passages.reduce((top, passage) => (wordsIn(passage) > wordsIn(top) ? passage : top), passages[0] ?? '');
      return {
        id: section.id,
        title: section.title,
        within: parents.get(section.id) ?? null,
        snippet: marked(cut(best, patterns), patterns),
      };
    });
  return { hits, exact: most === patterns.length };
}

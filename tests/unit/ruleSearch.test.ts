import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTION_LIST, allSections, RULES, rulebook } from '@game/data';
import type { Phase } from '@game/engine';
import { describe, expect, it } from 'vitest';
import type { Shown } from '../../apps/web/src/game/session.ts';
import { ruleFor } from '../../apps/web/src/play/status.ts';
import { searchRules } from '../../apps/web/src/rules/search.ts';

const book = rulebook(RULES);
const ids = new Set(allSections(book).map(({ section }) => section.id));
const search = (query: string) => searchRules(book, RULES, query);

describe('searching the rules', () => {
  it('puts the rule itself first', () => {
    const wanted = {
      silt: 'silt',
      tie: 'ties',
      'Old Bed': 'old-bed',
      levee: 'levees',
      levees: 'levees',
      settle: 'settle',
      pledge: 'pledges',
      'first voice': 'first-voice',
      prophecy: 'prophecies',
      prophecies: 'prophecies',
    };
    for (const [query, id] of Object.entries(wanted)) expect(search(query).hits[0]?.id, query).toBe(id);
  });

  it('finds every section by its own title', () => {
    for (const { section } of allSections(book)) {
      const found = search(section.title).hits.map((hit) => hit.id);
      expect(found.slice(0, 6), section.title).toContain(section.id);
    }
  });

  it('finds a House by name, and a word that is still being typed', () => {
    expect(search('Yalde').hits.map((hit) => hit.id)).toContain('houses');
    expect(search('stilth').hits.length).toBeGreaterThan(2);
  });

  it('marks the words it found and leaves the text as it was', () => {
    for (const hit of search('levee').hits) {
      const text = hit.snippet.map((piece) => piece.text).join('');
      expect(text.length).toBeLessThan(200);
      for (const piece of hit.snippet) expect(/^levees?$/i.test(piece.text)).toBe(piece.hit);
    }
  });

  it('says so when nothing fits, or only part of it', () => {
    expect(search('zebra')).toEqual({ hits: [], exact: true });
    expect(search('  ?! ')).toEqual({ hits: [], exact: true });
    const partly = search('levee zebra');
    expect(partly.exact).toBe(false);
    expect(partly.hits[0]?.id).toBe('levees');
  });
});

describe('links from the game to its rules', () => {
  const files = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? files(join(folder, entry.name)) : /\.tsx$/.test(entry.name) ? [join(folder, entry.name)] : [],
    );

  it('all lead to a rule that exists', () => {
    const linked = files('apps/web/src').flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/<Term\s+rule=(?:"([\w-]+)"|\{([^}]*)\})/g)].flatMap(([, plain, worked]) =>
        plain ? [plain] : [...(worked ?? '').matchAll(/[?:]\s*'([\w-]+)'/g)].map((match) => match[1]!),
      ),
    );
    expect(linked.length).toBeGreaterThan(15);
    for (const id of [...linked, ...ACTION_LIST.map((action) => action.id)]) expect(ids, id).toContain(id);
  });

  it('cover every step of the game', () => {
    const phases: Phase[] = [
      'setup',
      'omen',
      'works',
      'slide',
      'freeLevee',
      'parley',
      'commit',
      'river',
      'turnCard',
      'beside',
      'under',
      'silt',
      'discard',
      'scoring',
      'finished',
    ];
    for (const phase of phases) {
      const shown = { view: { phase }, moment: null, resting: false } as unknown as Shown;
      expect(ids, phase).toContain(ruleFor(shown));
    }
  });
});

describe("the rulebook's drawings", () => {
  const classesIn = (file: string) => new Set([...readFileSync(file, 'utf8').matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => match[1]!));

  it('share no style names with the game, which would then dress each other', () => {
    const own = classesIn('packages/ui/src/rulebook/rulebook.css');
    const game = ['base', 'play', 'online', 'learn', 'site'].flatMap((name) => [...classesIn(`apps/web/src/styles/${name}.css`)]);
    // Both only set the same typeface for numerals on cards; "end" is a short word used inside its own drawing.
    const shared = game.filter((name) => own.has(name) && !['numeral-print', 'end'].includes(name));
    expect(shared).toEqual([]);
  });
});

import {
  allSections,
  cardCounts,
  DISTRICT_NAMES,
  finalScoring,
  hostScript,
  OMEN_CARDS,
  PRESETS,
  RULES,
  RULES_1_0,
  type RuleBlock,
  type Rules,
  rulebook,
  sectionText,
} from '@game/data';
import { describe, expect, it } from 'vitest';

const sections = (rules: Rules) => allSections(rulebook(rules)).map(({ section }) => section);
const words = (rules: Rules) =>
  sections(rules)
    .map((s) => sectionText(s, rules))
    .join('\n');

function markedText(block: RuleBlock): string[] {
  if ('text' in block) return [block.text];
  if ('items' in block) return block.items;
  if ('rows' in block) return block.rows.flat();
  return 'answer' in block ? [block.answer] : [];
}

describe('the rulebook', () => {
  it('gives every section its own address, and every link leads to one', () => {
    const ids = sections(RULES).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const links = sections(RULES).flatMap((s) =>
      s.blocks.flatMap(markedText).flatMap((text) => [...text.matchAll(/\]\(([\w-]+)\)/g)].map((m) => m[1]!)),
    );
    expect(links.length).toBeGreaterThan(20);
    expect(links.filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('has no leftover markup or missing values, in either version', () => {
    for (const { rules } of Object.values(PRESETS)) {
      const text = words(rules);
      expect(text).not.toMatch(/undefined|NaN|\*\*|\]\(/);
      expect(text).toContain(DISTRICT_NAMES[4]![0]!);
    }
  });

  // The version is printed on the cover, and guildRefill only exists for the simulator.
  const unwritten = new Set<keyof Rules>(['version', 'guildRefill']);
  const constants = (Object.keys(RULES) as (keyof Rules)[]).filter((key) => !unwritten.has(key));
  it.each(constants)('changes when %s changes', (key) => {
    const value = RULES[key];
    const bump = (n: number) => (key === 'reliefShare' ? 0.75 : key === 'parleySeconds' ? 300 : n + 1);
    const changed = Array.isArray(value)
      ? value.map(bump)
      : typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([name, n]) => [name, bump(n as number)]))
        : bump(value as number);
    expect(words({ ...RULES, [key]: changed } as Rules)).not.toBe(words(RULES));
  });

  it('says what the brief says about the numbers people ask for most', () => {
    const section = (id: string) => sectionText(sections(RULES_1_0).find((s) => s.id === id)!, RULES_1_0);
    expect(section('silt')).toContain('Add 1 to the flooded district in tiers I to III and 2 in tiers IV and V.');
    expect(section('relief')).toContain('4 2 or more 5 3 or more 6 3 or more 7 4 or more 8 4 or more');
    expect(section('under')).toContain('Each is worth 3 points, plus 1 for each silt in the district.');
    expect(section('old-bed')).toContain('add 2 to the side it went to from there last flood');
    expect(section('pledges')).toContain('It is worth 3 points to them at the end of the game.');
  });
});

it('the host script fills exactly twelve minutes, without a gap', () => {
  const { minutes, steps } = hostScript(RULES);
  expect(minutes).toBe(12);
  expect(steps[0]!.from).toBe(0);
  steps.forEach((step, i) => {
    expect(step.to).toBeGreaterThan(step.from);
    if (i > 0) expect(step.from).toBe(steps[i - 1]!.to);
  });
  expect(steps[steps.length - 1]!.to).toBe(minutes);
});

it('a full set of cards is the size the brief asks for', () => {
  expect(cardCounts(RULES_1_0)).toEqual({ current: 112, springTide: 4, guild: 32, omen: 18, prophecy: 27, reference: 8 });
  expect(OMEN_CARDS).toHaveLength(18);
});

it('First Flood scores only silt and grain at the end', () => {
  expect(
    finalScoring(RULES_1_0)
      .filter((row) => !row.full)
      .map((row) => row.what),
  ).toEqual(['Each steading', 'Each stilthouse', 'Every 4 grain']);
});

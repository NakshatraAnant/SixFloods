import { PRESETS, type PresetId, RULES, type Rules, USUAL_VERSION, versionsFor } from '@game/data';
import { DIFFICULTIES, STYLES, type Difficulty, type Style } from '@game/bots';

export interface Options {
  players: number[];
  games: number;
  seed: string;
  /** What the report is about. */
  rules: Rules;
  /** What it is compared with, when something was changed. */
  baseline: Rules | null;
  /** Plain descriptions of each change from the usual rules. */
  changes: string[];
  twoActions: boolean;
  shortWorks: boolean | undefined;
  firstFlood: boolean;
  bots: Style | 'mix';
  difficulty: Difficulty;
  threads: number | undefined;
}

export type Request = { kind: 'run'; options: Options } | { kind: 'help' } | { kind: 'list' };

export const HELP = `Plays thousands of games between computer players and writes a balance report into output/.

  npm run sim                                        6 players, 10,000 games
  npm run sim -- --players 6 --games 20000
  npm run sim -- --players 4,6,8                     several table sizes in one report
  npm run sim -- --two-actions                       the blueprint's setup, compared with its table
  npm run sim -- --preset 1.1-candidate              a ready-made experiment, side by side with the usual rules
  npm run sim -- --set raiseCost=4                   change any rule and see what happens
  npm run sim -- --set startingGrain.tiska=5 --set sealPoints=4

  --players 6         table sizes, 4 to 8, separated by commas
  --games 10000       games at each table size
  --set name=value    change a number in the rules (repeat for more)
  --list              show every number that can be changed
  --preset name       ${Object.keys(PRESETS).join(' or ')}
  --two-actions       two actions a flood at every size, and random guild refills
  --short-works on    one action a flood (off for two). Usual rule: on from ${RULES.largeTableFrom} players
  --first-flood       play the learning game instead
  --bots mix          or one of: ${STYLES.join(', ')}
  --difficulty normal or one of: ${DIFFICULTIES.join(', ')}
  --seed delta        a different word gives different shuffles
  --threads 4         use fewer processor cores
`;

/** A mistake in what was typed, to be shown without a stack trace. */
export class TypedWrong extends Error {}

type Tree = { [key: string]: unknown };

/** Every number in the rules, as "startingGrain.varrun" and its value. */
export function listConstants(rules: Rules): [name: string, value: string][] {
  const walk = (node: Tree, prefix: string): [string, string][] =>
    Object.entries(node).flatMap(([key, value]): [string, string][] => {
      const name = prefix + key;
      if (Array.isArray(value)) return [[name, value.join(',')]];
      if (value && typeof value === 'object') return walk(value as Tree, `${name}.`);
      return [[name, String(value)]];
    });
  return walk(rules as unknown as Tree, '').filter(([name]) => name !== 'version');
}

function closest(name: string, names: string[]): string[] {
  const parts = name
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((part) => part.length > 2);
  return names.filter((candidate) => parts.some((part) => candidate.toLowerCase().includes(part))).slice(0, 5);
}

/** Applies "raiseCost=4" to a copy of the rules. */
export function changeRule(rules: Rules, text: string): { rules: Rules; change: string } {
  const [name = '', raw = ''] = text.split(/=(.*)/s);
  const names = listConstants(rules).map(([constant]) => constant);
  if (!names.includes(name)) {
    const near = closest(name, names);
    const hint = near.length > 0 ? ` Did you mean ${near.join(', ')}?` : '';
    throw new TypedWrong(`There is no rule called "${name}".${hint} Use --list to see them all.`);
  }
  const copy = structuredClone(rules);
  const path = name.split('.');
  let node = copy as unknown as Tree;
  for (const key of path.slice(0, -1)) node = node[key] as Tree;
  const key = path[path.length - 1]!;
  const before = node[key];
  const asNumber = (part: string) => {
    const value = Number(part);
    if (part.trim() === '' || !Number.isFinite(value) || value < 0) {
      throw new TypedWrong(`"${part}" is not a number that ${name} can take.`);
    }
    return value;
  };
  if (Array.isArray(before)) node[key] = raw.split(',').map(asNumber);
  else if (typeof before === 'number') node[key] = asNumber(raw);
  else if (raw === 'deck' || raw === 'random') node[key] = raw;
  else throw new TypedWrong(`${name} must be "deck" or "random".`);
  const shown = (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value));
  return { rules: copy, change: `${name} is ${shown(node[key])}, not ${shown(before)}` };
}

export function readOptions(args: string[]): Request {
  const values = new Map<string, string[]>();
  const flags = new Set(['two-actions', 'first-flood', 'help', 'list']);
  const known = new Set([...flags, 'players', 'games', 'set', 'preset', 'short-works', 'bots', 'difficulty', 'seed', 'threads']);
  for (let i = 0; i < args.length; i++) {
    const [name = '', inline] = args[i]!.replace(/^--?/, '').split(/=(.*)/s);
    if (!args[i]!.startsWith('-') || !known.has(name)) {
      throw new TypedWrong(`"${args[i]}" is not something this command understands. Try: npm run sim -- --help`);
    }
    let value = inline;
    if (value === undefined && !flags.has(name)) value = args[++i];
    if (value === undefined && !flags.has(name)) throw new TypedWrong(`--${name} needs a value after it.`);
    values.set(name, [...(values.get(name) ?? []), value ?? 'on']);
  }
  if (values.has('help')) return { kind: 'help' };
  if (values.has('list')) return { kind: 'list' };

  const last = (name: string) => values.get(name)?.at(-1);
  const whole = (name: string, fallback: number | undefined, low: number, high: number) => {
    const text = last(name);
    if (text === undefined) return fallback;
    const value = Number(text.replace(/[,_]/g, ''));
    if (!Number.isInteger(value) || value < low || value > high) {
      throw new TypedWrong(`--${name} must be a whole number from ${low} to ${high}.`);
    }
    return value;
  };
  const oneOf = <T extends string>(name: string, allowed: readonly T[], fallback: T): T => {
    const text = last(name);
    if (text === undefined) return fallback;
    if (!allowed.includes(text as T)) throw new TypedWrong(`--${name} must be one of: ${allowed.join(', ')}.`);
    return text as T;
  };

  const twoActions = values.has('two-actions');
  const presetId = oneOf('preset', Object.keys(PRESETS) as PresetId[], USUAL_VERSION);
  let rules: Rules = PRESETS[presetId].rules;
  const changes: string[] = presetId === USUAL_VERSION ? [] : [PRESETS[presetId].note];
  for (const text of values.get('set') ?? []) {
    const changed = changeRule(rules, text);
    rules = changed.rules;
    changes.push(changed.change);
  }
  if ((values.get('set') ?? []).length > 0) rules = { ...rules, version: `${rules.version}-changed` };
  let baseline: Rules | null = changes.length > 0 ? RULES : null;
  if (twoActions) {
    rules = { ...rules, guildRefill: 'random' };
    if (baseline) baseline = { ...baseline, guildRefill: 'random' };
  }

  // An experiment that is only for large tables is tried at large tables.
  const usualPlayers = twoActions ? '4,6,8' : versionsFor(6).includes(presetId) ? '6' : '7,8';
  const players = (last('players') ?? usualPlayers).split(',').map((text) => Number(text));
  if (players.some((n) => !Number.isInteger(n) || n < RULES.minPlayers || n > RULES.maxPlayers)) {
    throw new TypedWrong(`--players must be ${RULES.minPlayers} to ${RULES.maxPlayers}, or several separated by commas.`);
  }
  const shortWorks = twoActions
    ? false
    : last('short-works') === undefined
      ? undefined
      : oneOf('short-works', ['on', 'off'], 'on') === 'on';

  return {
    kind: 'run',
    options: {
      players: [...new Set(players)].sort((a, b) => a - b),
      games: whole('games', 10_000, 1, 10_000_000)!,
      seed: last('seed') ?? 'delta',
      rules,
      baseline,
      changes,
      twoActions,
      shortWorks,
      firstFlood: values.has('first-flood'),
      bots: oneOf('bots', ['mix', ...STYLES] as const, 'mix'),
      difficulty: oneOf('difficulty', DIFFICULTIES, 'normal'),
      threads: whole('threads', undefined, 1, 64),
    },
  };
}

import { PRESETS, type PresetId, type Rules, USUAL_VERSION } from '@game/data';

export const RULEBOOK = '/rules';
const VERSION = 'version';

/** Where to read the whole rulebook for a game, which may be played with a version that is still being tried. */
export function rulebookAddress(rules: Rules, section?: string): string {
  const version = rules.version === USUAL_VERSION ? '' : `?${VERSION}=${encodeURIComponent(rules.version)}`;
  return `${RULEBOOK}${version}${section ? `#${section}` : ''}`;
}

/** The version an address asks for. One that does not exist, or no longer, gives way to the usual one. */
export function versionAsked(search: string): PresetId {
  const asked = new URLSearchParams(search).get(VERSION);
  return asked !== null && Object.hasOwn(PRESETS, asked) ? (asked as PresetId) : USUAL_VERSION;
}

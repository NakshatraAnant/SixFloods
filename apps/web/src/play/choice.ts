import { DISTRICT_COUNT, type DistrictId } from '@game/data';
import { possibleFreeLevees, possibleSlides, type Action, type PlayerView, type Seat } from '@game/engine';
import type { BoardProps } from '@game/ui';
import { useCallback, useMemo, useState } from 'react';
import type { GameSession, Shown } from '../game/session.ts';

/** The actions that need a second choice: a district, a guild card, or grain against cards. */
export type Mode = 'settle' | 'raise' | 'embank' | 'commission' | 'gather';

/** What the player has pointed at but not yet confirmed. Nothing here has happened in the game. */
export interface Choice {
  mode: Mode | null;
  district: DistrictId | null;
  /** The steading Tiska is about to slide. */
  from: DistrictId | null;
  draft: Action | null;
  /** Why the last tap could not be used. */
  refusal: string | null;
  /** Districts that glow, or null when nothing on the board is being chosen. */
  legal: ReadonlySet<DistrictId> | null;
  ghost: BoardProps['ghost'];
  chooseMode: (mode: Mode | null) => void;
  pick: (district: DistrictId) => void;
  propose: (action: Action) => void;
  confirm: () => void;
  undo: () => void;
}

interface Picked {
  key: string;
  mode: Mode | null;
  district: DistrictId | null;
  from: DistrictId | null;
  draft: Action | null;
  refusal: string | null;
}

const blank = (key: string): Picked => ({ key, mode: null, district: null, from: null, draft: null, refusal: null });

/** Changes whenever the player faces a new decision, which clears whatever was half chosen. */
function decision(view: PlayerView, seat: Seat | null): string {
  return [view.flood, view.phase, seat, view.turnCount, view.slid.length, view.freeLevees].join('-');
}

function boardAction(view: PlayerView, seat: Seat, mode: Mode | null, from: DistrictId | null, district: DistrictId): Action | null {
  switch (view.phase) {
    case 'setup':
      return { type: 'place', seat, district };
    case 'works':
      return mode === 'settle' || mode === 'raise' || mode === 'embank' ? { type: mode, seat, district } : null;
    case 'slide':
      return from === null ? null : { type: 'slide', seat, from, to: district };
    case 'freeLevee':
      return { type: 'freeLevee', seat, district };
    default:
      return null;
  }
}

function legalDistricts(view: PlayerView, seat: Seat, picked: Picked, why: GameSession['why']): ReadonlySet<DistrictId> | null {
  if (view.phase === 'slide') {
    const moves = possibleSlides(view, seat);
    return new Set(picked.from === null ? moves.map((m) => m.from) : moves.filter((m) => m.from === picked.from).map((m) => m.to));
  }
  if (view.phase === 'freeLevee') return new Set(possibleFreeLevees(view, seat));
  const places = new Set<DistrictId>();
  for (let district = 0; district < DISTRICT_COUNT; district++) {
    const action = boardAction(view, seat, picked.mode, picked.from, district);
    if (!action) return null;
    if (why(action) === null) places.add(district);
  }
  return places;
}

function ghostOf(draft: Action | null): BoardProps['ghost'] {
  switch (draft?.type) {
    case 'place':
    case 'settle':
      return { district: draft.district, kind: 'steading', seat: draft.seat };
    case 'raise':
      return { district: draft.district, kind: 'stilthouse', seat: draft.seat };
    case 'embank':
    case 'freeLevee':
      return { district: draft.district, kind: 'levee', seat: draft.seat };
    case 'slide':
      return { district: draft.to, kind: 'steading', seat: draft.seat };
    default:
      return null;
  }
}

export function useChoice(session: GameSession, shown: Shown): Choice {
  const { view, seat } = shown;
  const key = decision(view, seat);
  const [stored, setPicked] = useState<Picked>(() => blank(key));
  const picked = stored.key === key ? stored : blank(key);
  if (stored.key !== key) setPicked(picked);

  const legal = useMemo(
    () => (seat === null ? null : legalDistricts(view, seat, picked, session.why.bind(session))),
    [view, seat, picked, session],
  );

  const pick = useCallback(
    (district: DistrictId) => {
      setPicked((now) => {
        if (seat === null) return { ...now, district: now.district === district ? null : district };
        if (view.phase === 'slide' && now.from === null) {
          return legal?.has(district)
            ? { ...now, from: district, district, refusal: null }
            : { ...now, district, refusal: session.why({ type: 'slide', seat, from: district, to: district }) };
        }
        if (view.phase === 'slide' && now.from === district) return blank(now.key);
        const action = boardAction(view, seat, now.mode, now.from, district);
        if (!action) return { ...now, district: now.district === district ? null : district, refusal: null };
        const refusal = session.why(action);
        return { ...now, district, draft: refusal ? null : action, refusal };
      });
    },
    [view, seat, legal, session],
  );

  const chooseMode = useCallback((mode: Mode | null) => {
    setPicked((now) => ({ ...blank(now.key), mode }));
  }, []);

  const propose = useCallback((action: Action) => {
    setPicked((now) => ({ ...now, draft: action, refusal: null, district: 'district' in action ? action.district : now.district }));
  }, []);

  const undo = useCallback(() => {
    setPicked((now) => ({ ...now, draft: null, refusal: null, district: null, from: null }));
  }, []);

  const draft = picked.draft;
  const confirm = useCallback(() => {
    if (!draft) return;
    const refusal = session.act(draft);
    if (refusal) setPicked((now) => ({ ...now, draft: null, refusal }));
  }, [draft, session]);

  return { ...picked, legal, ghost: ghostOf(draft), chooseMode, pick, propose, confirm, undo };
}

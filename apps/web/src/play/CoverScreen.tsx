import { HOUSES } from '@game/data';
import { HouseMark } from '@game/ui';
import type { Cover } from '../game/session.ts';
import { Button } from '../parts/Button.tsx';

const REASONS: Record<Cover['why'], (name: string) => string> = {
  commit: (name) => `${name} is about to choose cards in secret. Nobody else should look until they are locked.`,
  turnCard: (name) => `${name} may turn round a card that is still face down. Nobody else should look.`,
  discard: (name) => `${name} has too many cards and must let some go. Nobody else should look.`,
  look: (name) => `${name} wants to look at their own cards. Nobody else should look.`,
};

/** Shown while the device changes hands. While it is up, no player's secrets are anywhere on the page. */
export function CoverScreen({
  cover,
  name,
  house,
  onOpen,
}: {
  cover: Cover;
  name: string;
  house: keyof typeof HOUSES;
  onOpen: () => void;
}) {
  return (
    <main className="cover">
      <span className="cover-mark" style={{ background: HOUSES[house].colour }}>
        <HouseMark house={house} size={84} colour="#fff" weight={1.1} />
      </span>
      <h1>Pass to {name}</h1>
      <p>{REASONS[cover.why](name)}</p>
      <Button tone="main" onClick={onOpen}>
        I am {name}
      </Button>
    </main>
  );
}

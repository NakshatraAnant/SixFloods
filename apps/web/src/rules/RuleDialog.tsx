import { allSections, rulebook, type Rules } from '@game/data';
import { RuleBlocks, type RuleLink } from '@game/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Dialog } from '../parts/Dialog.tsx';
import { rulebookAddress } from './address.ts';
import { closeRule, useOpenedRule } from './opened.ts';

/** One rule from the rulebook, read without leaving the game. */
export function RuleDialog() {
  const opened = useOpenedRule();
  return opened && <RuleSheet key={opened.id} first={opened.id} rules={opened.rules} />;
}

function RuleSheet({ first, rules }: { first: string; rules: Rules }) {
  const [trail, setTrail] = useState([first]);
  const id = trail[trail.length - 1]!;
  const sections = useMemo(() => allSections(rulebook(rules)).map(({ section }) => section), [rules]);
  const section = sections.find((each) => each.id === id);
  const text = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (trail.length > 1) text.current?.focus({ preventScroll: true });
    text.current?.closest('dialog')?.scrollTo(0, 0);
  }, [trail]);
  if (!section) return null;
  const link: RuleLink = (to, words) => (
    <button type="button" className="term" onClick={() => setTrail([...trail, to])}>
      {words}
    </button>
  );
  return (
    <Dialog title={section.title} onClose={closeRule}>
      <div className="rules" ref={text} tabIndex={-1}>
        <RuleBlocks blocks={section.blocks} rules={rules} link={link} />
        {section.parts.length > 0 && (
          <ul className="rule-parts" aria-label={`More about ${section.title}`}>
            {section.parts.map((part) => (
              <li key={part.id}>{link(part.id, part.title)}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="button-row end">
        {trail.length > 1 && (
          <Button tone="quiet" onClick={() => setTrail(trail.slice(0, -1))}>
            Back
          </Button>
        )}
        <a className="button" href={rulebookAddress(rules, id)} target="_blank" rel="noreferrer">
          Open the rulebook in a new tab
        </a>
      </div>
    </Dialog>
  );
}

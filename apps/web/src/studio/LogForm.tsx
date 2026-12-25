import { impossible, longDate } from '@game/records';
import { useEffect, useState } from 'react';
import { peek, post } from '../outbox.ts';
import { Button } from '../parts/Button.tsx';
import { navigate } from '../router.tsx';
import { AfterPart } from './AfterPart.tsx';
import { BeforePart } from './BeforePart.tsx';
import type { StudioShown } from './data.ts';
import { type Draft, draftOf, draftsAreKept, dropDraft, type FormPart, keepDraft, useDrafts, withWinner } from './drafts.ts';
import { canOpenOffline } from './offline.ts';
import { TablePart } from './TablePart.tsx';
import { endClock } from './timer.ts';

const PARTS: { id: FormPart; name: string }[] = [
  { id: 'before', name: 'Before' },
  { id: 'during', name: 'At the table' },
  { id: 'after', name: 'After' },
];

export interface PartProps {
  draft: Draft;
  /** Changes the record. */
  change: (patch: Partial<Draft['playtest']>) => void;
  /** Changes the clock, or the whole draft. */
  keep: (draft: Draft) => void;
  go: (part: FormPart) => void;
}

/** One playtest, written down before, during and after the game. */
export function LogForm({ id, studio }: { id: string; studio: StudioShown }) {
  const draft = useDrafts()[id];
  const [problem, setProblem] = useState<string | null>(null);
  const known =
    peek().waiting.find((each) => each.playtest.id === id)?.playtest ??
    studio.data?.playtests.find((each) => each.id === id && each.place === 'table');

  useEffect(() => {
    // Opening a saved record starts a draft of it, so that no change is lost.
    if (!draft && known) keepDraft(draftOf(known));
  }, [draft, known]);

  if (!draft) {
    if (known || studio.door === 'checking') return <p className="opening">Opening the playtest</p>;
    return (
      <>
        <h1>This playtest is not here</h1>
        <p>It may have been deleted, or it is on another device.</p>
        <Button onClick={() => navigate('/studio')}>Back to the playtests</Button>
      </>
    );
  }

  const keep = (next: Draft) => {
    setProblem(null);
    keepDraft(next);
  };
  const change: PartProps['change'] = (patch) => keep({ ...draft, playtest: withWinner({ ...draft.playtest, ...patch }) });
  const go = (part: FormPart) => {
    keep({ ...draft, part });
    window.scrollTo(0, 0);
  };
  const saveIt = () => {
    const { playtest } = endClock(draft, Date.now());
    const wrong = impossible(playtest);
    if (wrong) return setProblem(wrong);
    if (!playtest.version.trim()) return setProblem('Write which version of the rules was used.');
    post('studio', playtest);
    dropDraft(id);
    navigate('/studio');
  };
  const props: PartProps = { draft, change, keep, go };

  return (
    <div className="log-form">
      <div className="part-head">
        <h1>
          {known ? 'Playtest of' : 'New playtest,'} {longDate(draft.playtest.date)}
        </h1>
      </div>
      <nav className="form-parts" aria-label="Parts of the form">
        {PARTS.map((part) => (
          <button key={part.id} type="button" aria-current={draft.part === part.id ? 'step' : undefined} onClick={() => go(part.id)}>
            {part.name}
          </button>
        ))}
      </nav>
      {draft.part === 'before' && <BeforePart {...props} />}
      {draft.part === 'during' && <TablePart {...props} />}
      {draft.part === 'after' && <AfterPart {...props} />}
      <div className="form-end">
        {problem && (
          <p className="why" role="alert">
            {problem}
          </p>
        )}
        <div className="button-row">
          <Button tone={draft.part === 'after' ? 'main' : undefined} onClick={saveIt}>
            Save the playtest
          </Button>
          <Button tone="quiet" onClick={() => navigate('/studio')}>
            Leave it for now
          </Button>
        </div>
        <p className="note">
          {draftsAreKept()
            ? 'Every change is kept on this device as you type.'
            : 'This browser refuses to keep anything, so do not close this page before you save.'}{' '}
          {draftsAreKept() &&
            !canOpenOffline() &&
            'Without the server this page cannot be opened again, so leave it open while you are away from it.'}
        </p>
      </div>
    </div>
  );
}

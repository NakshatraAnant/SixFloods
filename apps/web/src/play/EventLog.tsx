import type { TierReveal } from '@game/engine';
import { useState } from 'react';
import type { LogLine } from '../game/log.ts';
import { useMedia } from '../parts/hooks.ts';
import { usePlay } from './context.tsx';
import { WhyDialog } from './WhyDialog.tsx';

/** Everything that has happened, in plain English, newest first. */
export function EventLog() {
  const { shown } = usePlay();
  const wide = useMedia('(min-width: 1100px)');
  const [asked, setAsked] = useState<TierReveal | null>(null);
  const floods = groupByFlood(shown.log);
  return (
    <details className="log" open={wide}>
      <summary>What has happened</summary>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling box must be reachable by keyboard */}
      <div className="log-lines" tabIndex={0} role="log" aria-label="Event log" aria-live="off">
        {floods.map(([flood, group]) => (
          <section key={flood}>
            <h4>{flood === 0 ? 'Setting up' : `Flood ${flood}`}</h4>
            <ul>
              {group.map((line) => (
                <li key={line.id}>
                  {line.text}
                  {line.reveal && (
                    <button type="button" className="link-button" onClick={() => setAsked(line.reveal ?? null)}>
                      Why?
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {floods.length === 0 && <p className="note">Nothing yet.</p>}
      </div>
      {asked && <WhyDialog reveal={asked} onClose={() => setAsked(null)} />}
    </details>
  );
}

function groupByFlood(lines: LogLine[]): [number, LogLine[]][] {
  const groups = new Map<number, LogLine[]>();
  for (const line of lines) {
    const group = groups.get(line.flood);
    if (group) group.unshift(line);
    else groups.set(line.flood, [line]);
  }
  return [...groups].reverse();
}

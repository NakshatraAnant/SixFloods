import { count, FIRST_KIT, KIT, type KitName, WHOLE_KIT } from '@game/data';
import { useEffect, useState } from 'react';
import { ask } from '../server.ts';

interface ReadyFile {
  name: KitName;
  pages: number | null;
  bytes: number;
}

const size = (bytes: number) => (bytes < 950_000 ? `${Math.max(1, Math.round(bytes / 1000))} kB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

/** The printed game. Only files that really exist are offered. */
export function PrintIt() {
  const [ready, setReady] = useState<ReadyFile[] | null>(null);
  useEffect(() => {
    let here = true;
    void ask<ReadyFile[]>('/api/kit').then((answer) => here && setReady(answer?.ok ? answer.body : []));
    return () => {
      here = false;
    };
  }, []);
  const files = KIT.flatMap((file) => {
    const found = ready?.find((each) => each.name === file.name);
    return found ? [{ ...file, ...found }] : [];
  });
  const first = files.find((file) => file.name === FIRST_KIT);
  const all = files.reduce((sum, file) => sum + file.bytes, 0);
  const facts = (file: ReadyFile) => [file.pages ? count(file.pages, 'page') : '', size(file.bytes)].filter(Boolean).join(', ');
  return (
    <section className="print-it" aria-labelledby="print-title">
      <h2 id="print-title">Print it for a real table</h2>
      {ready?.length === 0 ? (
        <p>The print kit is missing from this copy of the site.</p>
      ) : (
        <p>
          Start with the first-table kit. It holds everything for one game: the board, cards, pieces and a page of rules. Black and white
          will do, on one side of A4 paper. You need scissors and tape.
        </p>
      )}
      {first && (
        <div className="button-row">
          <a className="button main" href={`/kit/${first.name}`} download>
            Download the first-table kit
          </a>
          <span className="note">PDF, {facts(first)}</span>
        </div>
      )}
      {files.length > 1 && (
        <details className="kit">
          <summary>The full kit, file by file</summary>
          <ul>
            {files.map((file) => (
              <li key={file.name}>
                <a href={`/kit/${file.name}`} download>
                  {file.title}
                </a>
                <span className="note">{facts(file)}</span>
                <p>{file.holds}</p>
              </li>
            ))}
          </ul>
          {files.length === KIT.length && (
            <a className="button" href={`/kit/${WHOLE_KIT}`} download>
              Download all {files.length} as one file, {size(all)}
            </a>
          )}
        </details>
      )}
    </section>
  );
}

import { count } from '@game/data';
import type { StoredHost } from '@game/records';
import { removeKept } from './data.ts';
import { DeleteButton } from './fields.tsx';
import { shortDate } from './words.ts';

/** People who offered to host a test game. */
export function HostsPart({ hosts }: { hosts: StoredHost[] }) {
  return (
    <>
      <div className="part-head">
        <h1>Host sign-ups</h1>
        {hosts.length > 0 && (
          <a className="button" href="/api/studio/export/hosts.csv" download>
            Download as a spreadsheet
          </a>
        )}
      </div>
      {hosts.length === 0 ? (
        <p>Nobody has signed up yet. The form is at the bottom of the public page.</p>
      ) : (
        <>
          <p>
            {count(hosts.length, 'person has', 'people have')} offered to host. Nobody has been written to: this site sends no email. They
            agreed only to being written to about testing the game.
          </p>
          <ul className="log-list">
            {hosts.map((host) => (
              <li key={host.id}>
                <h3>
                  {host.name}
                  <span>
                    {host.city}, usually {host.groupSize} players. Signed up on {shortDate(host.at)}.
                  </span>
                </h3>
                <p>
                  <a href={`mailto:${host.email}`}>{host.email}</a>
                </p>
                {host.note && <blockquote>{host.note}</blockquote>}
                <div className="button-row">
                  <DeleteButton what={`the details of ${host.name}`} onDelete={() => removeKept('hosts', host.id)} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

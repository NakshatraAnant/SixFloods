import { count } from '@game/data';
import { EXPORTS, type ExportName, type StudioData } from '@game/records';

/** Everything the studio keeps, to take away. */
export function ExportPart({ data }: { data: StudioData }) {
  return (
    <>
      <div className="part-head">
        <h1>Export</h1>
      </div>
      <p>
        The studio holds {count(data.playtests.length, 'game')} and {count(data.hosts.length, 'host sign-up')}. Spreadsheets open in Excel
        and Google Sheets. In every table of games, each row says whether it was played at a table, by people on screens, or with the
        computer.
      </p>
      <ul className="log-list exports">
        {(Object.entries(EXPORTS) as [ExportName, string][]).map(([name, about]) => (
          <li key={name}>
            <h3>
              {about}
              <span>{name}</span>
            </h3>
            <a className={name === 'everything.zip' ? 'button main' : 'button'} href={`/api/studio/export/${name}`} download>
              Download<span className="unseen"> {name}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="note">
        Files with sign-ups hold names and email addresses. Keep them somewhere safe, and delete them when you no longer need them.
      </p>
    </>
  );
}

import '../styles/studio.css';
import { PRODUCT_NAME } from '@game/data';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { useOutbox } from '../outbox.ts';
import { Button } from '../parts/Button.tsx';
import { useTitle } from '../parts/hooks.ts';
import { Link } from '../router.tsx';
import { enterStudio, leaveStudio, openStudio, type StudioShown, useStudio } from './data.ts';
import { ExportPart } from './ExportPart.tsx';
import { FinancePart } from './FinancePart.tsx';
import { GatePart } from './GatePart.tsx';
import { HostsPart } from './HostsPart.tsx';
import { LogForm } from './LogForm.tsx';
import { prepareOffline } from './offline.ts';
import { PlaytestsPart } from './PlaytestsPart.tsx';
import { ResultsPart } from './ResultsPart.tsx';

const PARTS = [
  { to: '', name: 'Playtests' },
  { to: 'results', name: 'Results' },
  { to: 'gate', name: 'Gate 1' },
  { to: 'finance', name: 'Finance' },
  { to: 'hosts', name: 'Host sign-ups' },
  { to: 'export', name: 'Export' },
] as const;

/** The founder's own side of the site. The server keeps everything in it behind a key. */
export default function StudioPage({ path }: { path: string }) {
  const studio = useStudio();
  useEffect(openStudio, []);
  useEffect(() => void prepareOffline(), []);
  const [place = '', id] = path.split('/');
  const logging = place === 'playtests' && id;
  const here = PARTS.find((part) => part.to === (logging ? '' : place)) ?? PARTS[0];
  useTitle(`${here.name} | ${PRODUCT_NAME} studio`);

  return (
    <div className="studio">
      <header className="studio-head">
        <p>
          <Link to="/studio" className="wordmark">
            {PRODUCT_NAME}
          </Link>{' '}
          Founder studio
        </p>
        <nav aria-label="Studio">
          {PARTS.map((part) => (
            <Link key={part.to} to={part.to ? `/studio/${part.to}` : '/studio'} aria-current={part === here ? 'page' : undefined}>
              {part.name}
            </Link>
          ))}
        </nav>
      </header>
      {studio.data?.demo && (
        <p className="demo-band">
          <strong>Demo data.</strong> Every game, person and answer in this studio is invented.
        </p>
      )}
      <main>
        {studio.door === 'unreachable' && (
          <p className="studio-notice" role="status">
            <strong>The server does not answer.</strong> You can still log a playtest. It stays on this device and is sent by itself when
            the server is back.
          </p>
        )}
        {logging ? <LogForm key={id} id={id} studio={studio} /> : <Part name={here.to} studio={studio} />}
      </main>
      {studio.door === 'open' && (
        <footer className="studio-foot">
          <Button tone="quiet" onClick={() => void leaveStudio()}>
            Lock the studio on this device
          </Button>
        </footer>
      )}
    </div>
  );
}

function Part({ name, studio }: { name: (typeof PARTS)[number]['to']; studio: StudioShown }): ReactNode {
  // The plan is only arithmetic, so it needs neither the server nor the key.
  if (name === 'finance') return <FinancePart />;
  if (studio.door === 'checking') return <p className="opening">Opening the studio</p>;
  if (studio.door === 'shut') return <KeyForm />;
  if (name === '') return <PlaytestsPart data={studio.data} />;
  const { data } = studio;
  if (!data) return null;
  switch (name) {
    case 'results':
      return <ResultsPart playtests={data.playtests} />;
    case 'gate':
      return <GatePart playtests={data.playtests} notes={data.notes} />;
    case 'hosts':
      return <HostsPart hosts={data.hosts} />;
    case 'export':
      return <ExportPart data={data} />;
  }
}

function KeyForm() {
  const [key, setKey] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const { waiting } = useOutbox();
  const drafts = waiting.filter((each) => each.to === 'studio').length;
  const enter = async (event: FormEvent) => {
    event.preventDefault();
    if (!key.trim()) return setProblem('Type the key first.');
    setProblem(await enterStudio(key));
  };
  return (
    <form className="key-form" onSubmit={enter}>
      <h1>Open the studio</h1>
      <p>
        The key was shown once in the terminal, the first time the server started. It is also in the file <code>.env</code> in the project
        folder, after <code>ADMIN_TOKEN=</code>.
      </p>
      <label>
        <span className="field-name">Studio key</span>
        <input
          type="password"
          autoComplete="current-password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          aria-invalid={problem !== null || undefined}
          aria-describedby="key-problem"
        />
      </label>
      <p id="key-problem" className="why" role="alert">
        {problem}
      </p>
      <button type="submit" className="button main">
        Open
      </button>
      {drafts > 0 && (
        <p className="note">
          {drafts === 1 ? 'One playtest is' : `${drafts} playtests are`} waiting on this device, and will be sent once the studio is open.
        </p>
      )}
    </form>
  );
}

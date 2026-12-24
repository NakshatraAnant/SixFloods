import { PRODUCT_NAME } from '@game/data';
import { CODE_LENGTH, NAME_LENGTH, readCode } from '@game/online';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { useTitle } from '../parts/hooks.ts';
import { Link, navigate } from '../router.tsx';
import { SiteHeader } from '../site/SiteHeader.tsx';
import { Lobby } from './Lobby.tsx';
import { OnlineTable } from './OnlineTable.tsx';
import { type Entrance, RoomClient, tidyName, useRoom } from './roomClient.ts';
import { lastName, savedKey, saveName } from './seats.ts';

export const ROOM_ADDRESS = '/room/';

/** Back to the seat this browser has in a room, if it has one. */
function returning(code: string | null): RoomClient | null {
  const key = code && savedKey(code);
  return key ? new RoomClient({ type: 'rejoin', code, key }) : null;
}

/** Opening a room, joining one, and everything that happens in it. */
export function OnlinePage({ path }: { path: string }) {
  const typed = path.startsWith(ROOM_ADDRESS) ? decodeURIComponent(path.slice(ROOM_ADDRESS.length)) : null;
  const code = typed === null ? null : readCode(typed);
  const [client, setClient] = useState(() => returning(code));
  const [address, setAddress] = useState(code);
  if (address !== code) {
    // The browser's own back button, or a link to another room.
    setAddress(code);
    if (client?.code !== code) setClient(returning(code));
  }

  useEffect(() => {
    client?.open();
    return () => client?.close();
  }, [client]);

  const enter = (entrance: Entrance) => setClient(new RoomClient(entrance));

  if (client) {
    return <InRoom key={client.id} client={client} address={code} onReturn={() => setClient(returning(client.code))} onEnter={enter} />;
  }
  if (typed !== null && !code) return <Entry problem="That address has no room code in it. Type the code instead." onEnter={enter} />;
  return <Entry code={code} onEnter={enter} />;
}

function InRoom({
  client,
  address,
  onReturn,
  onEnter,
}: {
  client: RoomClient;
  /** The code in the page's address, if there is one. */
  address: string | null;
  onReturn: () => void;
  onEnter: (entrance: Entrance) => void;
}) {
  const { room, game, link, gone } = useRoom(client);
  const code = room?.code;
  useEffect(() => {
    if (code && window.location.pathname !== ROOM_ADDRESS + code) navigate(ROOM_ADDRESS + code);
  }, [code]);
  useTitle(`${code ? `Room ${code}` : 'Play online'} | ${PRODUCT_NAME}`);

  if (gone) {
    if (gone.seatKept) {
      return (
        <Notice title="This room is open somewhere else" text={gone.reason}>
          <Button tone="main" onClick={onReturn}>
            Play in this window
          </Button>
        </Notice>
      );
    }
    // Refused at the door: the form is still the right place to be, with the reason on it.
    if (!room) return <Entry code={address} typed={client.code ?? ''} problem={gone.reason} onEnter={onEnter} />;
    return (
      <Notice title="You are no longer in this room" text={gone.reason}>
        <Link to="/online" className="button main">
          Play online
        </Link>
      </Notice>
    );
  }
  if (!room) {
    return link === 'lost' ? (
      <Notice title="The server cannot be reached" text="Check your connection. This page keeps trying by itself." />
    ) : (
      <Notice title="Connecting" text="Looking for the room." />
    );
  }
  return game ? <OnlineTable key={game.id} client={client} game={game} /> : <Lobby client={client} />;
}

function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="page narrow" aria-live="polite">
        <h1>{title}</h1>
        <p className="reading">{text}</p>
        {children && <div className="button-row">{children}</div>}
      </main>
    </>
  );
}

/** Give a name, then open a room or join one. */
function Entry({
  code = null,
  typed: before = '',
  problem = '',
  onEnter,
}: {
  /** From the link that was followed. */
  code?: string | null;
  /** What was typed before it was refused. */
  typed?: string;
  problem?: string;
  onEnter: (entrance: Entrance) => void;
}) {
  useTitle(`${code ? `Join room ${code}` : 'Play online'} | ${PRODUCT_NAME}`);
  const [name, setName] = useState(lastName);
  const [typed, setTyped] = useState(before);
  /** What was missing when a button was last pressed. */
  const [missing, setMissing] = useState<'name' | 'code' | null>(null);
  const wanted = code ?? readCode(typed);
  const nameField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);

  const enter = (joining: boolean) => {
    if (!tidyName(name)) {
      setMissing('name');
      nameField.current?.focus();
    } else if (joining && !wanted) {
      setMissing('code');
      codeField.current?.focus();
    } else {
      saveName(tidyName(name));
      onEnter(joining && wanted ? { type: 'join', code: wanted, name } : { type: 'create', name });
    }
  };

  return (
    <>
      <SiteHeader />
      <main className="page narrow">
        <h1>{code ? `Join room ${code}` : 'Play online'}</h1>
        <p className="reading">
          {code
            ? 'A friend has opened a room for you. All you need is a name.'
            : 'Everyone plays on their own phone or computer. There are no accounts: a name and a room code are enough.'}
        </p>
        {problem && (
          <p className="why" role="alert">
            {problem}
          </p>
        )}
        <label className="field">
          <span className="field-name">Your name</span>
          <input
            ref={nameField}
            type="text"
            autoComplete="nickname"
            maxLength={NAME_LENGTH}
            value={name}
            aria-invalid={missing === 'name'}
            onChange={(event) => {
              setName(event.target.value);
              setMissing(null);
            }}
          />
          {missing === 'name' && (
            <span className="why" role="alert">
              Type your name first.
            </span>
          )}
        </label>
        <form
          className="entry-join"
          onSubmit={(event) => {
            event.preventDefault();
            enter(true);
          }}
        >
          {!code && (
            <label className="field">
              <span className="field-name">Room code</span>
              <input
                ref={codeField}
                type="text"
                className="code-input"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                // Room for the spaces or dashes people put in.
                maxLength={CODE_LENGTH + 3}
                value={typed}
                aria-invalid={missing === 'code'}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setMissing(null);
                }}
              />
            </label>
          )}
          <Button tone="main" type="submit">
            Join the room
          </Button>
          {missing === 'code' && (
            <p className="why" role="alert">
              {typed.trim() ? 'That is not a whole code.' : 'Type the code first.'} A code has {CODE_LENGTH} letters and numbers.
            </p>
          )}
        </form>
        {code ? (
          <p>
            <Link to="/online">Use another code, or open a room of your own</Link>
          </p>
        ) : (
          <section className="entry-open">
            <h2>No code yet?</h2>
            <p>Open a room, then send your friends its link or code. You choose the game and begin it when everyone is there.</p>
            <Button onClick={() => enter(false)}>Open a new room</Button>
          </section>
        )}
      </main>
    </>
  );
}

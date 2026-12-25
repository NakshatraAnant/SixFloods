import type { Member } from '@game/online';
import { useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { GameScreen } from '../play/GameScreen.tsx';
import { Opinion } from '../play/Opinion.tsx';
import { navigate } from '../router.tsx';
import { ParleyClock, TurnClock } from './Clocks.tsx';
import { RemoveDialog } from './Lobby.tsx';
import type { OnlineGame } from './onlineGame.ts';
import { RoomNotice } from './RoomNotice.tsx';
import { type RoomClient, useRoom } from './roomClient.ts';
import { FoldedTalk, Talk } from './Talk.tsx';

/** The game itself, with what a table spread over several places needs around it. */
export function OnlineTable({ client, game }: { client: RoomClient; game: OnlineGame }) {
  const { room, link } = useRoom(client);
  const away = (room?.members ?? []).flatMap((member) => (!member.here && !member.replaced && member.seat !== null ? [member.seat] : []));
  return (
    <>
      <GameScreen
        session={game}
        you={game.seat}
        onAgain={client.again}
        onLeave={() => {
          client.leave();
          navigate('/online');
        }}
        extras={{
          status: (
            <>
              {link !== 'open' && (
                <p className="why" role="alert">
                  The connection is lost. This page is trying to get it back.
                </p>
              )}
              <TurnClock client={client} />
            </>
          ),
          parley: (
            <>
              <ParleyClock client={client} />
              <Talk client={client} privately />
            </>
          ),
          talk: <FoldedTalk client={client} />,
          menu: <RoomMenu client={client} />,
          ending: <Ending client={client} />,
          afterwards: (
            <Opinion
              people={[{ seat: game.seat, name: 'You' }]}
              given={client.answered ? [game.seat] : []}
              onSend={(_, answers) => client.answer(answers)}
            >
              <p>The server has kept the scores and timings of this game, without names and without any messages.</p>
            </Opinion>
          ),
          leaving: 'The computer will play on for you, and you cannot come back.',
          away,
        }}
      />
      <RoomNotice client={client} />
    </>
  );
}

/** After the final scores. */
function Ending({ client }: { client: RoomClient }) {
  const { room, you } = useRoom(client);
  if (!room) return null;
  const host = room.members.find((member) => member.id === room.host)?.name;
  const hosting = room.host === you;
  return (
    <div className="button-row">
      {room.stage === 'lobby' ? (
        <>
          <p>{host} is setting up another game.</p>
          <Button tone="main" onClick={client.backToLobby}>
            Join them
          </Button>
        </>
      ) : hosting ? (
        <Button tone="main" onClick={client.again}>
          Play again with the same people
        </Button>
      ) : (
        <p>{host} can set up another game.</p>
      )}
      <Button
        onClick={() => {
          client.leave();
          navigate('/online');
        }}
      >
        Leave the room
      </Button>
    </div>
  );
}

/** Who is in the room, for the menu. The host can remove someone here. */
function RoomMenu({ client }: { client: RoomClient }) {
  const { room, you } = useRoom(client);
  const [removing, setRemoving] = useState<Member | null>(null);
  if (!room) return null;
  const state = (member: Member) =>
    member.id === you ? 'you' : member.replaced ? 'away, the computer plays for them' : member.here ? 'here' : 'away';
  return (
    <section>
      <h3>Room {room.code}</h3>
      <ul className="members">
        {room.members.map((member) => (
          <li key={member.id} className="member">
            <span className="member-name">
              {member.name}{' '}
              <span className="note">
                {state(member)}
                {member.id === room.host && ', host'}
              </span>
            </span>
            {room.host === you && member.id !== you && (
              <Button tone="quiet" aria-label={`Remove ${member.name}`} onClick={() => setRemoving(member)}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {removing && <RemoveDialog client={client} member={removing} playing onClose={() => setRemoving(null)} />}
    </section>
  );
}

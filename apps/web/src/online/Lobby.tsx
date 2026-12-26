import { DIFFICULTY_TEXT } from '@game/bots';
import { capital, count, HOUSES, listOf, number, PRESETS, RULES, USUAL_VERSION, versionAt } from '@game/data';
import { type Member, PARLEY_TIMES, type RoomInfo, type RoomSettings, TURN_TIMES } from '@game/online';
import { useRef, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Dialog } from '../parts/Dialog.tsx';
import { Choices, Tick } from '../parts/fields.tsx';
import { useMedia } from '../parts/hooks.ts';
import { SeatChip } from '../play/SeatChip.tsx';
import {
  CountChoice,
  DifficultyChoice,
  GameChoice,
  HousePower,
  HouseSelect,
  PowersTick,
  RulesChoice,
  ShortWorksTick,
} from '../play/setupFields.tsx';
import { navigate } from '../router.tsx';
import { Term } from '../rules/Term.tsx';
import { SiteHeader } from '../site/SiteHeader.tsx';
import { ROOM_ADDRESS } from './OnlinePage.tsx';
import { QrCode } from './QrCode.tsx';
import { RoomNotice } from './RoomNotice.tsx';
import { type RoomClient, useRoom } from './roomClient.ts';
import { Talk } from './Talk.tsx';

/** Where people gather before a game. */
export function Lobby({ client }: { client: RoomClient }) {
  const { room, you } = useRoom(client);
  if (!room) return null;
  const hosting = room.host === you;
  return (
    <>
      <SiteHeader />
      <main className="page lobby">
        <Invitation client={client} />
        <div className="lobby-people">
          <People client={client} room={room} you={you} />
          <section className="lobby-talk">
            <h2>Talk</h2>
            <p className="note">Call each other as well if you can. Making deals is far better out loud.</p>
            <Talk client={client} />
          </section>
        </div>
        <section className="lobby-game">
          <h2>The game</h2>
          <p className="note">
            New to it? Read <Term rule="idea">what it is about</Term> and <Term rule="flood">how a flood goes</Term> while you wait.
          </p>
          {hosting ? <SettingsForm client={client} room={room} /> : <SettingsList settings={room.settings} />}
          {hosting ? (
            <BeginButton client={client} room={room} />
          ) : (
            <p className="prompt">{hostOf(room)} begins the game when everyone is here.</p>
          )}
        </section>
        <LeaveRoom client={client} />
      </main>
      <RoomNotice client={client} />
    </>
  );
}

const hostOf = (room: RoomInfo) => room.members.find((member) => member.id === room.host)?.name ?? 'The host';

/** The code, the link and a picture of the link. */
function Invitation({ client }: { client: RoomClient }) {
  const { room, share } = useRoom(client);
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const wide = useMedia('(min-width: 820px)');
  const code = room!.code;
  const link = `${share ?? window.location.origin}${ROOM_ADDRESS}${code}`;

  const picture = <QrCode text={link} label={`A code that opens ${link}`} />;

  const copy = async () => {
    setCopied((await copyText(link, field.current)) ? 'yes' : 'no');
  };

  return (
    <section className="invitation">
      <div className="invitation-words">
        <h1>
          Room <span className="room-code">{code}</span>
        </h1>
        <p>
          Friends can type this code under “Play online”, {wide ? 'open this link, or point a phone at the square.' : 'or open this link.'}
          {share && ' The link works on every device on the same network as this computer.'}
        </p>
        <div className="copy-row">
          <input ref={field} type="text" readOnly value={link} aria-label="Link to this room" onFocus={(event) => event.target.select()} />
          <Button onClick={copy}>{copied === 'yes' ? 'Copied' : 'Copy the link'}</Button>
        </div>
        {copied === 'no' && <p className="why">This browser does not allow copying. Select the link and copy it by hand.</p>}
      </div>
      {wide ? (
        picture
      ) : (
        <details className="more">
          <summary>Show a code to scan with a phone</summary>
          {picture}
        </details>
      )}
    </section>
  );
}

/** Browsers offer the clipboard only on secure addresses, so a phone on the home network needs the older way. */
async function copyText(text: string, field: HTMLInputElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Not allowed. Try the older way.
  }
  field?.select();
  return document.execCommand('copy');
}

function People({ client, room, you }: { client: RoomClient; room: RoomInfo; you: number }) {
  const [removing, setRemoving] = useState<Member | null>(null);
  const { settings } = room;
  const empty = settings.players - room.members.length;
  const hosting = room.host === you;
  return (
    <section>
      <h2>Players</h2>
      <ul className="members">
        {room.members.map((member) => (
          <li key={member.id} className={member.here ? 'member' : 'member away'}>
            <span className="member-name">
              {member.name}
              {member.id === you && ' (you)'}
              {member.id === room.host && <span className="note"> host</span>}
              {!member.here && <span className="note"> away</span>}
            </span>
            {member.id === you ? (
              <HouseSelect
                label="Your House"
                hideLabel
                className="member-house"
                value={member.house ?? ''}
                taken={room.members.flatMap((other) => (other !== member && other.house ? [other.house] : []))}
                onChange={(house) => client.choose({ house: house || null })}
              />
            ) : (
              <span>
                {member.house ? (
                  <>
                    <SeatChip house={member.house} /> {HOUSES[member.house].name}
                  </>
                ) : (
                  'Any House'
                )}
              </span>
            )}
            {hosting && member.id !== you && (
              <Button tone="quiet" aria-label={`Remove ${member.name}`} onClick={() => setRemoving(member)}>
                Remove
              </Button>
            )}
            {member.id === you && (
              <HousePower
                house={member.house ?? ''}
                powers={settings.mode === 'full' || settings.housePowers}
                players={settings.players}
                preset={versionAt(settings.preset, settings.players)}
              />
            )}
          </li>
        ))}
      </ul>
      {empty > 0 && (
        <p>
          {settings.fill
            ? `The computer plays the other ${empty === 1 ? 'seat' : `${number(empty)} seats`}.`
            : `${capital(count(empty, 'seat'))} still free.`}
        </p>
      )}
      {removing && <RemoveDialog client={client} member={removing} playing={false} onClose={() => setRemoving(null)} />}
    </section>
  );
}

export function RemoveDialog({
  client,
  member,
  playing,
  onClose,
}: {
  client: RoomClient;
  member: Member;
  playing: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog title={`Remove ${member.name}?`} onClose={onClose}>
      <p className="reading">
        {playing
          ? `The computer will play on for ${member.name}, who cannot come back to this game.`
          : `${member.name} will have to join again with the code.`}
      </p>
      <div className="button-row end">
        <Button tone="quiet" onClick={onClose}>
          Go back
        </Button>
        <Button
          tone="main"
          onClick={() => {
            client.send({ type: 'remove', member: member.id });
            onClose();
          }}
        >
          Remove {member.name}
        </Button>
      </div>
    </Dialog>
  );
}

const minutes = (seconds: number) => (seconds % 60 === 0 ? count(seconds / 60, 'minute') : count(seconds, 'second'));

function SettingsForm({ client, room }: { client: RoomClient; room: RoomInfo }) {
  const { settings } = room;
  const change = (patch: Partial<RoomSettings>) => client.choose({ settings: { ...settings, ...patch } });
  const full = settings.mode === 'full';
  return (
    <div className="settings-form">
      <GameChoice full={full} onChange={(on) => change({ mode: on ? 'full' : 'first-flood' })} />
      <CountChoice
        value={settings.players}
        min={Math.max(RULES.minPlayers, room.members.length)}
        onChange={(players) => change({ players })}
      />
      <Tick label="The computer fills empty seats" checked={settings.fill} onChange={(fill) => change({ fill })} />
      {settings.fill && <DifficultyChoice value={settings.difficulty} onChange={(difficulty) => change({ difficulty })} />}
      <Choices
        label="Time for Parley"
        value={settings.parleySeconds}
        options={PARLEY_TIMES.map((seconds) => ({
          value: seconds as number,
          name: `${seconds / 60} min`,
          note: 'Parley also ends as soon as everyone is done talking.',
        }))}
        onChange={(parleySeconds) => change({ parleySeconds })}
      />
      <details className="field more">
        <summary>More options</summary>
        {!full && <PowersTick checked={settings.housePowers} onChange={(housePowers) => change({ housePowers })} />}
        <ShortWorksTick value={settings.shortWorks} players={settings.players} onChange={(shortWorks) => change({ shortWorks })} />
        <Choices
          label="Time for each decision"
          value={settings.turnSeconds}
          options={TURN_TIMES.map((seconds) => ({
            value: seconds as number,
            name: seconds === 0 ? 'No limit' : `${seconds} s`,
            note: seconds === 0 ? 'Everyone may think as long as they like.' : 'When time runs out, the computer decides for that player.',
          }))}
          onChange={(turnSeconds) => change({ turnSeconds })}
        />
        <RulesChoice value={settings.preset} players={settings.players} onChange={(preset) => change({ preset })} />
      </details>
    </div>
  );
}

/** What the host has chosen, for everyone else to read. */
function SettingsList({ settings }: { settings: RoomSettings }) {
  const full = settings.mode === 'full';
  const preset = versionAt(settings.preset, settings.players);
  const extras = [
    ...(settings.housePowers && !full ? ['House powers'] : []),
    ...((settings.shortWorks ?? settings.players >= RULES.largeTableFrom) ? ['Short Works'] : []),
    ...(preset === USUAL_VERSION ? [] : [PRESETS[preset].label]),
  ];
  return (
    <dl className="facts">
      <dt>Game</dt>
      <dd>
        {full ? `Full game, ${number(RULES.floods)} floods` : `First Flood, the learning game, ${number(RULES.firstFloodFloods)} floods`}
      </dd>
      <dt>Players</dt>
      <dd>{settings.players}</dd>
      <dt>Empty seats</dt>
      <dd>{settings.fill ? `Played by the computer, ${DIFFICULTY_TEXT[settings.difficulty].name.toLowerCase()}` : 'Kept for people'}</dd>
      <dt>Parley</dt>
      <dd>{minutes(settings.parleySeconds)}</dd>
      <dt>Each decision</dt>
      <dd>{settings.turnSeconds === 0 ? 'No time limit' : minutes(settings.turnSeconds)}</dd>
      {extras.length > 0 && (
        <>
          <dt>Also</dt>
          <dd>{capital(listOf(extras))}</dd>
        </>
      )}
    </dl>
  );
}

function BeginButton({ client, room }: { client: RoomClient; room: RoomInfo }) {
  const empty = room.settings.players - room.members.length;
  const why =
    empty > 0 && !room.settings.fill
      ? `${empty === 1 ? 'One seat is' : `${capital(number(empty))} seats are`} still free. Wait for more players, or let the computer fill them.`
      : null;
  return (
    <Button tone="main" className="start" why={why} onClick={() => client.send({ type: 'start' })}>
      Begin the game
    </Button>
  );
}

function LeaveRoom({ client }: { client: RoomClient }) {
  return (
    <p className="leave-room">
      <Button
        tone="quiet"
        onClick={() => {
          client.leave();
          navigate('/online');
        }}
      >
        Leave the room
      </Button>
    </p>
  );
}

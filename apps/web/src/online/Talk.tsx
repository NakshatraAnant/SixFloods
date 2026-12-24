import { CHAT_LENGTH, type ChatMessage } from '@game/online';
import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { type RoomClient, useRoom } from './roomClient.ts';

/** Written messages, for the whole table or, in Parley, for one player. */
export function Talk({ client, privately = false }: { client: RoomClient; privately?: boolean }) {
  const { room, you, chats } = useRoom(client);
  const [chosen, setTo] = useState<number | null>(null);
  const [text, setText] = useState('');
  const lines = useRef<HTMLDivElement>(null);
  const last = chats[chats.length - 1]?.id;
  useLayoutEffect(() => {
    const box = lines.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [last]);
  if (!room) return null;
  const others = room.members.filter((member) => member.id !== you);
  const to = privately && others.some((member) => member.id === chosen) ? chosen : null;
  const partner = others.find((member) => member.id === to)?.name;

  const send = () => {
    if (text.trim() && client.send({ type: 'chat', to, text })) setText('');
  };

  return (
    <section className="talk" aria-label="Talk">
      {chats.length > 0 && (
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling box must be reachable by keyboard
        <div className="talk-lines" ref={lines} role="log" aria-label="Messages" tabIndex={0}>
          {chats.map((chat) => (
            <p key={chat.id} className={chat.to ? 'private' : undefined}>
              <strong>{speaker(chat, you)}</strong> {chat.text}
            </p>
          ))}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {privately && others.length > 0 && (
          <label className="talk-to">
            <span>To</span>
            <select value={to ?? ''} onChange={(event) => setTo(event.target.value === '' ? null : Number(event.target.value))}>
              <option value="">Everyone</option>
              {others.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} alone
                </option>
              ))}
            </select>
          </label>
        )}
        <input
          type="text"
          value={text}
          maxLength={CHAT_LENGTH}
          autoComplete="off"
          enterKeyHint="send"
          aria-label={partner ? `Message to ${partner} alone` : 'Message to everyone'}
          placeholder={partner ? `Only ${partner} will see this` : 'Say something to everyone'}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" onClick={undefined}>
          Send
        </Button>
      </form>
    </section>
  );
}

/** "Asha:", or "Asha to you alone:". */
export function speaker(chat: ChatMessage, you: number): string {
  const from = chat.from.id === you ? 'You' : chat.from.name;
  if (!chat.to) return `${from}:`;
  return `${from} to ${chat.to.id === you ? 'you' : chat.to.name} alone:`;
}

/** Outside Parley, talk stays folded away until someone wants it. */
export function FoldedTalk({ client }: { client: RoomClient }) {
  const { chats, you } = useRoom(client);
  const last = chats[chats.length - 1];
  const [seen, setSeen] = useState(last?.id ?? 0);
  const [open, setOpen] = useState(false);
  const fresh = open ? 0 : chats.filter((chat) => chat.id > seen && chat.from.id !== you).length;
  return (
    <details
      className="log folded-talk"
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        setSeen(last?.id ?? 0);
      }}
    >
      <summary>
        Talk
        {fresh > 0 && <span className="fresh"> {fresh} new</span>}
      </summary>
      {open && <Talk client={client} />}
    </details>
  );
}

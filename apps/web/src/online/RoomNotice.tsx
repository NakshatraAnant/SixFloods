import { CloseIcon } from '@game/ui';
import { useEffect } from 'react';
import { type RoomClient, useRoom } from './roomClient.ts';

const STAYS = 8000;

/** A short message from the server to this player alone. */
export function RoomNotice({ client }: { client: RoomClient }) {
  const { notice } = useRoom(client);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(client.dismiss, STAYS);
    return () => clearTimeout(timer);
  }, [notice, client]);
  return (
    <div className="room-notice" role="status">
      {notice && (
        <p key={notice.id}>
          <span>{notice.text}</span>
          <button type="button" className="icon-button on-deep" onClick={client.dismiss} aria-label="Close this message">
            <CloseIcon />
          </button>
        </p>
      )}
    </div>
  );
}

import type { ClientMessage, ServerMessage } from '@game/online';

/** `lost` means it was there and has gone. It keeps trying to come back. */
export type LinkState = 'connecting' | 'open' | 'lost';

interface Listener {
  /** Connected, for the first time or again. Whoever listens says who they are. */
  onOpen: () => void;
  onMessage: (message: ServerMessage) => void;
  onState: (state: LinkState) => void;
}

const LONGEST_WAIT = 8000;

/** The way to the server. After a lost connection it comes back by itself, sooner if the page is looked at again. */
export class Connection {
  private socket: WebSocket | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private tries = 0;
  private finished = true;

  constructor(private readonly listener: Listener) {}

  open(): void {
    if (!this.finished) return;
    this.finished = false;
    this.tries = 0;
    window.addEventListener('online', this.hurry);
    document.addEventListener('visibilitychange', this.hurry);
    window.addEventListener('pagehide', this.goodbye);
    this.connect();
  }

  /** False if there is no connection to send it over. */
  send(message: ClientMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  close(): void {
    this.finished = true;
    clearTimeout(this.timer);
    window.removeEventListener('online', this.hurry);
    document.removeEventListener('visibilitychange', this.hurry);
    window.removeEventListener('pagehide', this.goodbye);
    this.socket?.close();
  }

  private connect(): void {
    clearTimeout(this.timer);
    const { protocol, host } = window.location;
    const socket = new WebSocket(`${protocol === 'https:' ? 'wss' : 'ws'}://${host}/ws`);
    this.socket = socket;
    socket.addEventListener('open', () => {
      if (this.finished || this.socket !== socket) return socket.close();
      this.tries = 0;
      this.listener.onState('open');
      this.listener.onOpen();
    });
    socket.addEventListener('message', (event) => {
      if (!this.finished && this.socket === socket) this.listener.onMessage(JSON.parse(String(event.data)) as ServerMessage);
    });
    socket.addEventListener('close', () => {
      if (this.finished || this.socket !== socket) return;
      this.listener.onState('lost');
      this.timer = setTimeout(() => this.connect(), Math.min(LONGEST_WAIT, 400 * 2 ** this.tries++));
    });
  }

  /**
   * The page is being closed or left. Without this the browser would end the connection when it gets round to it,
   * which can take many seconds on a busy computer, and the others would not see that someone has gone.
   * Should the page come back from the browser's memory, it connects again like after any lost connection.
   */
  private goodbye = (): void => this.socket?.close();

  /** The page is in front again, or the network is back: no need to wait any longer. */
  private hurry = (): void => {
    if (document.hidden || this.finished) return;
    const state = this.socket?.readyState;
    if (state !== WebSocket.OPEN && state !== WebSocket.CONNECTING) this.connect();
  };
}

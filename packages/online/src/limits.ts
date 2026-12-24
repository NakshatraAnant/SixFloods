/** Room codes leave out vowels, so they never spell a word, and letters that look like numbers. */
export const CODE_LETTERS = 'BCDFGHJKMNPQRSTVWXYZ23456789';
export const CODE_LENGTH = 6;

export const NAME_LENGTH = 14;
export const CHAT_LENGTH = 300;
/** How many chat messages a room remembers for someone who comes back. */
export const CHATS_KEPT = 100;

/** Seconds the host can choose for Parley. */
export const PARLEY_TIMES = [60, 120, 180, 300, 600] as const;
/** Seconds the host can allow for each decision. 0 means no limit. */
export const TURN_TIMES = [0, 45, 90, 180] as const;

/** How long a seat waits for someone who has dropped out before the computer plays it. */
export const RETURN_MINUTES = 10;
/** How long a room is kept when nobody uses it. */
export const ROOM_HOURS = 24;

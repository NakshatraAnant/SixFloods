import { PRODUCT_NAME } from '@game/data';

export const GROUP_SIZES = ['1 to 3', '4', '5', '6', '7', '8 or more'] as const;
export type GroupSize = (typeof GROUP_SIZES)[number];

/** The longest answer each question takes. */
export const HOST_LENGTHS = { name: 80, email: 254, city: 80, note: 1000 } as const;

/** What someone who offers to host a test game tells us. */
export interface HostSignUp {
  name: string;
  email: string;
  city: string;
  groupSize: GroupSize;
  note: string;
}

/** A sign-up as it is kept: with when it was made, and the exact words that were agreed to. */
export interface StoredHost extends HostSignUp {
  id: string;
  at: string;
  consent: string;
}

/** The words beside the tick box. They are kept with every sign-up, so that it stays clear what was agreed. */
export const CONSENT_WORDS = `Keep these details, so that the people making ${PRODUCT_NAME} can write to me about testing it.`;

/** The questions of the form that can be answered wrongly, with what to say about it. */
export type HostProblems = Partial<Record<keyof HostSignUp | 'consent', string>>;

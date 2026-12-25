import { randomUUID } from 'node:crypto';
import { tidyText } from '@game/online';
import { CONSENT_WORDS, GROUP_SIZES, HOST_LENGTHS, type HostProblems, type HostSignUp, type StoredHost } from '@game/records';
import { z } from 'zod';
import type { Store } from './store.ts';

/** One line of text that must say something. */
const line = (longest: number, missing: string) =>
  z
    .string(missing)
    .transform((text) => tidyText(text, longest))
    .pipe(z.string().min(1, missing));

/** Several lines, with the invisible characters of each taken out. */
const paragraphs = (longest: number) =>
  z.string().transform((text) =>
    text
      .slice(0, longest * 2)
      .split(/\r?\n/)
      .map((each) => tidyText(each, longest))
      .join('\n')
      .trim()
      .slice(0, longest),
  );

const EMAIL_NEEDED = 'Write an email address, like name@example.com.';
const form = z.strictObject({
  name: line(HOST_LENGTHS.name, 'Write your name.'),
  email: z
    .string(EMAIL_NEEDED)
    .max(HOST_LENGTHS.email, EMAIL_NEEDED)
    .transform((text) => text.trim())
    .pipe(z.email(EMAIL_NEEDED)),
  city: line(HOST_LENGTHS.city, 'Write your city or town.'),
  groupSize: z.enum(GROUP_SIZES, 'Choose how many of you usually play.'),
  note: paragraphs(HOST_LENGTHS.note),
  consent: z.literal(true, 'Tick this box, or your details cannot be kept.'),
});

/** Reads the form, or says what is wrong with each answer. */
export function readHost(value: unknown): { host: HostSignUp } | { problems: HostProblems } {
  const result = form.safeParse(value);
  if (result.success) {
    const { consent, ...host } = result.data;
    return { host };
  }
  const problems: HostProblems = {};
  for (const issue of result.error.issues) {
    const question = issue.path[0] as keyof HostProblems | undefined;
    if (question && !problems[question]) problems[question] = issue.message;
  }
  return { problems };
}

/** Saves a sign-up. The id is only ever told to the person who signed up, so it is also their key for deleting it. */
export function keepHost(store: Store, host: HostSignUp): StoredHost {
  const kept = { id: randomUUID(), at: new Date().toISOString(), ...host, consent: CONSENT_WORDS };
  store.put<StoredHost>('hosts', kept);
  return kept;
}

/** Deletes everything kept under an address. */
export function forgetAddress(store: Store, email: string): void {
  const wanted = email.trim().toLowerCase();
  for (const host of store.all<StoredHost>('hosts')) if (host.email.toLowerCase() === wanted) store.remove('hosts', host.id);
}

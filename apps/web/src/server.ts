export interface Answer<T> {
  ok: boolean;
  status: number;
  body: T;
}

/** Asks the server something. With `body` it sends that along. Null when the server cannot be reached. */
export async function ask<T>(path: string, body?: unknown): Promise<Answer<T> | null> {
  try {
    const response = await fetch(
      path,
      body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    );
    return { ok: response.ok, status: response.status, body: (await response.json()) as T };
  } catch {
    return null;
  }
}

/** What to say when `ask` gets no usable answer. */
export const NO_ANSWER = 'The server does not answer. Check your connection and try again.';

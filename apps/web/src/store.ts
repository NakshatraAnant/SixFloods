/** Saving in the browser. Private windows and full disks can refuse, so nothing here may throw. */
export function readSaved<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function forget(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was saved, so there is nothing to forget.
  }
}

/** Everything this site has saved in the browser. */
export function forgetEverything(): void {
  try {
    localStorage.clear();
  } catch {
    // Nothing can be saved here, so there is nothing to forget.
  }
}

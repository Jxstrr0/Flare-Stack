// Saves that won't open. A save this build can't read (made by a newer
// version, or bent) is never written over: its text is put aside here first,
// and comes back by itself once a later version can open it
// (docs/SAVES.md, "A save that won't open").

const PREFIX = 'flarestack.aside.';

/** Which stored tour it was: the one being played, or a slot. */
export type AsideId = 'tour' | 'slot.1' | 'slot.2' | 'slot.3';

/** Puts a save's raw text aside. False if there was no room: the caller then leaves the original alone. */
export function putAside(id: AsideId, text: string): boolean {
  try {
    localStorage.setItem(PREFIX + id, text);
    return true;
  } catch {
    return false;
  }
}

/** A save put aside earlier, as text, or null. */
export function readAside(id: AsideId): string | null {
  try {
    return localStorage.getItem(PREFIX + id);
  } catch {
    return null;
  }
}

export function dropAside(id: AsideId): void {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // Storage is blocked: nothing was put aside either.
  }
}

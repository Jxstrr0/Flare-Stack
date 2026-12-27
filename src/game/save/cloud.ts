// Adapted from Hull-Down src/persist/cloud.ts (17 Dec 2026)
//
// Cloud backup: a copy of every save slot kept online, so the career and the
// tours survive a lost phone or a cleared browser. Off until the player
// switches it on (Kelbo, 8 December 2026: free cloud saves in every game).
//
// Server: Longlight's cloud saves Worker at saves.longlight.games (source and
// tests in Jxstrr0/Kelbo.Website, .github/worker/saves.js).
// PUT /v1/flarestack/<cloud code> with { savedAt, code }; GET the same address
// brings it back. The Worker only checks the copy looks like a Flare Stack code
// (it starts FLR1:, or DOG1: from before the rename, and uses safe letters): the game runs every slot in it
// through its own save checks (decodeSaveCode) before using it.
//
// The copy is the slots' save codes, each followed by its slot number, all
// joined with "$" (cloudCopy): "FLR1:...$1$FLR1:...$3". The same tours a
// backup file holds, in letters the Worker accepts.
//
// Two phones can share one cloud code (Restore makes them). So this phone looks
// before it sends: a copy it didn't send itself is never replaced until the
// player picks one of the two ('newer' below). Every copy also says which one it
// means to replace (`over`: the service's own time for the copy it looked at, 0
// for none), so if another arrives in between, the Worker writes nothing and
// answers 409, and this phone looks again.
//
// The cloud code: 16 letters and numbers made on this phone (about 79 bits,
// so nobody can guess one). It is the only key to the copy, so it lives in its
// own storage key on this phone only (flarestack.cloud): never in a save, a
// save code, a backup file or a request body (the Worker files copies under a
// hash). Every storage call is wrapped: private windows and full storage
// never stop the game.

import { t } from '../../data/strings';
import { startsLikeCode } from './code';
import { isSlotNo, type SlotNo } from './slots';

/**
 * True once the saves Worker takes this game's copies (Kelbo.Website's
 * saves.js lists it and Kelbo has uploaded it to Cloudflare; done 17 Dec
 * 2026 as `doghouse`, and as `flarestack`, filed under the same rows, on
 * 18 Dec 2026). False keeps the Cloud backup group off the pause card.
 */
export const CLOUD_LIVE = true;

/** The Worker's address for Flare Stack's copies, Doghouse's included (also in vite.config.ts's page policy). */
export const CLOUD_URL = 'https://saves.longlight.games/v1/flarestack/';
/** This phone's cloud settings. */
export const CLOUD_KEY = 'flarestack.cloud';

const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0, 1, I, L or O to misread
const KEEPALIVE_MAX = 60_000; // a keepalive request may carry about 64 KB at most
const MAX_TIME = 8.64e15;
const QUIET_MS = 15_000; // quiet time before a copy goes up
const RETRY_MS = 60_000;
const LOOK_MS = 4 * 60_000; // while the tour runs, a look this often
const TRIES_MAX = 8; // copies sent without an answer that are remembered
const FRESH_MS = 5 * 60_000; // a copy goes as the page closes only if a look went well this lately

// ------------------------------------------------------------ the copy

/** The slots' codes as one cloud copy: "FLR1:...$1$FLR1:...$2". */
export function cloudCopy(codes: { slot: SlotNo; code: string }[]): string {
  return codes.map(({ slot, code }) => `${code}$${slot}`).join('$');
}

/** The slot codes in a cloud copy, not yet checked (decodeSaveCode does that). */
export function readCloudCopy(text: string): { slot: SlotNo; code: string }[] {
  const parts = typeof text === 'string' ? text.split('$') : [];
  const out: { slot: SlotNo; code: string }[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const code = parts[i] as string;
    const slot = Number(parts[i + 1]);
    if (startsLikeCode(code) && isSlotNo(slot) && !out.some((o) => o.slot === slot)) out.push({ slot, code });
  }
  return out;
}

// ------------------------------------------------------------ cloud codes

export function cleanCloudCode(text: unknown): string | null {
  // Text only: String() on an object with a bent toString could throw.
  const c = (typeof text === 'string' ? text : '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  return c.length === 16 && [...c].every((ch) => ABC.includes(ch)) ? c : null;
}

/** "K7QF2MXP9WCDHT4R" -> "K7QF-2MXP-9WCD-HT4R" */
export const showCloudCode = (code: string): string => code.replace(/(.{4})(?=.)/g, '$1-');

export function newCloudCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  let out = '';
  while (out.length < 16) {
    for (const b of random(24)) if (b < 248 && out.length < 16) out += ABC[b % 31]; // 248 = 8 x 31: every letter equally likely
  }
  return out;
}

/** cyrb128: spots a change, nothing more (the Worker checks every copy on its own). */
export function fingerprint(str: string): string {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1, h2, h3, h4].map((h) => (h >>> 0).toString(16).padStart(8, '0')).join('');
}

// ------------------------------------------------------------ settings

export interface CloudState {
  code: string | null;
  on: boolean;
  /** When the last copy went up, ms. */
  last: number;
  /** Fingerprint of the last copy sent, so an unchanged copy isn't sent again. */
  fp: string;
  /** Fingerprints of copies sent with no answer yet: the page may close before one comes, and any of them may have arrived. */
  tryFp?: string[];
}

const hex = (v: unknown): string => (typeof v === 'string' ? v.replace(/[^0-9a-f]/g, '').slice(0, 32) : '');

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_TIME;

/** This phone's cloud settings from storage text; anything odd reads as "off, no code". */
export function readCloudState(raw: string | null): CloudState {
  let o: unknown;
  try {
    o = JSON.parse(raw ?? 'null');
  } catch {
    o = null;
  }
  const r = (o && typeof o === 'object' && !Array.isArray(o) ? o : {}) as Record<string, unknown>;
  const tries = [r.tryFp].flat().map(hex).filter(Boolean).slice(-TRIES_MAX); // one string before December 2026
  return {
    code: cleanCloudCode(r.code),
    on: r.on === true,
    last: num(r.last) ? r.last : 0,
    fp: hex(r.fp),
    ...(tries.length > 0 ? { tryFp: tries } : {}),
  };
}

/** "just now", "5 min ago", "3 h ago", or a date. */
export function cloudAgo(at: number, now: number): string {
  const m = Math.round((now - at) / 60000);
  if (m < 1) return t('cloud.when.now');
  if (m < 60) return t('cloud.when.min', { n: m });
  if (m < 24 * 60) return t('cloud.when.hours', { n: Math.round(m / 60) });
  return t('cloud.when.date', { date: new Date(at).toLocaleDateString('en-CA') });
}

/** When the Worker took in the copy it's answering about, by its own clock. Undefined if it didn't say (a very old copy). */
function readReceived(data: unknown): number | undefined {
  const at = (data as { receivedAt?: unknown } | null)?.receivedAt;
  return num(at) && Number.isInteger(at) ? at : undefined;
}

export interface Found {
  copy: string;
  savedAt: number;
  receivedAt?: number;
}

/** The copy in the Worker's answer, or null if there isn't one in it. */
function readFound(data: unknown): Found | null {
  const d = (data && typeof data === 'object' && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
  const receivedAt = readReceived(data);
  if (typeof d.code !== 'string' || !d.code) return null;
  return { copy: d.code, savedAt: num(d.savedAt) ? Math.min(d.savedAt, Date.now()) : Date.now(), ...(receivedAt !== undefined ? { receivedAt } : {}) };
}

export type CloudFind = ({ ok: true } & Found) | { ok: false; reason: string };

export interface CloudOptions {
  /** Every slot's code as one copy, or null when there is nothing worth keeping. */
  copy: () => Promise<string | null>;
  /** True while a tour is running: the copy waits for a pause (it goes as the page hides too). */
  busy: () => boolean;
  /** Told after every change of state, so an open pause card can redraw. */
  changed?: () => void;
  /**
   * The itch.io copy: every itch game shares one storage area, so the cloud
   * key is never read or written, nothing is ever sent, and a typed code is
   * used once to restore (docs/ITCH.md).
   */
  restoreOnly?: boolean;
}

/** One phone's cloud backup: the switch, the cloud code, and sending the copy. */
export class Cloud {
  private s: CloudState | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sending = false;
  private dirty = false;
  private force = false;
  /** When a look or a send last went well, ms. */
  private lookedAt = 0;
  /** The copy a new one may replace, as `over` says it: from the last good look or send. Undefined if the service didn't say. */
  private over: number | undefined;
  /** Counts sends going out and answered, so a look that crossed one is asked again. */
  private turns = 0;
  /** When lookAhead last tried, ms. */
  private triedAt = 0;
  /** '', 'offline', 'failed', 'big', or 'newer': the copy online isn't this phone's, and the player hasn't picked yet. */
  error: '' | 'offline' | 'failed' | 'big' | 'newer' = '';
  /** The copy online, while `error` is 'newer'. */
  there: Found | null = null;

  constructor(private readonly o: CloudOptions) {
    if (typeof window !== 'undefined' && !o.restoreOnly) {
      window.addEventListener('pagehide', () => {
        if (this.dirty) void this.send(true);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.dirty) void this.send(true);
      });
      window.addEventListener('online', () => {
        if (this.dirty) void this.send(false);
      });
    }
  }

  /** True in the itch.io copy: restore from the cloud only. */
  get restoreOnly(): boolean {
    return this.o.restoreOnly === true;
  }

  get state(): CloudState {
    if (this.o.restoreOnly) return { code: null, on: false, last: 0, fp: '' };
    return (this.s ??= this.stored());
  }

  private stored(): CloudState {
    let raw: string | null;
    try {
      raw = localStorage.getItem(CLOUD_KEY);
    } catch {
      raw = null;
    }
    return readCloudState(raw);
  }

  /** Fingerprints of the copies that may be replaced: this phone's own, sent from another tab too. */
  private known(): string[] {
    const c = this.state;
    const tab = this.stored();
    return [c, ...(tab.code === c.code ? [tab] : [])].flatMap((s) => [s.fp, ...(s.tryFp ?? [])]).filter(Boolean);
  }

  private store(): void {
    if (this.o.restoreOnly) return;
    try {
      localStorage.setItem(CLOUD_KEY, JSON.stringify(this.state));
    } catch {
      // Storage full or blocked: the switch still works for this visit.
    }
  }

  private tell(): void {
    try {
      this.o.changed?.();
    } catch {
      // A screen that can't redraw never stops a backup.
    }
  }

  /** The game just saved: a copy goes up once the tour is paused or the page hides. */
  soon(): void {
    if (!this.state.on || this.error === 'newer') return;
    this.dirty = true;
    if (this.timer === undefined) this.timer = setTimeout(() => void this.send(false), QUIET_MS);
  }

  setOn(on: boolean): void {
    if (this.o.restoreOnly) return;
    this.state.on = on;
    this.error = '';
    this.there = null;
    this.store();
    if (on) {
      this.dirty = true;
      void this.send(false);
    }
    this.tell();
  }

  /** "Back up now": send even an unchanged copy. */
  now(): void {
    if (this.o.restoreOnly || this.error === 'newer') return;
    this.force = true;
    this.dirty = true;
    void this.send(false);
  }

  /** "Keep this phone's": the copy online was seen and may go. */
  keepMine(): void {
    if (!this.there) return;
    this.state.fp = fingerprint(this.there.copy);
    this.there = null;
    this.error = '';
    this.store();
    this.now();
    this.tell();
  }

  /**
   * Looks at the copy online. True if a new one may replace it: there is none,
   * this phone sent it, or it is the copy about to go (`fp`). Otherwise the
   * player has to pick. Throws if the cloud didn't answer.
   */
  private async look(fp = ''): Promise<boolean> {
    const c = this.state;
    const turn = this.turns;
    const r = await fetch(CLOUD_URL + c.code, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status !== 404 && !r.ok) throw new Error(`cloud ${r.status}`);
    const found = r.status === 404 ? null : readFound(await r.json());
    // A copy went, or was answered, while this was on its way: it may be about the one before.
    if (turn !== this.turns && this.state === c && c.on) return this.look(fp);
    if (r.status !== 404) {
      if (!found) throw new Error('cloud: no copy in the answer');
      // Switched off, or on another cloud code, while waiting: this answer is about nothing now.
      if (this.state !== c || !c.on) return false;
      const online = fingerprint(found.copy);
      if (online !== fp && !this.known().includes(online)) {
        this.error = 'newer';
        this.there = found;
        return false;
      }
      c.fp = online; // a copy sent without an answer did arrive
    }
    if (this.state !== c) return false;
    this.over = found ? found.receivedAt : 0;
    this.lookedAt = Date.now();
    return c.on;
  }

  /** A quiet look while the tour runs, so a copy can go the moment the page closes. */
  private lookAhead(): void {
    const now = Date.now();
    if (!this.state.code || now - this.lookedAt < LOOK_MS || now - this.triedAt < RETRY_MS) return;
    this.triedAt = now;
    // With no signal, the next one tries again.
    void this.look()
      .catch(() => false)
      .then(() => {
        if (this.error === 'newer') this.tell();
      });
  }

  async send(leaving: boolean): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const c = this.state;
    if (!c.on || this.error === 'newer' || (!this.dirty && !this.force)) return;
    const busy = this.o.busy();
    if (!leaving && (this.sending || (busy && !this.force))) {
      if (!this.sending) this.lookAhead();
      this.timer = setTimeout(() => void this.send(false), QUIET_MS);
      return;
    }
    let copy: string | null;
    try {
      copy = await this.o.copy();
    } catch {
      copy = null;
    }
    if (!copy) {
      this.dirty = false;
      return;
    }
    const fp = fingerprint(copy);
    if (fp === c.fp && !this.force) {
      this.dirty = false;
      return;
    }
    // Too big to go as the page closes, or no look lately (there's no time for
    // one now): it goes next time, or in a moment if the page was only hidden.
    if (leaving && (copy.length > KEEPALIVE_MAX || (c.code && Date.now() - this.lookedAt > FRESH_MS))) {
      this.timer = setTimeout(() => void this.send(false), QUIET_MS);
      return;
    }
    const isNew = !c.code;
    if (!c.code) {
      c.code = newCloudCode();
      this.over = 0;
    }
    this.dirty = false;
    this.sending = true;
    const was = this.force;
    this.force = false;
    try {
      if (!leaving && !isNew && !(await this.look(fp))) return;
      c.tryFp = [...new Set([...this.known(), fp])].slice(-TRIES_MAX);
      this.store();
      this.turns++;
      const r = await fetch(CLOUD_URL + c.code, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ savedAt: Date.now(), code: copy, over: this.over }), // left out while undefined
        keepalive: leaving,
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      this.turns++;
      if (this.state !== c) return; // on another cloud code by now
      if (r.status === 409) {
        // Another copy got there first, and nothing was written. If it's this
        // phone's own (another tab, or one whose answer got lost), go again later.
        if (await this.look()) {
          this.dirty = true;
          this.force = was;
          clearTimeout(this.timer);
          this.timer = setTimeout(() => void this.send(false), RETRY_MS);
        }
      } else if (r.status === 413) this.error = 'big';
      else if (!r.ok) throw new Error(`cloud ${r.status}`);
      else {
        const data: unknown = await r.json().catch(() => null);
        c.last = Date.now();
        c.fp = fp;
        delete c.tryFp;
        this.over = readReceived(data);
        this.lookedAt = data ? c.last : 0; // answer cut short: look before the next one goes
        this.error = '';
        this.store();
      }
    } catch {
      this.dirty = true;
      this.force = was;
      this.error = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'failed';
      if (!leaving) this.timer = setTimeout(() => void this.send(false), RETRY_MS);
    } finally {
      this.sending = false;
      this.tell();
    }
  }

  /** Fetch the copy filed under a typed cloud code. It is someone else's data until the save checks pass. */
  async find(text: string): Promise<CloudFind> {
    const code = cleanCloudCode(text);
    if (!code) return { ok: false, reason: t('cloud.badCode') };
    try {
      const r = await fetch(CLOUD_URL + code, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (r.status === 404) return { ok: false, reason: t('cloud.notFound') };
      if (!r.ok) throw new Error(`cloud ${r.status}`);
      const found = readFound(await r.json());
      return found ? { ok: true, ...found } : { ok: false, reason: t('cloud.unreadable') };
    } catch {
      return { ok: false, reason: t(typeof navigator !== 'undefined' && navigator.onLine === false ? 'cloud.findOffline' : 'cloud.noAnswer') };
    }
  }

  /** After a cloud copy has been checked and restored: this phone backs up to that code from now on. */
  adopt(text: string, savedAt: number, copy: string, receivedAt?: number): void {
    const code = cleanCloudCode(text);
    if (!code || this.o.restoreOnly) return;
    // The slots on this phone are now the copy in the cloud: nothing to send until they change.
    this.s = { code, on: true, last: savedAt, fp: fingerprint(copy) };
    this.dirty = false;
    this.error = '';
    this.there = null;
    this.over = receivedAt;
    this.lookedAt = Date.now();
    this.store();
    this.tell();
  }

  /** The line under the heading: off, on, backed up when, or what went wrong. */
  status(now: number): string {
    if (this.o.restoreOnly) return t('cloud.status.restoreOnly');
    const c = this.state;
    if (!c.on) return t(c.code ? 'cloud.status.offWithCode' : 'cloud.status.off');
    if (this.error === 'offline') return t('cloud.status.offline');
    if (this.error === 'big') return t('cloud.status.big');
    if (this.error === 'newer') return t('cloud.status.newer');
    if (this.error) return t('cloud.status.failed');
    return c.last ? t('cloud.status.done', { when: cloudAgo(c.last, now) }) : t('cloud.status.soon');
  }
}

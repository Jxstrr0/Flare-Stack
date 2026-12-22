// The daily tour's leaderboard (docs/DAILY.md): this phone's side of
// Longlight's scores Worker (Kelbo.Website, .github/worker/scores.js).
//
// Nothing is sent until the player joins by typing a name. From then on each
// day's first finish goes up by itself: the score, whether assists were on
// and the name, under a random key made on this phone. A run finished offline
// goes up later, as long as its day is still today or yesterday. Leaving
// deletes every score the player sent, and the key.
//
// The server decides what counts: it keeps the first score of the day and
// checks the name for rude words. The itch.io copy has no leaderboard, because
// every itch game shares one storage area, where the key could be read.

import { dailyDate, dayBefore, loadRecord, resultFor, type DailyDate, type DailyRecord } from './daily';
import { ON_ITCH } from './onItch';
import { newCloudCode, cleanCloudCode } from './save/cloud';

/** The Worker's address for Flare Stack's boards (also in vite.config.ts's page policy). */
export const BOARD_URL = 'https://scores.longlight.games/v1/flarestack/';
export const BOARD_KEY = 'flarestack.board.v1';
export const NAME_MAX = 12;
/** More rows than the server ever sends (10): a broken answer can't fill the screen. */
const ROWS_MAX = 50;
const FRESH_MS = 60_000; // the server reads a board about once a minute too
const WAIT_MS = 8000;

export interface BoardRow {
  rank: number;
  /** '' for a player whose name was taken down. */
  name: string;
  score: number;
  assisted: boolean;
}

export interface DayBoard {
  players: number;
  rows: BoardRow[];
  /** Where this player's score stands, or null without one. */
  place: number | null;
}

/** What this phone keeps: no key until the player joins. */
export interface BoardState {
  key: string | null;
  name: string;
  /** Days whose score is up (or too old to send). */
  sent: DailyDate[];
}

export type Trouble = '' | 'offline' | 'failed' | 'name';

export function readBoardState(raw: string | null): BoardState {
  let o: unknown;
  try {
    o = JSON.parse(raw ?? 'null');
  } catch {
    o = null;
  }
  const r = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  const key = cleanCloudCode(r.key);
  const name = typeof r.name === 'string' ? r.name.slice(0, NAME_MAX) : '';
  if (!key || !name) return { key: null, name: '', sent: [] };
  return { key, name, sent: Array.isArray(r.sent) ? r.sent.filter((d): d is DailyDate => typeof d === 'string').slice(-3) : [] };
}

const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

/** A board from the server, or null if it isn't one. */
export function readDayBoard(data: unknown): DayBoard | null {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (!whole(d.players) || !Array.isArray(d.rows)) return null;
  const rows: BoardRow[] = [];
  for (const x of (d.rows as Record<string, unknown>[]).slice(0, ROWS_MAX)) {
    if (!x || !whole(x.rank) || !whole(x.score) || typeof x.name !== 'string') return null;
    rows.push({ rank: x.rank, name: x.name.slice(0, NAME_MAX), score: x.score, assisted: x.assisted === true });
  }
  return { players: d.players, rows, place: whole(d.place) ? d.place : null };
}

/** What the class needs from the page, so the tests can stand in for it. */
export interface BoardWorld {
  /** False in the itch.io copy: no key is read there and nothing is sent. */
  allowed: boolean;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  now: () => Date;
  record: () => DailyRecord;
  online: () => boolean;
}

const PAGE: BoardWorld = {
  allowed: !ON_ITCH,
  fetch: (url, init) => fetch(url, init),
  storage: () => localStorage,
  now: () => new Date(),
  record: loadRecord,
  online: () => typeof navigator === 'undefined' || navigator.onLine !== false,
};

export class Board {
  private state: BoardState | null = null;
  private readonly boards = new Map<DailyDate, { at: number; board: DayBoard }>();
  private readonly loading = new Map<DailyDate, Promise<void>>();
  private readonly listeners = new Map<string, () => void>();
  private sending: Promise<void> | null = null;
  /** Why the last board didn't load; '' when it did. */
  trouble: Trouble = '';
  /** The server turned the name down when a score went up (its word list can grow): it needs changing. */
  refused = false;

  constructor(private readonly world: BoardWorld = PAGE) {}

  /** Whether this copy of the game has a leaderboard at all. */
  get available(): boolean {
    return this.world.allowed;
  }

  /** At the start of a visit: sends a score finished offline, now and whenever the connection comes back. */
  start(): void {
    if (!this.available) return;
    void this.send();
    window.addEventListener('online', () => void this.send());
  }

  private get kept(): BoardState {
    if (!this.state) {
      let raw: string | null = null;
      try {
        if (this.available) raw = this.world.storage().getItem(BOARD_KEY);
      } catch {
        // Storage blocked: not joined, as far as this visit knows.
      }
      this.state = readBoardState(raw);
    }
    return this.state;
  }

  private keep(next: BoardState): void {
    this.state = next;
    try {
      if (next.key) this.world.storage().setItem(BOARD_KEY, JSON.stringify(next));
      else this.world.storage().removeItem(BOARD_KEY);
    } catch {
      // Storage full or blocked: it lasts this visit.
    }
  }

  get joined(): boolean {
    return this.kept.key !== null;
  }

  get name(): string {
    return this.kept.name;
  }

  today(): DailyDate {
    return dailyDate(this.world.now());
  }

  /** The board as last seen, or null before it has loaded. */
  seen(date: DailyDate): DayBoard | null {
    return this.boards.get(date)?.board ?? null;
  }

  /** True while a finished day's score hasn't reached the board yet. */
  waiting(date: DailyDate): boolean {
    return this.joined && this.pending().some((r) => r.date === date);
  }

  /** Calls fn after every change. One listener per place: a rebuilt screen's takes over from the old one's. */
  listen(place: 'page' | 'report', fn: () => void): void {
    this.listeners.set(place, fn);
  }

  private tell(): void {
    for (const fn of this.listeners.values()) fn();
  }

  /** One call to the server: its status (0 when it didn't answer) and what went wrong, if anything. */
  private async call(path: string, body?: object): Promise<{ status: number; data: unknown; trouble: Trouble }> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), WAIT_MS);
    try {
      const r = await this.world.fetch(BOARD_URL + path, {
        ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: stop.signal,
      });
      return { status: r.status, data: r.ok ? await r.json() : null, trouble: r.ok ? '' : r.status === 422 ? 'name' : 'failed' };
    } catch {
      return { status: 0, data: null, trouble: this.world.online() ? 'failed' : 'offline' };
    } finally {
      clearTimeout(timer);
    }
  }

  private take(date: DailyDate, data: unknown): boolean {
    const board = readDayBoard(data);
    if (board) this.boards.set(date, { at: this.world.now().getTime(), board });
    return board !== null;
  }

  /** Sends anything waiting, then brings a day's board up to date. In that order: the server can only place a score it has. */
  async refresh(date: DailyDate): Promise<void> {
    if (!this.available) return;
    await this.send();
    if (!this.loading.has(date)) this.loading.set(date, this.load(date).finally(() => this.loading.delete(date)));
    await this.loading.get(date);
  }

  /** Fetches a day's board unless it was read in the last minute. Asking sends this player's score, once it is on the board, and nothing else. */
  private async load(date: DailyDate): Promise<void> {
    const had = this.boards.get(date);
    if (had && this.world.now().getTime() - had.at < FRESH_MS) return;
    const mine = this.kept.sent.includes(date) ? resultFor(this.world.record(), date) : null;
    const r = await this.call(date + (mine ? `?score=${mine.score}` : ''));
    this.trouble = r.trouble || (this.take(date, r.data) ? '' : 'failed');
    this.tell();
  }

  /** Finished days, still open, that this player's board hasn't got yet. */
  private pending(): DailyRecord['results'] {
    const today = this.today();
    const open = [dayBefore(today), today];
    return this.world.record().results.filter((r) => open.includes(r.date) && !this.kept.sent.includes(r.date));
  }

  /** Sends any score still waiting. Safe to call at any time; one run at a time. */
  send(): Promise<void> {
    this.sending ??= this.sendAll().finally(() => {
      this.sending = null;
    });
    return this.sending;
  }

  private async sendAll(): Promise<void> {
    const { key, name } = this.kept;
    if (!key) return;
    const waiting = this.pending();
    if (waiting.length === 0) return;
    for (const { date, score, assisted } of waiting) {
      const r = await this.call(date, { key, name, score, assisted });
      // Left, or changed name, while the call was out: that call sorts it out.
      if (this.kept.key !== key) return;
      this.refused = r.trouble === 'name';
      if (r.status === 200) this.take(date, r.data);
      // 410: the server says that day is over, so there's nothing left to send. Anything else is tried again later.
      else if (r.status !== 410) break;
      this.keep({ ...this.kept, sent: [...this.kept.sent, date].slice(-3) });
    }
    this.tell();
  }

  /** Joins under a name, or changes it. Says what went wrong, or '' when the server took it. */
  async join(typed: string): Promise<Trouble> {
    const r = await this.call('name', { name: typed });
    if (r.trouble) return r.trouble;
    const name = (r.data as { name?: unknown } | null)?.name;
    if (typeof name !== 'string') return 'failed';
    // A score already up is sent again: the server keeps the score and takes the new name.
    await this.sending;
    this.keep({ key: this.kept.key ?? newCloudCode(), name: name.slice(0, NAME_MAX), sent: [] });
    this.boards.clear();
    this.refused = false;
    await this.send();
    this.tell();
    return '';
  }

  /** Leaves: the server deletes this player's scores, then the key goes. Says what went wrong, or ''. */
  async leave(): Promise<Trouble> {
    const { key } = this.kept;
    if (!key) return '';
    await this.sending;
    const r = await this.call('forget', { key });
    if (r.trouble) return r.trouble;
    this.keep({ key: null, name: '', sent: [] });
    this.boards.clear();
    this.tell();
    return '';
  }
}

/** This page's leaderboard. */
export const board = new Board();

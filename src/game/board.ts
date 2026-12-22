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

import { dailyDate, loadRecord, type DailyDate, type DailyRecord } from './daily';
import { newCloudCode, cleanCloudCode } from './save/cloud';

/** The Worker's address for Flare Stack's boards (also in vite.config.ts's page policy). */
export const BOARD_URL = 'https://scores.longlight.games/v1/flarestack/';
export const BOARD_KEY = 'flarestack.board.v1';
export const NAME_MAX = 12;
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
  for (const x of d.rows as Record<string, unknown>[]) {
    if (!x || !whole(x.rank) || !whole(x.score) || typeof x.name !== 'string') return null;
    rows.push({ rank: x.rank, name: x.name.slice(0, NAME_MAX), score: x.score, assisted: x.assisted === true });
  }
  return { players: d.players, rows, place: whole(d.place) ? d.place : null };
}

/** The day before a daily date. */
export function dayBefore(date: DailyDate): DailyDate {
  return new Date(Date.parse(`${date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** What the class needs from the page, so the tests can stand in for it. */
export interface BoardWorld {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  now: () => Date;
  record: () => DailyRecord;
  online: () => boolean;
}

const PAGE: BoardWorld = {
  fetch: (url, init) => fetch(url, init),
  storage: () => localStorage,
  now: () => new Date(),
  record: loadRecord,
  online: () => typeof navigator === 'undefined' || navigator.onLine !== false,
};

export class Board {
  private state: BoardState | null = null;
  private readonly boards = new Map<DailyDate, { at: number; board: DayBoard }>();
  private readonly listeners = new Map<() => void, Node>();
  private sending: Promise<void> | null = null;
  /** Why the last call didn't work; '' when it did. */
  trouble: Trouble = '';

  constructor(private readonly world: BoardWorld = PAGE) {}

  private get kept(): BoardState {
    if (!this.state) {
      let raw: string | null = null;
      try {
        raw = this.world.storage().getItem(BOARD_KEY);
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

  /** Calls fn after every change, for as long as `node` is on the page. */
  listen(node: Node, fn: () => void): void {
    this.listeners.set(fn, node);
  }

  private tell(): void {
    for (const [fn, node] of this.listeners) {
      if (node.isConnected) fn();
      else this.listeners.delete(fn);
    }
  }

  /** One call to the server. Sets `trouble`; null when there's no usable answer. */
  private async call(path: string, body?: object): Promise<{ status: number; data: unknown } | null> {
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
      this.trouble = r.ok ? '' : r.status === 422 ? 'name' : 'failed';
      return { status: r.status, data: r.ok ? await r.json() : null };
    } catch {
      this.trouble = this.world.online() ? 'failed' : 'offline';
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private take(date: DailyDate, data: unknown): void {
    const board = readDayBoard(data);
    if (board) this.boards.set(date, { at: this.world.now().getTime(), board });
    else this.trouble = 'failed';
  }

  /** Fetches a day's board unless it was read in the last minute. Asking sends this player's score, once it is on the board, and nothing else. */
  async load(date: DailyDate): Promise<void> {
    const had = this.boards.get(date);
    if (had && this.world.now().getTime() - had.at < FRESH_MS) return;
    const mine = this.kept.sent.includes(date) ? this.world.record().results.find((r) => r.date === date) : undefined;
    const r = await this.call(date + (mine ? `?score=${mine.score}` : ''));
    if (r?.status === 200) this.take(date, r.data);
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
      if (!r) break;
      if (r.status === 200) this.take(date, r.data);
      // 410: the server says that day is over, so there's nothing left to send.
      else if (r.status === 410) this.trouble = '';
      else break;
      this.keep({ ...this.kept, sent: [...this.kept.sent, date].slice(-3) });
    }
    this.tell();
  }

  /** Joins under a name, or changes it. False (see `trouble`) if the server didn't take it. */
  async join(typed: string): Promise<boolean> {
    const r = await this.call('name', { name: typed });
    const name = r?.status === 200 ? (r.data as { name?: unknown } | null)?.name : null;
    if (typeof name !== 'string') {
      this.tell();
      return false;
    }
    // A score already up is sent again: the server keeps the score and takes the new name.
    await this.sending;
    this.keep({ key: this.kept.key ?? newCloudCode(), name, sent: [] });
    this.boards.clear();
    await this.send();
    this.tell();
    return true;
  }

  /** Leaves: the server deletes this player's scores, then the key goes. False if it couldn't. */
  async leave(): Promise<boolean> {
    const { key } = this.kept;
    if (!key) return true;
    await this.sending;
    const r = await this.call('forget', { key });
    const gone = r?.status === 200;
    if (gone) {
      this.keep({ key: null, name: '', sent: [] });
      this.boards.clear();
    }
    this.tell();
    return gone;
  }
}

/** This page's leaderboard. */
export const board = new Board();

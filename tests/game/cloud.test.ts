// Cloud backup (src/game/save/cloud.ts): the copy's shape, cloud codes, and
// what goes over the wire.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLOUD_KEY,
  CLOUD_URL,
  Cloud,
  cleanCloudCode,
  cloudCopy,
  fingerprint,
  newCloudCode,
  readCloudCopy,
  readCloudState,
  showCloudCode,
} from '../../src/game/save/cloud';

describe('the cloud copy', () => {
  it('round-trips every slot and only uses letters the Worker accepts', () => {
    const codes = [
      { slot: 1 as const, code: 'FLR1:abc-_09.abcdefg' },
      { slot: 3 as const, code: 'FLR1:xyz.1234567' },
    ];
    const copy = cloudCopy(codes);
    expect(copy.startsWith('FLR1:')).toBe(true);
    expect(/^[A-Za-z0-9+/=_.:$-]+$/.test(copy)).toBe(true); // the saves Worker's BACKUP_CHARS
    expect(readCloudCopy(copy)).toEqual(codes);
  });

  it('ignores anything that is not a slot code', () => {
    expect(readCloudCopy('DOG1:a.b$9$junk$1$DOG1:c.d$2$DOG1:e.f$2')).toEqual([{ slot: 2, code: 'DOG1:c.d' }]);
    expect(readCloudCopy('')).toEqual([]);
  });

  it('reads a copy made while the game was called Doghouse, old and new codes mixed', () => {
    expect(readCloudCopy('DOG1:a.b$1$FLR1:c.d$3')).toEqual([
      { slot: 1, code: 'DOG1:a.b' },
      { slot: 3, code: 'FLR1:c.d' },
    ]);
  });
});

describe('cloud codes', () => {
  it('are 16 unmistakable letters and numbers, shown in fours', () => {
    const code = newCloudCode();
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{16}$/);
    expect(cleanCloudCode(showCloudCode(code).toLowerCase())).toBe(code);
    expect(cleanCloudCode('K7QF-2MXP-9WCD-HT4')).toBeNull();
    expect(cleanCloudCode({ toString: () => 'x' })).toBeNull();
  });

  it('read back as off when the stored settings are odd', () => {
    expect(readCloudState('{nope')).toEqual({ code: null, on: false, last: 0, fp: '' });
    expect(readCloudState('[1]').on).toBe(false);
  });
});

describe('sending', () => {
  const stored = new Map<string, string>();
  beforeEach(() => {
    stored.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => void stored.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends nothing while off, then the copy under a new code, never the code in the body', async () => {
    const fetch = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const cloud = new Cloud({ copy: async () => 'DOG1:a.b$1', busy: () => false });
    cloud.soon();
    await cloud.send(false);
    expect(fetch).not.toHaveBeenCalled();
    cloud.setOn(true);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    const code = cloud.state.code as string;
    expect(url).toBe(CLOUD_URL + code);
    expect(init.method).toBe('PUT');
    expect(init.credentials).toBe('omit');
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['code', 'over', 'savedAt']);
    expect(body.over).toBe(0); // a code just made: there is nothing to replace
    expect(body.code).toBe('DOG1:a.b$1');
    expect(String(init.body)).not.toContain(code);
    await vi.waitFor(() => expect(JSON.parse(stored.get(CLOUD_KEY) as string).last).toBeGreaterThan(0));
    // The same copy again is not sent.
    cloud.soon();
    await cloud.send(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('waits while the tour runs', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    let running = true;
    const cloud = new Cloud({ copy: async () => 'DOG1:a.b$1', busy: () => running });
    stored.set(CLOUD_KEY, JSON.stringify({ on: true }));
    cloud.soon();
    await cloud.send(false);
    expect(fetch).not.toHaveBeenCalled();
    running = false;
    await cloud.send(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('finds a copy by typed code and says why when it cannot', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'DOG1:a.b$2', savedAt: 5 }), { status: 200 })));
    const cloud = new Cloud({ copy: async () => null, busy: () => false });
    expect(await cloud.find('k7qf 2mxp 9wcd ht4r')).toEqual({ ok: true, copy: 'DOG1:a.b$2', savedAt: 5 });
    expect((await cloud.find('short')).ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    expect(await cloud.find('K7QF2MXP9WCDHT4R')).toMatchObject({ ok: false });
  });

  it('on itch.io restores only: never reads or writes the cloud key and never sends', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ code: 'FLR1:a.b$1', savedAt: 5 }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const planted = JSON.stringify({ code: 'K7QF2MXP9WCDHT4R', on: true });
    stored.set(CLOUD_KEY, planted);
    const cloud = new Cloud({ copy: async () => 'FLR1:a.b$1', busy: () => false, restoreOnly: true });
    expect(cloud.state).toEqual({ code: null, on: false, last: 0, fp: '' });
    cloud.setOn(true);
    cloud.now();
    cloud.soon();
    await cloud.send(true);
    expect(fetch).not.toHaveBeenCalled();
    // A typed code still finds a copy, once.
    expect((await cloud.find('K7QF2MXP9WCDHT4R')).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    cloud.adopt('K7QF2MXP9WCDHT4R', 5, 'FLR1:a.b$1');
    expect(stored.get(CLOUD_KEY)).toBe(planted);
    expect(cloud.status(Date.now())).toContain('itch');
  });
});

describe('two phones on one cloud code', () => {
  const CODE = 'K7QF2MXP9WCDHT4R';
  /** The copy online, and what was asked of it. */
  let online: { code: string; savedAt: number } | null = null;
  let asked: string[] = [];
  let answers = true;
  /** The storage of the phone in hand. */
  let phone = new Map<string, string>();

  beforeEach(() => {
    online = null;
    asked = [];
    answers = true;
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 12) });
    vi.stubGlobal('localStorage', { getItem: (k: string) => phone.get(k) ?? null, setItem: (k: string, v: string) => void phone.set(k, v) });
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      asked.push(init?.method ?? 'GET');
      if (!answers) throw new Error('no signal');
      if (init?.method === 'PUT') {
        online = JSON.parse(String(init.body)) as typeof online;
        return new Response('{}', { status: 200 });
      }
      return online ? new Response(JSON.stringify(online), { status: 200 }) : new Response('{}', { status: 404 });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** Opens the game on a phone that holds `tour`. */
  const open = (storage: Map<string, string>, tour: string, busy = false): Cloud => {
    phone = storage;
    return new Cloud({ copy: async () => `FLR1:${tour}.a$1`, busy: () => busy });
  };
  const onCode = (last: string): Map<string, string> => {
    const storage = new Map<string, string>();
    phone = storage;
    new Cloud({ copy: async () => null, busy: () => false }).adopt(CODE, 1, `FLR1:${last}.a$1`);
    return storage;
  };
  const wentUp = (): string | undefined => online?.code;

  it('never replaces a copy this phone did not send, and says so', async () => {
    const old = onCode('one');
    online = { code: 'FLR1:six.a$1', savedAt: 5 };
    const cloud = open(old, 'two');
    cloud.soon();
    await cloud.send(false);
    expect(wentUp()).toBe('FLR1:six.a$1');
    expect(asked).toEqual(['GET']);
    expect(cloud.error).toBe('newer');
    expect(cloud.there?.copy).toBe('FLR1:six.a$1');
    expect(cloud.status(Date.now())).toContain('until you pick');
    // Nothing sends it later either: not a pause, Back up now, or the page closing.
    cloud.soon();
    cloud.now();
    await cloud.send(true);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(asked).toEqual(['GET']);
  });

  it('sends as before when the copy online is its own, or there is none', async () => {
    const mine = onCode('one');
    online = { code: 'FLR1:one.a$1', savedAt: 5 };
    const cloud = open(mine, 'two');
    cloud.soon();
    await cloud.send(false);
    expect(wentUp()).toBe('FLR1:two.a$1');
    online = null;
    cloud.now();
    await vi.advanceTimersByTimeAsync(0);
    expect(wentUp()).toBe('FLR1:two.a$1');
    expect(cloud.error).toBe('');
  });

  it('knows a copy that went as the page closed, though no answer came', async () => {
    const mine = onCode('one');
    online = { code: 'FLR1:one.a$1', savedAt: 5 };
    // It reaches the cloud, and the page is gone before the answer.
    const cloud = open(mine, 'two', true);
    cloud.soon();
    await cloud.send(false); // playing: the quiet look
    await vi.advanceTimersByTimeAsync(0);
    const put = globalThis.fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      void put(url, init);
      return new Promise(() => {});
    });
    void cloud.send(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(wentUp()).toBe('FLR1:two.a$1');
    vi.stubGlobal('fetch', put);
    const next = open(mine, 'three');
    next.soon();
    await next.send(false);
    expect(next.error).toBe('');
    expect(wentUp()).toBe('FLR1:three.a$1');
    expect(readCloudState(mine.get(CLOUD_KEY)!).tryFp).toBeUndefined();
  });

  it('sends as the page closes only when a look went well lately', async () => {
    const old = onCode('one');
    online = { code: 'FLR1:six.a$1', savedAt: 5 };
    const cloud = open(old, 'two', true);
    cloud.soon();
    await cloud.send(true);
    expect(asked).toEqual([]);
    // Playing, the quiet look finds the other phone's copy first.
    await vi.advanceTimersByTimeAsync(20_000);
    expect(cloud.error).toBe('newer');
    await cloud.send(true);
    expect(wentUp()).toBe('FLR1:six.a$1');
  });

  it('takes no answer as a failed backup, never as a yes', async () => {
    const old = onCode('one');
    online = { code: 'FLR1:six.a$1', savedAt: 5 };
    answers = false;
    const cloud = open(old, 'two');
    cloud.soon();
    await cloud.send(false);
    expect(cloud.error).toBe('failed');
    expect(asked).toEqual(['GET']);
    answers = true;
    await vi.advanceTimersByTimeAsync(61_000);
    expect(cloud.error).toBe('newer');
  });

  it('keeps this phone\u2019s when the player says so, unless yet another copy came', async () => {
    const old = onCode('one');
    online = { code: 'FLR1:six.a$1', savedAt: 5 };
    const cloud = open(old, 'two');
    cloud.soon();
    await cloud.send(false);
    online = { code: 'FLR1:seven.a$1', savedAt: 6 };
    cloud.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(cloud.there?.copy).toBe('FLR1:seven.a$1');
    cloud.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(wentUp()).toBe('FLR1:two.a$1');
    expect(cloud.error).toBe('');
  });

  it('is settled by restoring the copy', async () => {
    const old = onCode('one');
    online = { code: 'FLR1:six.a$1', savedAt: 5 };
    const cloud = open(old, 'two');
    cloud.soon();
    await cloud.send(false);
    cloud.adopt(CODE, 5, 'FLR1:six.a$1');
    expect(cloud.error).toBe('');
    expect(cloud.there).toBeNull();
  });
});

describe('two copies in the same moment', () => {
  const CODE = 'K7QF2MXP9WCDHT4R';
  const URL_ = CLOUD_URL + CODE;
  /** What the saves Worker holds under CODE, answering as Kelbo.Website's saves.js does. */
  let row: { code: string; savedAt: number; receivedAt?: number } | null = null;
  let asked: string[] = [];
  let overs: unknown[] = [];
  /** Runs once, between a request leaving the phone and the Worker reading it. */
  let before: Record<string, (() => void | Promise<void>) | undefined> = {};
  /** 'lost': the Worker does the work and the answer never comes. 'down': nothing gets there. */
  let line: 'ok' | 'lost' | 'down' = 'ok';
  let phone = new Map<string, string>();

  const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });
  function service(method: string, body: { code: string; savedAt: number; over?: number } | null): Response {
    if (!body || method === 'GET') return row ? json(row) : json({ error: 'no save for this code' }, 404);
    if (row?.code === body.code) return json({ ok: true, savedAt: body.savedAt, receivedAt: row.receivedAt, unchanged: true });
    if (body.over !== undefined && body.over !== (row?.receivedAt ?? 0)) return json({ error: 'another copy is there', receivedAt: row?.receivedAt ?? 0 }, 409);
    row = { savedAt: body.savedAt, receivedAt: Date.now(), code: body.code };
    return json({ ok: true, savedAt: body.savedAt, receivedAt: row.receivedAt });
  }
  /** The other phone's copy lands. */
  const lands = (tour: string): void => {
    vi.setSystemTime(Date.now() + 5);
    row = { code: `FLR1:${tour}.a$1`, savedAt: 5, receivedAt: Date.now() };
    vi.setSystemTime(Date.now() + 5);
  };

  beforeEach(() => {
    row = null;
    asked = [];
    overs = [];
    before = {};
    line = 'ok';
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 12) });
    vi.stubGlobal('localStorage', { getItem: (k: string) => phone.get(k) ?? null, setItem: (k: string, v: string) => void phone.set(k, v) });
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(String(init.body)) as { code: string; savedAt: number; over?: number }) : null;
      const how = line;
      asked.push(method);
      if (body) overs.push(body.over);
      if (how === 'down') throw new Error('no signal');
      const first = before[method];
      delete before[method];
      await first?.();
      vi.setSystemTime(Date.now() + 5);
      const answer = url === URL_ ? service(method, body) : json({}, 404);
      if (how === 'lost') throw new Error('the answer never came');
      return answer;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** The game open on this phone; `tour.now` is what it holds, `tour.busy` whether it's being played. */
  const open = (now: string, busy = false): { cloud: Cloud; tour: { now: string; busy: boolean } } => {
    const tour = { now, busy };
    return { tour, cloud: new Cloud({ copy: async () => `FLR1:${tour.now}.a$1`, busy: () => tour.busy }) };
  };
  /** A phone whose last copy, 'one', is the one online. */
  const onePhone = (): void => {
    phone = new Map([[CLOUD_KEY, JSON.stringify({ code: CODE, on: true, last: 1, fp: fingerprint('FLR1:one.a$1') })]]);
    lands('one');
  };
  const save = async (cloud: Cloud): Promise<void> => {
    cloud.soon();
    await cloud.send(false);
  };

  it('never replaces a copy that landed after the look, then asks as always', async () => {
    onePhone();
    const seen = row?.receivedAt;
    const { cloud } = open('two');
    before.PUT = () => lands('six');
    await save(cloud);
    expect(row?.code).toBe('FLR1:six.a$1');
    expect(overs).toEqual([seen]);
    expect(asked).toEqual(['GET', 'PUT', 'GET']);
    expect(cloud.error).toBe('newer');
    expect(cloud.there?.copy).toBe('FLR1:six.a$1');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(asked).toHaveLength(3);
  });

  it('keeps this phone\u2019s over the copy that was shown, not one that came after', async () => {
    onePhone();
    lands('six');
    const { cloud } = open('two');
    await save(cloud);
    expect(cloud.there?.copy).toBe('FLR1:six.a$1');
    before.PUT = () => lands('seven');
    cloud.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(row?.code).toBe('FLR1:seven.a$1');
    expect(cloud.there?.copy).toBe('FLR1:seven.a$1');
    cloud.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(row?.code).toBe('FLR1:two.a$1');
    expect(cloud.error).toBe('');
  });

  it('sends as the page closes only over the copy it last saw, with no look first', async () => {
    onePhone();
    const { cloud, tour } = open('two');
    await save(cloud);
    tour.now = 'three';
    cloud.soon();
    await cloud.send(true);
    expect(row?.code).toBe('FLR1:three.a$1');
    expect(asked).toEqual(['GET', 'PUT', 'PUT']);
    lands('six');
    tour.now = 'four';
    cloud.soon();
    await cloud.send(true);
    expect(row?.code).toBe('FLR1:six.a$1');
    expect(cloud.error).toBe('newer');
  });

  it('never takes its own copies for another phone\u2019s, however many answers got lost', async () => {
    onePhone();
    const { cloud, tour } = open('two', true);
    cloud.soon();
    await cloud.send(false); // playing: the quiet look
    await vi.advanceTimersByTimeAsync(0);
    line = 'lost';
    await cloud.send(true);
    expect(row?.code).toBe('FLR1:two.a$1');
    // Back for a moment, then away again: 'two' is there, so 'three' is refused, and that answer is lost too.
    tour.now = 'three';
    cloud.soon();
    await cloud.send(true);
    expect(row?.code).toBe('FLR1:two.a$1');
    line = 'ok';
    const next = open('four').cloud;
    await save(next);
    expect(next.error).toBe('');
    expect(row?.code).toBe('FLR1:four.a$1');
  });

  it('settles quietly when its own copy from the last visit lands late', async () => {
    onePhone();
    const old = phone.get(CLOUD_KEY) as string;
    // The last version kept one fingerprint, as plain text.
    phone.set(CLOUD_KEY, JSON.stringify({ ...JSON.parse(old), tryFp: fingerprint('FLR1:two.a$1') }));
    const { cloud } = open('three');
    before.PUT = () => lands('two');
    await save(cloud);
    expect(cloud.error).toBe('');
    expect(asked).toEqual(['GET', 'PUT', 'GET']);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(row?.code).toBe('FLR1:three.a$1');
    expect(asked).toEqual(['GET', 'PUT', 'GET', 'GET', 'PUT']); // once more, not in a loop
    expect(cloud.error).toBe('');
  });

  it('knows a copy sent from another tab of this phone', async () => {
    onePhone();
    const a = open('two').cloud;
    const b = open('three').cloud;
    expect([a.state.on, b.state.on]).toEqual([true, true]); // both have read their settings
    before.PUT = () => save(b);
    await save(a);
    expect(a.error).toBe('');
    expect(b.error).toBe('');
    expect(row?.code).toBe('FLR1:three.a$1');
    await vi.advanceTimersByTimeAsync(61_000);
    expect(row?.code).toBe('FLR1:two.a$1');
    await save(b); // unchanged, so nothing goes
    expect(b.error).toBe('');
  });

  it('asks again when a look and a closing send cross', async () => {
    onePhone();
    const { cloud, tour } = open('two');
    await save(cloud);
    tour.busy = true;
    tour.now = 'three';
    await vi.advanceTimersByTimeAsync(4.5 * 60_000);
    // The look's answer is about 'two', but comes after 'three' went up and was answered.
    const real = globalThis.fetch;
    let answer = (): void => {};
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const r = await real(url, init);
      if (!init?.method) await new Promise<void>((done) => (answer = done));
      return r;
    });
    await save(cloud);
    await vi.advanceTimersByTimeAsync(0);
    vi.stubGlobal('fetch', real);
    await cloud.send(true);
    expect(row?.code).toBe('FLR1:three.a$1');
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(cloud.error).toBe('');
  });

  it('sends without `over`, as before, when the service doesn\u2019t say when a copy came', async () => {
    onePhone();
    row = { code: 'FLR1:one.a$1', savedAt: 5 };
    const { cloud } = open('two');
    await save(cloud);
    expect(overs).toEqual([undefined]);
    expect(row?.code).toBe('FLR1:two.a$1');
  });

  it('after a restore replaces only the copy that was restored', async () => {
    phone = new Map();
    lands('six');
    const { cloud, tour } = open('six');
    const found = await cloud.find(CODE);
    if (!found.ok) throw new Error(found.reason);
    cloud.adopt(CODE, found.savedAt, found.copy, found.receivedAt);
    lands('seven');
    tour.now = 'eight';
    cloud.soon();
    await cloud.send(true);
    expect(row?.code).toBe('FLR1:seven.a$1');
    expect(cloud.error).toBe('newer');
  });

  it('tries again when there was no signal, and stays quiet once switched off', async () => {
    onePhone();
    line = 'down';
    const { cloud } = open('two');
    await save(cloud);
    expect(cloud.error).toBe('failed');
    line = 'ok';
    await vi.advanceTimersByTimeAsync(61_000);
    expect(row?.code).toBe('FLR1:two.a$1');
    expect(cloud.error).toBe('');
    // Switched off while a copy is on its way to a refusal: no message, nothing more sent.
    const off = open('three').cloud;
    before.PUT = () => {
      lands('six');
      off.setOn(false);
    };
    await save(off);
    const n = asked.length;
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(off.error).toBe('');
    expect(asked).toHaveLength(n);
    expect(row?.code).toBe('FLR1:six.a$1');
  });
});

import { describe, expect, it } from 'vitest';
import { Board, BOARD_KEY, BOARD_URL, readBoardState, readDayBoard, type BoardWorld } from '../../src/game/board';
import { dayBefore, type DailyRecord } from '../../src/game/daily';

const TODAY = '2026-12-22';
const YESTERDAY = '2026-12-21';

/** A pretend phone and a pretend server that keeps the first score of each day. */
function setUp(results: { date: string; score: number; assisted?: boolean }[] = [], allowed = true) {
  const kept = new Map<string, string>();
  const calls: { path: string; body: Record<string, unknown> | null }[] = [];
  const scores = new Map<string, { name: string; score: number }>();
  const world = {
    allowed,
    online: true,
    status: 200,
    now: new Date('2026-12-22T15:00:00Z'),
    record: { results: results.map((r) => ({ template: 'esker-01', verdict: 'clean', assisted: false, ...r })) } as DailyRecord,
  };
  const page: BoardWorld = {
    allowed: world.allowed,
    storage: () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }),
    now: () => world.now,
    record: () => world.record,
    online: () => world.online,
    fetch: async (url, init) => {
      if (!world.online) throw new TypeError('no connection');
      const path = url.slice(BOARD_URL.length);
      const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      calls.push({ path, body });
      if (world.status !== 200) return new Response('{}', { status: world.status });
      if (path === 'name') return body?.name === 'Rude' ? new Response('{}', { status: 422 }) : Response.json({ name: String(body?.name).trim() });
      if (path === 'forget') return Response.json({ ok: true });
      const day = path.slice(0, 10);
      if (body) scores.set(day, { name: String(body.name), score: scores.get(day)?.score ?? Number(body.score) });
      const mine = scores.get(day);
      return Response.json({ players: mine ? 1 : 0, rows: mine ? [{ rank: 1, ...mine, assisted: false }] : [], place: mine ? 1 : null });
    },
  };
  return { board: new Board(page), again: () => new Board(page), world, kept, calls };
}

describe('the leaderboard on this phone', () => {
  it('sends nothing and makes no key until the player joins', async () => {
    const { board, kept, calls } = setUp([{ date: TODAY, score: 1200 }]);
    await board.send();
    expect(calls).toEqual([]);
    await board.refresh(TODAY);
    expect(calls).toEqual([{ path: TODAY, body: null }]);
    expect(kept.size).toBe(0);
  });

  it('joins under the name the server tidied, and sends the open days only', async () => {
    const { board, calls, kept } = setUp([{ date: '2026-12-19', score: 900 }, { date: YESTERDAY, score: 1100 }, { date: TODAY, score: 1200, assisted: true }]);
    expect(await board.join(' Dusty ')).toBe('');
    expect(board.name).toBe('Dusty');
    const sent = calls.filter((c) => c.body && 'score' in c.body);
    expect(sent.map((c) => c.path)).toEqual([YESTERDAY, TODAY]);
    // The key, the name, the score and the assists mark: nothing else leaves the phone.
    expect(Object.keys(sent[1]!.body!).sort()).toEqual(['assisted', 'key', 'name', 'score']);
    expect(sent[1]!.body).toMatchObject({ name: 'Dusty', score: 1200, assisted: true });
    expect(readBoardState(kept.get(BOARD_KEY)!).key).toMatch(/^[2-9A-HJKMNP-Z]{16}$/);
    expect(board.seen(TODAY)?.place).toBe(1);
  });

  it('sends each day once', async () => {
    const { board, calls } = setUp([{ date: TODAY, score: 1200 }]);
    await board.join('Dusty');
    const before = calls.length;
    await board.send();
    expect(calls.length).toBe(before);
  });

  it('keeps an offline finish and sends it later, even after a reload', async () => {
    const { board, again, world, calls } = setUp();
    await board.join('Dusty');
    world.online = false;
    world.record = { results: [{ date: TODAY, template: 'esker-01', score: 700, verdict: 'handedOver', assisted: false }] };
    await board.send();
    expect(board.waiting(TODAY)).toBe(true);
    world.online = true;
    world.now = new Date('2026-12-23T15:00:00Z');
    const later = again();
    await later.send();
    expect(calls.at(-1)).toMatchObject({ path: TODAY, body: { score: 700 } });
    expect(later.waiting(TODAY)).toBe(false);
  });

  it('lets go of a score whose day has closed, and keeps one the server was too busy for', async () => {
    const { board, world } = setUp([]);
    await board.join('Dusty');
    world.record = { results: [{ date: TODAY, template: 'esker-01', score: 700, verdict: 'handedOver', assisted: false }] };
    world.status = 503;
    await board.send();
    expect(board.waiting(TODAY)).toBe(true);
    world.status = 410;
    await board.send();
    expect(board.waiting(TODAY)).toBe(false);
  });

  it('refuses a name the server refuses, and stays as it was', async () => {
    const { board } = setUp();
    expect(await board.join('Rude')).toBe('name');
    expect(board.joined).toBe(false);
    await board.join('Dusty');
    expect(await board.join('Rude')).toBe('name');
    expect(board.name).toBe('Dusty');
  });

  it('says so when the server turns the name down as a score goes up, until it is changed', async () => {
    const { board, world } = setUp();
    await board.join('Dusty');
    world.record = { results: [{ date: TODAY, template: 'esker-01', score: 700, verdict: 'handedOver', assisted: false }] };
    world.status = 422;
    await board.send();
    expect(board.refused).toBe(true);
    expect(board.waiting(TODAY)).toBe(true);
    world.status = 200;
    await board.join('Slim');
    expect(board.refused).toBe(false);
    expect(board.waiting(TODAY)).toBe(false);
  });

  it('does nothing in a copy without a leaderboard, whatever is in storage there', async () => {
    const { board, calls, kept } = setUp([{ date: TODAY, score: 1200 }], false);
    kept.set(BOARD_KEY, JSON.stringify({ key: '23456789ABCDEFGH', name: 'Dusty', sent: [] }));
    expect(board.joined).toBe(false);
    await board.send();
    await board.refresh(TODAY);
    expect(calls).toEqual([]);
  });

  it('asks once when a board is wanted twice at the same moment', async () => {
    const { board, calls } = setUp();
    await Promise.all([board.refresh(TODAY), board.refresh(TODAY)]);
    expect(calls).toHaveLength(1);
  });

  it('changes the name on a score that is already up, under the same key', async () => {
    const { board, calls } = setUp([{ date: TODAY, score: 1200 }]);
    await board.join('Dusty');
    await board.join('Big Red');
    const sent = calls.filter((c) => c.path === TODAY && c.body);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body!.key).toBe(sent[0]!.body!.key);
    expect(board.seen(TODAY)?.rows[0]?.name).toBe('Big Red');
  });

  it('leaves only once the server has deleted the scores', async () => {
    const { board, world, kept, calls } = setUp([{ date: TODAY, score: 1200 }]);
    await board.join('Dusty');
    world.online = false;
    expect(await board.leave()).toBe('offline');
    expect(board.joined).toBe(true);
    world.online = true;
    expect(await board.leave()).toBe('');
    expect(calls.at(-1)!.path).toBe('forget');
    expect(board.joined).toBe(false);
    expect(kept.has(BOARD_KEY)).toBe(false);
  });

  it('asks for a board at most once a minute', async () => {
    const { board, calls, world } = setUp();
    await board.refresh(TODAY);
    await board.refresh(TODAY);
    expect(calls).toHaveLength(1);
    world.now = new Date(world.now.getTime() + 61_000);
    await board.refresh(TODAY);
    expect(calls).toHaveLength(2);
  });

  it('reads junk from storage or the server as nothing', () => {
    for (const raw of [null, '', '{', '5', '{"key":"x","name":"Al"}', '{"key":"23456789ABCDEFGH"}']) expect(readBoardState(raw).key).toBeNull();
    for (const data of [null, 5, {}, { players: 1 }, { players: 1, rows: [{}] }, { players: -1, rows: [] }]) expect(readDayBoard(data)).toBeNull();
    expect(readDayBoard({ players: 1, rows: [{ rank: 1, name: 'x'.repeat(99), score: 5 }] })?.rows[0]?.name).toHaveLength(12);
  });

  it('knows the day before, across a new year', () => {
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
  });
});

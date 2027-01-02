// The career screen in words: a new career, a promotion, the bank line, and
// a job board whose cards all have words.

import { describe, expect, it } from 'vitest';
import { newCareer, type Career, type CareerChange } from '../../src/game/career';
import { confirmTap } from '../../src/ui/career';
import { careerView, aheadLines, pastWells, type CareerView } from '../../src/ui/careerview';
import { formatter } from '../../src/ui/format';

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) strings(v, out);
  return out;
}

function checkWords(view: CareerView): void {
  for (const text of strings({ ...view, offers: view.offers.map(({ offer: _offer, ...card }) => card) })) {
    expect(text).not.toMatch(/\{\w+\}|NaN|undefined|Infinity|^career\.|^contract\.|^report\./);
  }
}

describe('the career screen', () => {
  it('shows a new career: relief driller, the money, three wells on the board', () => {
    const v = careerView(newCareer('test'), formatter('oilfield'));
    checkWords(v);
    expect(v.title).toBe('Relief driller');
    expect(v.kicker).toBe('1 September, year 1');
    expect(v.record.next).toMatchObject({ rank: 'Driller', needs: [{ have: 0, need: 3 }] });
    expect(v.money).toEqual({ label: 'Money on hand', value: '$15,000', level: 'ok' });
    expect(v.record.reputation).toMatchObject({ have: 20, need: null, note: '' });
    expect(v.record.safety.counts).toHaveLength(3);
    expect(v.change).toBeNull();
    expect(v.offers).toHaveLength(3);
    for (const card of v.offers) {
      expect(card.facts).toMatch(/^Esker Plains · TD [\d,]+ ft · Single rig$/);
      // A relief driller drills on daywork only.
      expect(card.pay).toMatch(/^At par, [\d.]+ h: daywork \$[\d,]+$/);
      expect(card.risk).toMatch(/^(Watch for: |Nothing flagged)/);
    }
    // The map: six regions in order and the finale, opening on the next goal.
    expect(v.map.pins.map((p) => p.id)).toEqual(['esker', 'coldspring', 'fireweed', 'ossara', 'greyBanks', 'frostbank', 'finale']);
    expect(v.map.goal).toBe('coldspring');
    const [esker, coldspring, , , , frostbank, finale] = v.map.pins;
    expect(esker).toMatchObject({ state: 'open', rig: 'single' });
    expect(esker!.lines.join(' ')).toMatch(/Well types open: 3 of 11\. The next opens at reputation 24\./);
    expect(coldspring).toMatchObject({ state: 'closed', rig: 'triple' });
    expect(coldspring!.lines.join(' ')).toMatch(/needs the triple, which you can buy from Senior driller.*opens at 40\. You have 20/);
    expect(frostbank!.lines.join(' ')).toMatch(/Rig manager.*Last Road/);
    expect(finale!.lines).toEqual(['Legend wells handed over: 0 of 6.']);
  });

  it('lists the past wells, newest first, and keeps a long list short', () => {
    const f = formatter('oilfield');
    const fresh = newCareer('past');
    expect(pastWells(fresh, f)).toBeNull();
    const well: Career['log'][number] = { wellId: 'esker-02~a', contract: 'daywork', outcome: 'handedOver', profit: 15862, reputationChange: 4, recordables: 0, lostTime: 0, assisted: false, day: 1, kicksKilled: 2 };
    const lost: typeof well = { ...well, wellId: 'esker-01~b', contract: 'footage', outcome: 'lost', profit: -20000, reputationChange: -12, lostTime: 1, assisted: true, day: 9 };
    const career = { ...fresh, log: [well, lost] };
    checkWords(careerView(career, f));
    const past = pastWells(career, f)!;
    expect(past.title).toBe('Past wells (2)');
    expect(past.sum).toBe('1 handed over, 1 lost, 0 suspended. -$4,138 in all.');
    expect(past.wells.map((w) => [w.outcome, w.level])).toEqual([['Lost', 'danger'], ['Handed over', 'ok']]);
    expect(past.wells[0]!.line).toMatch(/footage\. -\$20,000, reputation -12\. .* Assisted\.$/);
    expect(past.wells[1]!.line).toMatch(/\d\d-\d\d, daywork\. \+\$15,862, reputation \+4\. .* 2 kicks killed clean\.$/);
    const long = pastWells({ ...fresh, log: Array.from({ length: 300 }, () => well) }, f)!;
    expect(long.wells).toHaveLength(40);
    expect(long.sum).toContain('The latest 40 are here.');
  });

  it('gives a finished well something to beat and something to reach', () => {
    const f = formatter('oilfield');
    const well = (n: number, profit: number, more: Partial<Career['log'][number]> = {}): Career['log'][number] => ({ wellId: `esker-02~${n}`, contract: 'daywork', outcome: 'handedOver', profit, reputationChange: 4, recordables: 0, lostTime: 0, assisted: false, day: n, ...more });
    const after = (...log: Career['log']) => aheadLines({ ...newCareer('ahead'), log }, log.at(-1)!.wellId, null, f);
    const first = after(well(1, 15862));
    expect(first[0]).toEqual({ chip: null, text: 'Your first well handed over in Esker Plains. $15,862 is the one to beat.' });
    expect(first.at(-1)!.text).toMatch(/^To Driller: /);
    expect(after(well(1, 15862), well(2, 20000))[0]).toEqual({ chip: 'New best', text: 'Your best pay in Esker Plains. The old best was $15,862.' });
    expect(after(well(1, 15862), well(2, 9000))[0]!.text).toBe('To beat in Esker Plains: $15,862, your best well there.');
    // A lost well never makes a best, and a fleet rig's pay is not the player's to beat.
    expect(after(well(1, 15862), well(2, 90000, { outcome: 'lost' }))[0]!.text).toMatch(/^To beat/);
    expect(after(well(1, 90000, { offScreen: { uid: 2, rig: 'single' } }), well(2, 9000))[0]!.text).toMatch(/^Your first well/);
    // Three in a row with nobody hurt get a line; an injury starts the count again.
    expect(after(well(1, 1), well(2, 2), well(3, 3)).map((l) => l.text)).toContain('3 wells in a row handed over with nobody hurt.');
    expect(after(well(1, 1), well(2, 2, { recordables: 1 }), well(3, 3)).some((l) => l.text.includes('in a row'))).toBe(false);
    expect(aheadLines(newCareer('ahead'), 'esker-02~1', null, f)).toEqual([]);
    expect(aheadLines({ ...newCareer('ahead'), log: [well(1, 5)] }, 'esker-02~1', 'driller', f).at(-1)).toMatchObject({ chip: 'Promoted' });
  });

  it('works in metric too', () => {
    const v = careerView(newCareer('test'), formatter('metric'));
    checkWords(v);
    for (const card of v.offers) expect(card.facts).toMatch(/^Esker Plains · TD [\d,]+ m · /);
  });

  it('says what the last well did, and a promotion stands out', () => {
    const before = newCareer('test');
    const after: Career = {
      ...before,
      rank: 'driller',
      money: before.money + 45210,
      reputation: 27,
      wellsDrilled: 3,
      log: [{ wellId: 'w', contract: 'daywork', outcome: 'handedOver', profit: 45210, reputationChange: 7, recordables: 0, lostTime: 0, assisted: false, day: 3 }],
    };
    const change: CareerChange = { career: after, interest: 0, reputationChange: 7, promotedTo: 'driller', padBonus: 0, walking: false, crewStar: 0, fleet: [], legend: null };
    const v = careerView(after, formatter('oilfield'), change);
    checkWords(v);
    expect(v.change).toBe('Last well: +$45,210, reputation +7. You\u2019re promoted to Driller.');
    expect(v.promoted).toBe(true);
    expect(v.title).toBe('Driller');
    // Next up is Senior driller, from Coldspring Foothills (milestone 8).
    expect(v.record.next).toEqual({ rank: 'Senior driller', needs: [{ label: 'Wells handed over', value: '0 of 5', have: 0, need: 5 }] });
    expect(v.record.reputation).toMatchObject({ have: 27, need: 40, note: 'Senior driller needs 40.' });
    // Toolpush came with milestone 10 (plan v2.1: reputation 70 too); Rig manager with milestone 11.
    const senior = careerView({ ...after, rank: 'senior' }, formatter('oilfield')).record;
    expect(senior.next).toMatchObject({ rank: 'Toolpush', needs: [{ need: 7 }, { label: 'Kicks killed cleanly', need: 1 }] });
    expect(senior.reputation.need).toBe(70);
    const toolpush = careerView({ ...after, rank: 'toolpush' }, formatter('oilfield')).record;
    expect(toolpush.next).toMatchObject({ rank: 'Rig manager', needs: [{ need: 10 }] });
    // The top of the ladder.
    expect(careerView({ ...after, rank: 'manager' }, formatter('oilfield')).record.next).toBeNull();
    // A driller may also drill on footage where the well offers it.
    expect(v.offers.some((card) => /daywork \$[\d,]+, footage \$[\d,]+$/.test(card.pay))).toBe(true);
  });

  it('shows the bank line in amber, and red past the line', () => {
    const owed = careerView({ ...newCareer('test'), money: -120000 }, formatter('oilfield'));
    expect(owed.money).toEqual({ label: 'Owed on the bank line', value: '$120,000', level: 'warn' });
    const past = careerView({ ...newCareer('test'), money: -600000 }, formatter('oilfield'));
    expect(past.money.level).toBe('danger');
    checkWords(past);
  });

  it('lists the rig shop: new and second-hand prices, and what is on the rig', () => {
    const v = careerView({ ...newCareer('test'), money: 50000 }, formatter('oilfield'));
    const pvt = v.shop.items.find((item) => item.id === 'pvt');
    expect(pvt).toMatchObject({
      name: expect.any(String),
      kind: 'Travels with you',
      owned: null,
      buyNew: { label: 'New $40,000', price: 40000, affordable: true },
      buySecondHand: { label: 'Second-hand $24,000', price: 24000, affordable: true },
    });
    // With $100,000 on hand the extra pump ($110k) is only affordable second-hand.
    const short = careerView({ ...newCareer('test'), money: 100000 }, formatter('oilfield'));
    const pump = short.shop.items.find((item) => item.id === 'extraPump');
    expect(pump?.kind).toBe('Stays with the rig');
    expect(pump?.buyNew?.affordable).toBe(false);
    expect(pump?.buySecondHand?.affordable).toBe(true);

    // Second-hand on the rig: it can still be swapped for new, not bought again.
    const used = careerView({ ...newCareer('test'), upgrades: [{ id: 'pvt', secondHand: true }] }, formatter('oilfield'));
    const usedPvt = used.shop.items.find((item) => item.id === 'pvt');
    expect(usedPvt?.owned).toBe('On the rig, second-hand');
    expect(usedPvt?.buyNew).not.toBeNull();
    expect(usedPvt?.buySecondHand).toBeNull();
    // New on the rig: nothing left to buy.
    const owned = careerView({ ...newCareer('test'), upgrades: [{ id: 'pvt', secondHand: false }] }, formatter('oilfield'));
    const ownedPvt = owned.shop.items.find((item) => item.id === 'pvt');
    expect(ownedPvt?.owned).toBe('On the rig');
    expect(ownedPvt?.buyNew).toBeNull();
    expect(ownedPvt?.buySecondHand).toBeNull();
    checkWords(used);
  });

  it('offers the double from Driller, less the single as a trade-in', () => {
    const relief = careerView(newCareer('test'), formatter('oilfield'));
    expect(relief.shop.rigs.map((r) => r.rig)).toEqual(['double', 'triple', 'heavy', 'jackup', 'semi', 'drillship', 'arctic']);
    const [double, triple, heavy, jackup, semi, drillship, arctic] = relief.shop.rigs;
    expect(double?.rig).toBe('double');
    expect(double?.facts).toBe('$600,000, less $150,000 for the single: $450,000 to pay.');
    // What it's for, counted from the well templates.
    expect(double?.work).toBe('Its own wells: 4 types in Esker Plains and 3 types in Fireweed Basin.');
    // A relief driller can't own the double yet, and the screen says when.
    expect(double?.buy).toBeNull();
    expect(double?.note).toBe('Opens at Driller.');
    // The triple opens at Senior driller and brings its own autodriller.
    expect(triple?.note).toBe('Opens at Senior driller. Comes with its own autodriller, new.');
    // The heavy desert rig is the Toolpush's (docs/rules/OSSARA.md, section 2).
    expect(heavy?.note).toBe('Opens at Toolpush. Comes with its own autodriller, new.');
    // The jackup (Grey Banks) opens at Toolpush, fitted out.
    expect(jackup?.note).toMatch(/^Opens at Toolpush\./);
    // The semi-submersible (deep water) is the Rig manager's.
    expect(semi?.note).toMatch(/^Opens at Rig manager\./);
    // So are the drillship (ultra-deep water) and the Arctic winter rig (Frostbank), with its mud chiller.
    expect(drillship?.note).toMatch(/^Opens at Rig manager\./);
    expect(arctic?.note).toMatch(/^Opens at Rig manager\..*mud chiller/);

    const driller = careerView({ ...newCareer('test'), rank: 'driller', money: 500000 }, formatter('oilfield'));
    expect(driller.shop.rigs[0]?.buy).toEqual({ label: 'Move to the double', price: 450000, affordable: true });
    expect(driller.shop.rigs[0]?.note).toMatch(/travels comes along/);
    checkWords(driller);

    // In metric the prices stay dollars.
    const metric = careerView(newCareer('test'), formatter('metric'));
    expect(metric.shop.rigs[0]?.facts).toBe(double?.facts);
  });
});

describe('pads on the career screen', () => {
  it('explains a pad offer, then shows where the pad stands with the walk-away button', async () => {
    const { RIGS } = await import('../../src/sim/data');
    const { finishWell, jobBoard, takePad } = await import('../../src/game/career');
    const f = formatter('oilfield');
    const c: Career = { ...newCareer('padview'), rank: 'senior', reputation: 60, rig: 'triple', rigSpent: RIGS.triple.price, money: 500000 };
    const offer = { templateId: 'fireweed-01', wellSeed: 'p-1', contracts: ['daywork' as const], pad: { seed: 'p', wells: 3, well: 1 } };
    const onPad = takePad(c, offer);
    expect(careerView(c, f).pad).toBeNull();
    const first = finishWell(onPad, {
      wellId: 'fireweed-01~p-1',
      settlement: { contract: 'daywork', outcome: 'handedOver', parHours: 50, hours: 50, fee: 0, bonus: 0, early: 0, standby: 0, costs: { rig: 0, repairs: 0, bits: 0, mud: 0, casing: 0, other: 0, steering: 0 }, consumablesPaidBy: 'operator', profit: 100000, reputation: { change: 2, reasons: [] } },
      kicksKilledCleanly: 0,
      nearMisses: 0,
      recordables: 0,
      lostTime: 0,
      assisted: false,
    });
    const v = careerView(first.career, f, first);
    checkWords(v);
    expect(v.pad?.line).toBe('On a pad: 1 of 3 wells drilled. The next one is the only well on the board.');
    expect(v.pad?.quit).toBe('Walk away from the pad (reputation \u22125)');
    expect(v.change).toContain('The rig walks to the next well on the pad: 3 hours.');
    expect(v.offers).toHaveLength(1);
    expect(v.offers[0]?.pad).toBe('Pad well 2 of 3');
    expect(jobBoard(first.career)[0]?.wellSeed).toBe('p-2');
    const fresh = careerView({ ...c, log: [] }, f);
    for (const card of fresh.offers) if (card.offer.pad) expect(card.pad).toContain('The rig walks 3 hours between them');
  });
});

describe('the Crew card', () => {
  it("shows from Toolpush: the crew, the next star, and three crews for hire with their wages", () => {
    const f = formatter('oilfield');
    expect(careerView({ ...newCareer('crew'), rank: 'senior' }, f).crew).toBeNull();
    const v = careerView({ ...newCareer('crew'), rank: 'toolpush', reputation: 75, crew: { stars: 4, cleanWells: 2 } }, f);
    checkWords(v);
    expect(v.crew?.line).toBe(
      'Your crew: 4 of 5 stars. A tidy crew off a big contractor\u2019s rig, quick on connections. 2 of 5 clean wells together toward the next star.',
    );
    expect(v.crew?.hires).toHaveLength(3);
    for (const h of v.crew!.hires) expect(h.facts).toMatch(/^Wages: (the same as now|\$[\d,]+ a day (more|less) than a 3-star crew)\.$/);
  });
});

describe('a two-tap button', () => {
  it('asks, ignores the tail of a double tap, pays on a second tap, and asks again after a while', () => {
    expect(confirmTap(null, 1000)).toBe('ask');
    expect(confirmTap(1000, 1090)).toBe('tooSoon');
    expect(confirmTap(1000, 1399)).toBe('tooSoon');
    expect(confirmTap(1000, 1400)).toBe('pay');
    expect(confirmTap(1000, 5000)).toBe('pay');
    expect(confirmTap(1000, 5001)).toBe('ask');
  });
});

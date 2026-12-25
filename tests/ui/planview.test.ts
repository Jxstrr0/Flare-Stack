// The plan screen's words and numbers: what the cards, sections and the
// "at par" table say for a plan, in either units.

import { describe, expect, it } from 'vitest';
import { steerable } from '../../src/data/tuning/path.json';
import { WELLS, useSavedWell, forgetSavedWells } from '../../src/sim/data';
import { generateWell, templateById } from '../../src/sim/templates';
import { defaultChoices, kickHelp, makePlan, parProfit, sectionsOf, startMudOf, steeringDollars } from '../../src/sim/plan';
import { formatter } from '../../src/ui/format';
import { planView } from '../../src/ui/planview';

const practice = WELLS.practice!;
const first = WELLS.first!;

describe('the plan screen', () => {
  it('shows the default plan: casing, two sections, the three bits and every contract', () => {
    const v = planView(practice, defaultChoices(practice), 'oilfield');
    expect(v.presets).toEqual({ default: true, noCasing: false });
    expect(v.marker.ft).toBe(2950);
    expect(v.marker.short).toBe('2,950 ft');
    expect(v.sections.map((s) => s.level)).toEqual(['warn', 'ok']);
    expect(v.bits.map((b) => [b.id, b.picked])).toEqual([
      ['pdc', true],
      ['tricone', false],
      ['hybrid', false],
    ]);
    expect(v.contracts.map((c) => c.id)).toEqual(['daywork', 'footage', 'turnkey']);
    expect(v.rows).toHaveLength(5);
    const profit = parProfit(practice, makePlan(practice, defaultChoices(practice)));
    expect(v.rows[4]?.[1]).toBe(formatter('oilfield').money(profit));
    expect(v.profitLow).toBe(false);
  });

  it('shows a section that cannot take a kick in red, and the marker waiting to be placed', () => {
    const v = planView(practice, { ...defaultChoices(practice), casingPoints: [] }, 'oilfield');
    expect(v.presets).toEqual({ default: false, noCasing: true });
    expect(v.sections).toHaveLength(1);
    expect(v.sections[0]?.level).toBe('danger');
    expect(v.marker.ft).toBeNull();
    expect(v.marker.restFt).toBe(2950);
    expect(v.marker.short).toBe('Add casing');
    // It says what to change, and doing that clears the warning.
    expect(v.sections[0]?.advice).toMatch(/^Try casing at 2,\d{3} ft: the hole below it takes a 1\d\.\d bbl kick\.$/);
    const help = kickHelp(practice, { ...defaultChoices(practice), casingPoints: [] }, 0);
    if (help?.kind !== 'addCasing') throw new Error('no casing to add');
    const helped = planView(practice, { ...defaultChoices(practice), casingPoints: [help.ft] }, 'oilfield');
    expect(helped.sections[1]?.level).toBe('ok');
    expect(helped.sections[1]?.advice).toBeNull();
  });

  it('hides the No casing preset on a well whose default plan has none', () => {
    expect(planView(first, defaultChoices(first), 'oilfield').presets).toEqual({ default: true, noCasing: null });
  });

  it('says who pays for bits, mud and casing, and prices footage per metre in metric', () => {
    const day = planView(practice, defaultChoices(practice), 'oilfield');
    expect(day.rows[2]?.[1]).toMatch(/the operator pays$/);
    const foot = planView(practice, { ...defaultChoices(practice), contract: 'footage' }, 'metric');
    expect(foot.rows[2]?.[1]).toMatch(/Sundog pays$/);
    expect(foot.rows[3]?.[1]).toMatch(/\/m, /);
    expect(foot.marker.short).toBe('899 m');
  });

  it('shows the hours and the money at the crew\u2019s pace, and what extra casing costs Sundog', () => {
    const foot = { ...defaultChoices(practice), contract: 'footage' as const };
    const steady = planView(practice, foot, 'oilfield');
    const careful = planView(practice, foot, 'oilfield', 'careful');
    expect(steady.rows[0]?.[1]).not.toContain('pace');
    expect(steady.casingLine).not.toContain('off what Sundog makes');
    expect(careful.rows[0]?.[1]).toMatch(/ or .* at Careful pace$/);
    expect(careful.contracts[1]?.figure).toMatch(/at Careful pace$/);
    expect(careful.rows[4]?.[1]).not.toBe(steady.rows[4]?.[1]);
    const more = planView(practice, { ...foot, casingPoints: [2000, ...practice.casingPoints] }, 'oilfield');
    expect(more.casingLine).toMatch(/about \$[\d,]+ off what Sundog makes/);
  });

  it('offers the guided well on daywork only', () => {
    const v = planView(first, defaultChoices(first), 'oilfield');
    expect(v.contracts.map((c) => c.id)).toEqual(['daywork']);
  });
});

describe('the safety record line', () => {
  it('shows only on a career, counting days since the last lost-time incident', async () => {
    const { safetyLine } = await import('../../src/ui/planview');
    const { newCareer } = await import('../../src/game/career');
    expect(safetyLine(null)).toBeNull();
    const c = newCareer();
    expect(safetyLine(c)).toContain('no lost-time incidents');
    const hurt = { ...c, day: 12.6, safety: { ...c.safety, nearMisses: 3, recordables: 1, lostTime: 1, lastLostTimeDay: 2 } };
    expect(safetyLine(hurt)).toContain('10 days since the last lost-time incident');
    expect(safetyLine(hurt)).toContain('Recordable injuries: 1. Near misses: 3.');
  });
});

describe('a horizontal well on the plan screen', () => {
  it('says how the hole runs and draws the chart by vertical depth, down past the target', async () => {
    const { generateWell, templateById } = await import('../../src/sim/templates');
    const { chartDepthFt, deepestTvd } = await import('../../src/sim/data');
    const well = generateWell(templateById('fireweed-04')!, 'chart');
    const v = planView(well, defaultChoices(well), 'oilfield');
    expect(v.facts).toContain('Horizontal well');
    expect(v.facts).toContain(`${well.path!.lateralFt.toLocaleString('en-CA')} ft lateral`);
    const target = well.layers.find((l) => l.target)!;
    expect(chartDepthFt(well)).toBeGreaterThanOrEqual(target.baseFt);
    expect(chartDepthFt(well)).toBeGreaterThanOrEqual(deepestTvd(well));
    // Far shallower than TD along the hole: the chart isn't stretched by the lateral.
    expect(chartDepthFt(well)).toBeLessThan(well.tdFt - 3000);
    // A vertical well's chart still runs to TD.
    expect(chartDepthFt(practice)).toBe(practice.tdFt);
  });

  it('offers a rotary steerable there and only there, with its rental in the profit', async () => {
    const { generateWell, templateById } = await import('../../src/sim/templates');
    expect(planView(practice, defaultChoices(practice), 'oilfield').steerings).toEqual([]);
    // A vertical well drops the pick: there is nothing to steer.
    expect(makePlan(practice, { ...defaultChoices(practice), steering: 'steerable' }).steering).toBeUndefined();
    const well = generateWell(templateById('fireweed-04')!, 'steer');
    const motor = makePlan(well, defaultChoices(well));
    const tool = makePlan(well, { ...defaultChoices(well), steering: 'steerable' });
    const v = planView(well, tool, 'oilfield');
    expect(v.steerings.map((s) => [s.id, s.picked])).toEqual([
      ['motor', false],
      ['steerable', true],
    ]);
    expect(v.presets.default).toBe(false);
    const rental = steeringDollars(well, tool);
    expect(rental).toBe(steerable.mobDollars + (well.tdFt - well.path!.kopFt) * steerable.dollarsPerFt);
    // Sundog's own bill: the operator's price and budget don't move, the profit does.
    expect([tool.parHours, tool.parCost, tool.budget]).toEqual([motor.parHours, motor.parCost, motor.budget]);
    for (const contract of ['daywork', 'footage', 'turnkey'] as const) {
      expect(parProfit(well, { ...motor, contract }) - parProfit(well, { ...tool, contract }), contract).toBeCloseTo(rental, 6);
    }
    expect(v.rows.some(([, value]) => value.includes(formatter('oilfield').money(rental)))).toBe(true);
  });

  it('offers water- or oil-based mud in Fireweed, and no mud choice on Esker Plains', async () => {
    const { generateWell, templateById } = await import('../../src/sim/templates');
    expect(planView(practice, defaultChoices(practice), 'oilfield').muds).toEqual([]);
    const well = generateWell(templateById('fireweed-04')!, 'mud');
    const water = planView(well, defaultChoices(well), 'oilfield');
    expect(water.muds.map((m) => [m.id, m.picked])).toEqual([
      ['water', true],
      ['oil', false],
    ]);
    const oil = planView(well, { ...defaultChoices(well), mud: 'oil' }, 'oilfield');
    expect(oil.muds.map((m) => m.picked)).toEqual([false, true]);
    // The card's figure is the mud bill at par: oil-based costs more.
    const dollars = (text: string): number => Number(text.replace(/[^0-9]/g, ''));
    expect(dollars(oil.muds[1]!.figure)).toBeGreaterThan(dollars(oil.muds[0]!.figure));
  });
});

describe('a jackup well on the plan screen', () => {
  it('says the water depth, the sea and its outlook, the crane limit and the wait to jack up', async () => {
    const { generateWell, templateById } = await import('../../src/sim/templates');
    const { useSavedWell, forgetSavedWells } = await import('../../src/sim/data');
    const { createTour } = await import('../../src/sim/tour');
    const { jackupMoveWait } = await import('../../src/game/career');
    const { seaLines } = await import('../../src/ui/planview');
    const well = generateWell(templateById('greybanks-01')!, 'plan-sea');
    useSavedWell(well);
    try {
      const tour = createTour(well.id, 'plan-sea');
      const lines = seaLines(tour, well, 'oilfield')!;
      expect(lines[0]).toContain(`Offshore in ${well.waterDepthFt!.toLocaleString('en-CA')} ft of water`);
      expect(lines[1]).toContain('The crane stops over 12 ft');
      const jack = jackupMoveWait('jackup', well.id);
      expect(lines[2]).toContain(jack.hours > 0 ? 'waiting on weather' : 'calm seas');
      // Metres in metric.
      expect(seaLines(tour, well, 'metric')![0]).toMatch(/ m of water/);
      // Nothing on land.
      expect(seaLines(createTour('practice', 'x'), practice, 'oilfield')).toBeNull();
    } finally {
      forgetSavedWells();
    }
  });
});

describe('a semi-submersible well on the plan screen', () => {
  it('adds the drilling limit, and marks the deep sections with no riser margin', async () => {
    const { generateWell, templateById } = await import('../../src/sim/templates');
    const { useSavedWell, forgetSavedWells } = await import('../../src/sim/data');
    const { createTour } = await import('../../src/sim/tour');
    const { seaLines } = await import('../../src/ui/planview');
    const well = generateWell(templateById('greybanks-09')!, 'plan-semi');
    useSavedWell(well);
    try {
      const lines = seaLines(createTour(well.id, 'plan-semi'), well, 'oilfield')!;
      expect(lines.join(' ')).toContain('Drilling stops over 20 ft');
      const v = planView(well, defaultChoices(well), 'oilfield');
      // The deepest section's mud can't hold its rock with the riser off; the jackup never says so.
      expect(v.sections.at(-1)?.note).toContain('No riser margin');
      const jack = generateWell(templateById('greybanks-05')!, 'plan-semi');
      expect(planView(jack, defaultChoices(jack), 'oilfield').sections.some((s) => s.note?.includes('riser'))).toBe(false);
    } finally {
      forgetSavedWells();
    }
  });
});

describe('a Frostbank well on the plan screen', () => {
  it('gives the ice road: the forecast thaw, the day the rig must be out, the days left against par', async () => {
    const { generateWell, templateById } = await import('../../src/sim/templates');
    const { useSavedWell, forgetSavedWells } = await import('../../src/sim/data');
    const { createTour } = await import('../../src/sim/tour');
    const { iceRoadLines, seaLines } = await import('../../src/ui/planview');
    const base = generateWell(templateById('frostbank-06')!, 'plan-ice');
    try {
      // 2 April, 6 am: ten days before the rig must be out on 12 April.
      const late = { ...base, id: 'late-ice', start: { month: 4, day: 2, minute: 360 } };
      useSavedWell(late);
      const lines = iceRoadLines(createTour(late.id, 'plan-ice'), late)!;
      expect(lines[0]).toContain('forecast to go soft Apr 15');
      expect(lines[0]).toContain('off the island by Apr 12');
      expect(lines[0]).toMatch(/^Ice road: .* 9 days of road left/);
      expect(lines[1]).toMatch(/late-season start/);
      // Mid-January has road to spare: no late-start line.
      const early = { ...base, id: 'early-ice', start: { month: 1, day: 15, minute: 360 } };
      useSavedWell(early);
      expect(iceRoadLines(createTour(early.id, 'plan-ice'), early)).toHaveLength(1);
      // Frostbank is on land: no sea lines. And no ice road anywhere else.
      expect(seaLines(createTour(early.id, 'plan-ice'), early, 'oilfield')).toBeNull();
      forgetSavedWells();
      expect(iceRoadLines(createTour('practice', 'x'), (await import('../../src/sim/data')).WELLS.practice!)).toBeNull();
    } finally {
      forgetSavedWells();
    }
  });
});


describe('the mud steppers (Kelbo, 20 Dec 2026)', () => {
  it('shows each section\'s mud, Auto once set, and stops at the rig\'s range', async () => {
    const { RIGS } = await import('../../src/sim/data');
    const range = RIGS[practice.rig]!.mudPpg;
    const auto = planView(practice, defaultChoices(practice), 'oilfield');
    expect(auto.sections[0]?.mud.set).toBe(false);
    expect(auto.sections[0]?.mud.label).toMatch(/^Starting mud/);
    const set = planView(practice, { ...defaultChoices(practice), mudPpg: [range[1]] }, 'oilfield');
    expect(set.presets.default).toBe(false);
    expect(set.sections[0]?.mud).toMatchObject({ set: true, heavier: false, lighter: true });
    expect(set.sections[0]?.text).toContain(formatter('oilfield').full(formatter('oilfield').density, range[1]));
    const metric = planView(practice, { ...defaultChoices(practice), mudPpg: [null, range[0]] }, 'metric');
    expect(metric.sections[1]?.mud).toMatchObject({ lighter: false, set: true });
    expect(metric.sections[1]?.mud.text).toMatch(/kg\/m/);
    expect(metric.sections[1]?.note).toMatch(/expect kicks/);
  });

  it('starts the first stepper on the mud really in the hole, with the section\'s target beside it', () => {
    const f = formatter('oilfield');
    const mud = (ppg: number) => f.full(f.density, ppg);
    const plan = { ...defaultChoices(practice), casingPoints: [] };
    const [target] = sectionsOf(practice, plan.casingPoints);
    // The mud starts at 9.4 and this section ends up heavier.
    const well = { ...practice, startMudPpg: 9.4 };
    expect(target!.mudPpg).toBeGreaterThan(9.5);
    const [auto] = planView(well, plan, 'oilfield').sections;
    expect(auto!.mud).toMatchObject({ ppg: startMudOf(well, plan), text: mud(9.4), set: false });
    expect(auto!.text).toContain(`start on ${mud(9.4)}, weight up to ${mud(target!.mudPpg)}`);
    // A pick under the section's target moves the start only.
    const view = planView(well, { ...plan, mudPpg: [9.5] }, 'oilfield');
    expect(view.sections[0]!.mud).toMatchObject({ ppg: 9.5, set: true, autoText: `Auto ${mud(9.4)}` });
    expect(view.sections[0]!.text).toContain(`weight up to ${mud(target!.mudPpg)}`);
    expect(view.facts).toContain(`Starting mud ${mud(9.5)}`);
    // A pick at or over it is the section's mud, and the line says so.
    expect(planView(well, { ...plan, mudPpg: [12] }, 'oilfield').sections[0]!.text).toContain(`: mud ${mud(12)}`);
  });

  it('names a super-deep well and says how hot its bottom is, in either units', () => {
    const deep = generateWell(templateById('ossara-12')!, 'plan');
    useSavedWell(deep);
    const v = planView(deep, defaultChoices(deep), 'oilfield');
    expect(v.well.startsWith('Super-deep well')).toBe(true);
    expect(v.facts).toMatch(/about 4\d\d °F at the bottom/);
    expect(planView(deep, defaultChoices(deep), 'metric').facts).toMatch(/about 2\d\d °C at the bottom/);
    expect(planView(practice, defaultChoices(practice), 'oilfield').well.startsWith('Super-deep')).toBe(false);
    forgetSavedWells();
  });
});

// The career map (Kelbo, 21 Dec 2026; docs/CAREER.md): Tallgrass and the
// fields past it on one picture, in place of the old "Still to come" list.
// Six regions and the finale, each a pin to tap. The card under the picture
// says what the region throws at you, the rig and reputation it needs, how
// many of its well types are open, and its legend.
//
// Two halves, like the report: careerMap() puts the career into words,
// createCareerMap() draws them. The picture is a sketch, not to scale.

import legendTuning from '../data/tuning/legends.json';
import careerTuning from '../data/tuning/career.json';
import { t, tDynamic } from '../data/strings';
import { isOfType, jobBoard, legendsComplete, lockedTemplates, openTemplates, RANKS, reputationOf, type Career, type RankId } from '../game/career';
import { rigCanDrill, ownedRigs, rigRank } from '../game/fleet';
import type { RigId } from '../sim/data';
import { TEMPLATES, templateById } from '../sim/templates';
import { el, setData, setText, svg } from './dom';
import { num } from './format';
import { picture } from './pictures';

/** Open: at least one of its wells can go on the board. Lent: only on an operator's loaned rig. */
type PinState = 'open' | 'lent' | 'closed' | 'done';

export interface MapPin {
  /** A region id, or 'finale'. */
  id: string;
  /** Its place in the career, 1 to 6 (0 for the finale, which shows a star). */
  n: number;
  state: PinState;
  title: string;
  /** The state in words: "Open", "Not open yet"... */
  chip: string;
  /** What the place throws at you. */
  about: string;
  /** The rig its wells need, for its picture (null for the finale). */
  rig: RigId | null;
  /** The facts, a line each: rig and reputation, wells, legend. */
  lines: string[];
}

export interface CareerMapView {
  pins: MapPin[];
  /** The pin to open on: the career's next goal. */
  goal: string;
}

/** The first rank that may own a rig. */
function rankForRig(rig: RigId): RankId {
  return RANKS.find((r) => (careerTuning.rigs[r] as string[]).includes(rig)) ?? 'manager';
}

/** The map in words. The regions come in legend order, which is the order they open. */
export function careerMap(career: Career): CareerMapView {
  const lent = jobBoard(career).find((o) => o.loan)?.templateId;
  const pins = legendTuning.wells.map((legendId, i): MapPin => {
    const legend = templateById(legendId)!;
    const region = legend.region;
    const types = TEMPLATES[region] ?? [];
    const open = openTemplates(career, region).length;
    const isLent = templateById(lent ?? '')?.region === region;
    const legendDone = career.legends.some((l) => l.id === legendId);
    // The easiest way in: the region's smallest rig, and the least reputation a well there asks for.
    const rig = types.reduce((a, b) => (rigRank(b.rig) < rigRank(a.rig) ? b : a)).rig;
    const reputation = Math.min(...types.map((x) => x.needs.reputation));
    const hasRig = types.some((x) => ownedRigs(career).some((r) => rigCanDrill(r, x)));
    const state: PinState = legendDone ? 'done' : open > 0 ? 'open' : isLent ? 'lent' : 'closed';
    const drilled = career.log.filter((w) => w.outcome === 'handedOver' && types.some((x) => isOfType(w.wellId, x))).length;
    // The next well type here: the one asking for the least reputation.
    const next = lockedTemplates(career, region)
      .filter((l) => l.needs.reputation !== undefined && l.needs.rig === undefined)
      .sort((a, b) => a.needs.reputation! - b.needs.reputation!)[0];
    const lines = [
      hasRig
        ? t('career.map.rigHave', { rig: tDynamic(`career.rig.${rig}`) })
        : t('career.map.rigNeed', { rig: tDynamic(`career.rig.${rig}`), rank: tDynamic(`career.rank.${rankForRig(rig)}`) }),
    ];
    if (reputationOf(career) < reputation) lines.push(t('career.map.reputation', { n: num(reputation), have: num(career.reputation) }));
    if (open > 0) lines.push(t('career.map.types', { open: num(open), of: num(types.length) }) + (next ? ` ${t('career.map.next', { n: num(next.needs.reputation!) })}` : ''));
    if (drilled > 0) lines.push(t(drilled === 1 ? 'career.map.drilledOne' : 'career.map.drilled', { n: num(drilled) }));
    const legendName = tDynamic(`legend.${legendId}`);
    lines.push(
      legendDone
        ? t('career.map.legendDone', { name: legendName })
        : t(career.rank === 'manager' ? 'career.map.legendOpen' : 'career.map.legend', { name: legendName }),
    );
    return { id: region, n: i + 1, state, title: tDynamic(`region.${region}`), chip: tDynamic(`career.map.state.${state}`), about: tDynamic(`career.map.about.${region}`), rig, lines };
  });
  const done = career.legends.length;
  const complete = legendsComplete(career);
  pins.push({
    id: 'finale',
    n: 0,
    state: complete ? 'done' : 'closed',
    title: t('career.map.finale'),
    chip: tDynamic(complete ? 'career.map.state.finale' : 'career.map.state.closed'),
    about: t('career.map.about.finale'),
    rig: null,
    lines: [t('career.map.finaleLegends', { done: num(done), of: num(legendTuning.wells.length) })],
  });
  // The next goal: a region not open yet, then a legend not done, then the finale.
  const goal = pins.find((p) => p.n > 0 && (p.state === 'closed' || p.state === 'lent')) ?? pins.find((p) => p.state === 'open') ?? pins[pins.length - 1]!;
  return { pins, goal: goal.id };
}

// ------------------------------------------------------------ the picture

/** The picture's size, and where each pin stands on it. */
const W = 320;
const H = 290;
const AT: Record<string, [number, number]> = {
  esker: [128, 236],
  coldspring: [42, 176],
  fireweed: [122, 126],
  ossara: [272, 238],
  greyBanks: [262, 138],
  frostbank: [212, 42],
  finale: [48, 52],
};

const LAND = 'M0 14 C30 4 70 8 98 18 C120 26 128 48 150 62 C172 76 176 96 190 112 C204 130 188 150 198 172 C208 194 190 214 196 238 C200 260 184 276 180 290 L0 290 Z';
const ISLAND = 'M176 34 C184 14 210 8 232 14 C254 20 258 40 246 54 C232 70 200 70 186 58 C178 52 173 44 176 34 Z';
const DESERT = 'M320 194 C300 190 268 192 250 206 C232 220 226 244 234 262 C240 276 252 284 258 290 L320 290 Z';

/** Small strokes that say what the country is: foothills, dunes, waves, ice, glacial eskers, spruce. */
const MARKS: [string, string][] = [
  ['hill', 'M4 140 l13 -24 l9 14 l12 -26 l15 30 M2 160 l9 -15 l8 10'],
  ['grain', 'M78 206 c14 -8 22 6 38 -2 s26 4 40 -4 M70 268 c16 -8 26 6 44 -2 s30 4 48 -4'],
  ['tree', 'M88 92 l6 -14 l6 14 z M150 98 l5 -12 l5 12 z M76 112 l5 -12 l5 12 z M160 136 l6 -14 l6 14 z'],
  ['dune', 'M286 212 q12 -10 26 0 M240 266 q14 -12 30 0 M288 276 q12 -10 26 0'],
  ['wave', 'M214 104 q6 -6 12 0 t12 0 t12 0 M282 110 q6 -6 12 0 t12 0 M214 178 q6 -6 12 0 t12 0 t12 0 M286 172 q6 -6 12 0 t12 0'],
  ['ice', 'M262 26 l12 -5 l9 7 l-9 7 z M276 50 l9 -4 l8 6 l-9 5 z M148 26 l9 -5 l9 5 l-9 6 z'],
];

export interface CareerMapCard {
  root: HTMLElement;
  draw(view: CareerMapView): void;
}

export function createCareerMap(): CareerMapCard {
  const ids = Object.keys(AT);
  let view: CareerMapView | null = null;
  let picked = '';
  let goal = '';

  const road = (reached: boolean): SVGPolylineElement => svg('polyline', { class: reached ? 'map__road map__road--open' : 'map__road', points: '' });
  const roadAll = road(false);
  const roadOpen = road(true);
  const labels = ids.map((id) => {
    const [x, y] = AT[id]!;
    return svg('text', { class: 'map__label', x, y: y + 38, 'text-anchor': 'middle' }, [document.createTextNode(tDynamic(`career.map.short.${id}`))]);
  });
  const art = svg('svg', { class: 'map__art', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, [
    ...[LAND, ISLAND, DESERT].map((d) => svg('path', { class: 'map__land', d })),
    ...MARKS.map(([kind, d]) => svg('path', { class: `map__mark map__mark--${kind}`, d })),
    roadAll,
    roadOpen,
    ...labels,
  ]);
  const pins = new Map<string, HTMLButtonElement>();
  for (const id of ids) {
    const pin = el('button', { class: 'map__pin', type: 'button', 'data-region': id });
    const [x, y] = AT[id]!;
    // Through the style object: the page's security policy blocks style="" attributes.
    pin.style.left = `${(x / W) * 100}%`;
    pin.style.top = `${(y / H) * 100}%`;
    pin.addEventListener('click', () => pick(id));
    pins.set(id, pin);
  }

  const title = el('h4', { class: 'map__title' });
  const chip = el('span', { class: 'map__chip' });
  const about = el('p', { class: 'map__about' });
  const rigPicture = el('div', { class: 'map__rig' });
  const lines = el('ul', { class: 'overlay__kicks' });
  const card = el('div', { class: 'map__card', 'aria-live': 'polite' }, [el('div', { class: 'map__head' }, [title, chip]), about, lines, rigPicture]);
  const root = el('div', { class: 'map' }, [el('div', { class: 'map__box', role: 'group', 'aria-label': t('career.map') }, [art, ...pins.values()]), card]);

  function pick(id: string): void {
    const pin = view?.pins.find((p) => p.id === id);
    if (!pin) return;
    picked = id;
    for (const [other, button] of pins) button.setAttribute('aria-pressed', String(other === id));
    setData(card, 'region', id);
    setText(title, pin.title);
    setText(chip, pin.chip);
    setData(chip, 'state', pin.state);
    setText(about, pin.about);
    const image = pin.rig ? picture('rig', pin.rig) : null;
    rigPicture.hidden = !image;
    rigPicture.replaceChildren(...(image ? [image] : []));
    lines.replaceChildren(...pin.lines.map((line) => el('li', {}, [line])));
  }

  return {
    root,
    draw(next) {
      view = next;
      for (const p of next.pins) {
        const button = pins.get(p.id)!;
        setData(button, 'state', p.state);
        setText(button, p.n === 0 ? '\u2605' : p.state === 'done' ? '\u2713' : String(p.n));
        button.setAttribute('aria-label', `${p.title}: ${p.chip}`);
      }
      const point = (p: MapPin): string => AT[p.id]!.join(',');
      roadAll.setAttribute('points', next.pins.map(point).join(' '));
      // The road is solid as far as the regions run open without a gap.
      const gap = next.pins.findIndex((p) => p.state === 'closed' || p.state === 'lent');
      roadOpen.setAttribute('points', next.pins.slice(0, gap < 0 ? undefined : gap).map(point).join(' '));
      // Back on the goal whenever it moves; otherwise the pin the player had open.
      pick(next.goal !== goal || !picked ? next.goal : picked);
      goal = next.goal;
    },
  };
}

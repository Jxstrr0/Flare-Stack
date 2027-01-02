// The career screen's words (plan v2.1, Career and Ranks; milestone 6): who
// Sundog is now, how far the next promotion is, what the last well did, and
// the job board. No page here: src/ui/career.ts draws it. Pure, so it is
// tested without a page. The rules are src/game/career.ts.

import { lineFor, traitWorks, trustWord, type TrustWord } from '../game/hands';
import { t, tDynamic } from '../data/strings';
import careerTuning from '../data/tuning/career.json';
import economy from '../data/tuning/economy.json';
import crewTuning from '../data/tuning/crew.json';
import {
  crewHires,
  daysSinceLostTime,
  breakupWait,
  iceRoadReputation,
  iceRoadWait,
  jobBoard,
  legendBoard,
  offerWellId,
  kitPrice,
  pastBankLine,
  playerCanDrill,
  promotionProgress,
  RANKS,
  canPayForRig,
  canTradeDown,
  rigCost,
  rankOf,
  rigsFor,
  tradeIn,
  UPGRADES,
  wellForOffer,
  type Career,
  type WaitCost,
  type CareerChange,
  type CareerWell,
  type RankId,
  type CrewSkill,
  type Hire,
  type Offer,
  type OwnedUpgrade,
  type UpgradeId,
} from '../game/career';
import { RIGS, wellKind, type RigId, type WellSpec } from '../sim/data';
import legendTuning from '../data/tuning/legends.json';
import { breakupOn, breakupSoon, careerDate } from '../game/calendar';
import fleetTuning from '../data/tuning/fleet.json';
import { ownedRigs, fleetSlots, idleRigsFor, stackedShare, type FleetResult } from '../game/fleet';
import { companyPerDay, SPONSORS, type SponsorId } from '../game/company';
import { generateWell, templateById, TEMPLATES } from '../sim/templates';
import { KIT_DATA, kitFits } from '../sim/kit';
import { wellName } from '../game/wellname';
import { lookOf, rigName, type RigLook } from '../game/rigLook';
import { defaultChoices, makePlan, parProfit, type ContractType } from '../sim/plan';
import { risksOf } from '../game/risks';
import { careerMap, type CareerMapView } from './careermap';
import { num, type Formatter } from './format';
import { safetyStreak, twistLine } from './planview';
import type { RunLine } from './report';

/** One well on the job board. */
export interface OfferCard {
  offer: Offer;
  /** The operator and lease, as on the sign at the lease road. */
  title: string;
  /** The region, depth to TD and the rig. */
  facts: string;
  /** The par hours and what each contract would make at par: "At par, 14.5 h: daywork $24,000, footage $22,000". */
  pay: string;
  /** What the forecast says to watch for (src/game/risks.ts). */
  risk: string;
  /** The job's special term, if it has one. */
  twist: string | null;
  /** "A pad of 3 wells…" on a pad's first well, "Pad well 2 of 3" after, or the terms of a loaned rig; null for a plain well. */
  pad: string | null;
  /** True when the rig the player sits in can drill it (a fleet's board holds wells for its other rigs too). */
  take: boolean;
  /** Said when only a fleet rig can drill it. */
  takeNote: string | null;
  /** A button for each stacked fleet rig that could drill it. */
  send: { uid: number; name: string; label: string }[];
}

/** One legend well on the Legend wells board (docs/rules/LEGENDS.md). */
export interface LegendCard {
  /** "Old Nine, Gullwing Petroleum". */
  title: string;
  /** The region, depth to TD and the rig. */
  facts: string;
  /** Handed over (and when), what it needs first, or what it pays. */
  state: string;
  /** True once it is handed over: the card shows a tick and the word. */
  done: boolean;
  /** What it pays and what to watch for, while it can be taken; null otherwise. */
  pay: string | null;
  risk: string | null;
  /** The offer to take it now, or null. */
  offer: Offer | null;
  /** The two-tap button that leases the rig and takes the well, when the offer has a rent; null otherwise. */
  lease: ShopButton | null;
}

/** One of Sundog's rigs on the Fleet card. */
export interface FleetRigCard {
  uid: number;
  /** Which kind of rig it is (its card's picture). */
  rig: RigId;
  /** The rig's name (src/game/rigLook.ts): "Sundog 11" until the player names it. */
  name: string;
  title: string;
  /** The Name and paint button and what its card opens with. */
  paint: RigPaintButton;
  status: string;
  /** The kit on it, in words ("Kit: iron roughneck and shakers."), or that it has none. */
  kit: string;
  /** Null for the rig the player sits in, or one that is working. */
  sitIn: string | null;
  /** Null for the rig the player sits in, or one that is working. */
  sell: string | null;
}

export interface CareerView {
  /** The player's rank: "Relief driller". */
  title: string;
  /** Under it: "Sundog Drilling · 12 March, year 2". */
  kicker: string;
  /** Money on hand, or what is owed on the bank line (amber, red past the line). */
  money: { label: string; value: string; level: 'ok' | 'warn' | 'danger' };
  /** The Overview's record: reputation, the next rank and the safety record. */
  record: CareerRecord;
  /** What the last well did to the career, or null before the first one. */
  change: string | null;
  /** True when the change was a promotion (the screen makes it stand out). */
  promoted: boolean;
  offers: OfferCard[];
  /** Said when the board is empty. */
  empty: string | null;
  /** The career map: the six regions, what each needs, and the finale (careermap.ts). */
  map: CareerMapView;
  /** The Crew card, from Toolpush: Sundog's crew and the crews for hire. */
  crew: { line: string; note: string; hires: HireCard[] } | null;
  /** Sundog's named hands (docs/rules/CREW.md): each one's trust as a word, trait and line, and who has moved on. */
  hands: { list: HandCard[]; movedOn: string | null };
  /** On a pad, between its wells: where the pad stands and the button to walk away. */
  pad: { line: string; quit: string } | null;
  shop: { items: ShopItem[]; rigs: RigOfferView[] };
  /**
   * A Rig manager with a stacked fleet rig picks which rig the shop and the
   * Crew card fit out: their own, or a stacked fleet rig. Null otherwise.
   */
  fitting: { label: string; rigs: { uid: number; name: string; selected: boolean }[] } | null;
  /** The Fleet card, for a Rig manager: every rig Sundog owns and what each is doing. */
  fleet: { line: string; rigs: FleetRigCard[] } | null;
  /** What the fleet did while the last well was drilled, one line a rig; empty without one. */
  fleetReport: string[];
  /** A fleet rig's kick waiting on the player: take the chair or leave it to the crew. */
  callout: { title: string; line: string; take: string; leave: string } | null;
  /** The Legend wells board, a Rig manager's (null before, and while a pad is on). */
  legends: { line: string; wells: LegendCard[] } | null;
  /** "Watch the finale again", once it has played; null before. */
  finale: string | null;
  /** Between wells: the crew's days off after the last well, or null. */
  daysOff: string | null;
  /** Every well of the career so far, the newest first (null before the first). */
  past: PastWells | null;
  /** Spring breakup: the dispatcher's call a week ahead, or the bans on with the Wait out button; null otherwise. */
  breakup: { line: string; wait: ShopButton | null; waited?: string } | null;
  /** The rig the player sits in, at the top of the Rigs list, with its Name and paint button. */
  rig: { uid: number; rig: RigId; name: string; title: string; paint: RigPaintButton };
  /** The Company card, a Rig manager's: the training yard and community sponsorships (src/game/company.ts). */
  company: CompanyCard | null;
}

/** The record on the Overview, in numbers a bar can draw and words beside each. */
export interface CareerRecord {
  /** Out of 100; `need` is where the next rank asks it to be (null when it doesn't), `note` says so. */
  reputation: { value: string; have: number; need: number | null; note: string };
  /** What else the next rank needs, each with how far along it is; null at the top of the ladder. */
  next: { rank: string; needs: { label: string; value: string; have: number; need: number }[] } | null;
  safety: { counts: { label: string; value: string; clear: boolean }[]; note: string };
}

/** The Past wells list on the Overview. */
export interface PastWells {
  title: string;
  /** Wells handed over, lost and suspended, and the profit in all. */
  sum: string;
  wells: { outcome: string; level: 'ok' | 'warn' | 'danger'; line: string }[];
}

/** The Company card. */
export interface CompanyCard {
  /** What the company costs a day, or what it's for before anything is bought. */
  line: string;
  yard: { name: string; effect: string; built: string | null; build: ShopButton | null };
  sponsors: { id: SponsorId; name: string; effect: string; kept: string | null; sign: ShopButton | null; drop: string | null }[];
}

/** One named hand on the Hands card. */
export interface HandCard {
  /** Their name's key in the string table without "hand." ("noor"): their portrait's id too. */
  id: string;
  /** "Noor Haddad, mud logger" */
  name: string;
  /** Trust as a word, never only a colour: "Trusts you". */
  trust: string;
  word: TrustWord;
  /** What their trait does, or that a new hand has none yet; null while it isn't working is said in the words. */
  trait: string;
  /** What they say about the driller now. */
  line: string;
}

/** A rig's Name and paint button: its words, and the look and kind of rig its card opens with. */
export interface RigPaintButton {
  label: string;
  look: RigLook;
  rigLabel: string;
}

/** A crew for hire on the Crew card. */
export interface HireCard {
  index: number;
  title: string;
  facts: string;
  about: string;
}

/** A button in the shop: its words and whether Sundog has the money. */
export interface ShopButton {
  label: string;
  price: number;
  affordable: boolean;
}

/** One upgrade in the shop. */
export interface ShopItem {
  id: UpgradeId;
  name: string;
  effect: string;
  /** Travels with the player, or stays with the rig it was bought for. */
  kind: string;
  /** "On the rig" (and whether second-hand), or null if Sundog hasn't got it. */
  owned: string | null;
  /** Null once it's owned new. */
  buyNew: ShopButton | null;
  /** Null once it's owned at all. */
  buySecondHand: ShopButton | null;
}

/** Another rig Sundog could move to. */
export interface RigOfferView {
  rig: RigId;
  title: string;
  /** The price, the trade-in and what's left to pay. */
  facts: string;
  /** The wells made for this rig, by region: what it's for. */
  work: string;
  /** Null while the rank can't own it yet. */
  buy: ShopButton | null;
  /** A Rig manager with a free slot buys it into the fleet outright (no trade-in); null otherwise. */
  addToFleet: ShopButton | null;
  /** Why it can't be bought yet, or what happens to the rig kit. */
  note: string;
}

/** The career screen in words, in the player's units. `change` is the last well's, if one was just paid; `wellInHand` is the well being drilled. */
export function careerView(career: Career, f: Formatter, change: CareerChange | null = null, fitUid: number | null = null, wellInHand: string | null = null): CareerView {
  const board = jobBoard(career);
  // The well being drilled is off the board: a fleet rig can't be sent to it too. (A pad's stays: it can't be sent.)
  const offers = board.filter((offer) => offer.pad || offerWellId(offer) !== wellInHand).map((offer) => offerCard(career, offer, f));
  const target = fitTarget(career, fitUid);
  const bankLine = career.money < 0;
  return {
    title: tDynamic(`career.rank.${career.rank}`),
    kicker: t(career.dev ? 'career.kickerDev' : 'career.kicker', { date: dateText(career.day) }),
    money: {
      label: bankLine ? t('career.money.owed') : t('career.money.onHand'),
      value: f.money(Math.abs(career.money)),
      level: pastBankLine(career) ? 'danger' : bankLine ? 'warn' : 'ok',
    },
    record: recordOf(career),
    change: change ? changeLine(change, f) : null,
    promoted: change?.promotedTo != null,
    offers,
    empty: board.length === 0 ? t(breakupOn(career.seed, career.day) ? 'career.board.emptyBreakup' : iceRoadWait(career) ? 'career.board.emptyIceRoad' : canTradeDown(career) ? 'career.board.emptyTrade' : 'career.board.empty') : null,
    map: careerMap(career),
    crew: crewCard(career, f, target),
    hands: handsCard(career),
    pad: career.pad
      ? {
          line: t('career.pad.line', { done: num(career.pad.done), wells: num(career.pad.wells) }),
          quit: t('career.pad.quit', { n: num(careerTuning.pads.quitReputation) }),
        }
      : null,
    shop: { items: shopItems(career, f, target), rigs: rigOffers(career, f) },
    fitting: fittingPicker(career, target),
    fleet: fleetCard(career, f),
    fleetReport: change ? change.fleet.map((r) => fleetLine(career, r, f)) : [],
    callout: calloutCard(career, f),
    rig: {
      uid: career.rigUid,
      rig: career.rig,
      name: rigName(career.looks, career.rigUid),
      title: t('rigLook.rigLine', { name: rigName(career.looks, career.rigUid), rig: tDynamic(`report.rig.${career.rig}`) }),
      paint: paintButton(career, career.rigUid, career.rig),
    },
    legends: legendCards(career, f),
    company: companyCard(career, f),
    finale: career.finaleSeen ? t('career.finale.again') : null,
    daysOff: change?.lull
      ? t(change.walking ? 'career.between.daysOffPad' : 'career.between.daysOff', { days: num(Math.round(change.lull)) })
      : null,
    past: pastWells(career, f),
    breakup: breakupCard(career, f),
  };
}

/** The most past wells listed: a long career has hundreds, and each name is worked out from its seed. */
const PAST_LISTED = 40;
const OUTCOME_LEVEL = { handedOver: 'ok', suspended: 'warn', lost: 'danger' } as const;

/** The career's log in words (Kelbo, 22 Dec 2026). */
export function pastWells(career: Career, f: Formatter): PastWells | null {
  const { log } = career;
  if (log.length === 0) return null;
  const count = (outcome: CareerWell['outcome']): string => num(log.filter((w) => w.outcome === outcome).length);
  const signed = (n: number, text: string): string => (n > 0 ? `+${text}` : text);
  const sum = t('career.past.sum', {
    handedOver: count('handedOver'),
    lost: count('lost'),
    suspended: count('suspended'),
    money: f.money(log.reduce((all, w) => all + w.profit, 0)),
  });
  return {
    title: t('career.past.title', { n: num(log.length) }),
    sum: log.length > PAST_LISTED ? `${sum} ${t('career.past.latest', { n: num(PAST_LISTED) })}` : sum,
    wells: log
      .slice(-PAST_LISTED)
      .reverse()
      .map((w) => ({
        outcome: tDynamic(`career.past.${w.outcome}`),
        level: OUTCOME_LEVEL[w.outcome],
        line: [
          t('career.past.line', {
            well: wellNameOf(w.wellId),
            contract: tDynamic(`contract.${w.contract}`).toLowerCase(),
            money: signed(w.profit, f.money(w.profit)),
            rep: signed(w.reputationChange, num(w.reputationChange)),
            date: dateText(w.day),
          }),
          w.kicksKilled ? t(w.kicksKilled === 1 ? 'career.past.kick' : 'career.past.kicks', { n: num(w.kicksKilled) }) : '',
          w.lostTime > 0 ? t('career.fleet.report.lostTime') : w.recordables > 0 ? t('career.fleet.report.recordable') : '',
          w.offScreen ? t('career.past.fleet', { name: rigName(career.looks, w.offScreen.uid) }) : '',
          w.assisted ? t('career.past.assisted') : '',
        ]
          .filter(Boolean)
          .join(' '),
      })),
  };
}

const MONTH = new Intl.DateTimeFormat('en-CA', { month: 'long', timeZone: 'UTC' });

/** A career day as a date: "12 March, year 2". */
export function dateText(careerDay: number): string {
  const d = careerDate(careerDay);
  return t('career.dateText', { day: num(d.day), month: MONTH.format(new Date(Date.UTC(2001, d.month - 1, 1))), year: num(d.year) });
}

/** A stacked fleet rig's line: what it costs a day, warm or cold stacked (no work open for it). */
function stackedLine(career: Career, rig: RigId, stars: number, f: Formatter): string {
  const share = stackedShare(career, rig);
  const key = share < fleetTuning.stackedShare ? 'career.fleet.coldStacked' : 'career.fleet.stacked';
  return tDynamic(key, { money: f.money(Math.round(share * RIGS[rig].dayRate)), stars: num(stars) });
}

/** The Company card: from Rig manager, the training yard and the sponsorships, each with what it does and costs. */
function companyCard(career: Career, f: Formatter): CompanyCard | null {
  const c = careerTuning.company;
  if (RANKS.indexOf(rankOf(career)) < RANKS.indexOf(c.rank as RankId)) return null;
  const perDay = companyPerDay(career.company);
  const month = (dollars: number) => career.money >= dollars * 30;
  return {
    line: perDay > 0 ? t('career.company.line', { money: f.money(perDay) }) : t('career.company.lineNone'),
    yard: {
      name: t('career.company.yard.name'),
      effect: t('career.company.yard.effect', { wells: num(c.yard.starAfterWells), trust: num(c.yard.trustBonus), money: f.money(c.yard.perDay) }),
      built: career.company.yard ? t('career.company.yard.built') : null,
      build: career.company.yard ? null : { label: t('career.company.yard.build', { money: f.money(c.yard.price) }), price: c.yard.price, affordable: career.money >= c.yard.price },
    },
    sponsors: SPONSORS.map((id) => {
      const kept = career.company.sponsors.includes(id);
      const sp = c.sponsors[id];
      return {
        id,
        name: tDynamic(`career.company.sponsor.${id}`),
        effect: t('career.company.sponsor.effect', { n: num(sp.perWell), pct: num(Math.round(sp.cushion * 100)), money: f.money(sp.perDay) }),
        kept: kept ? t('career.company.sponsor.kept') : null,
        // Nothing up front: the button's price is the day rate, and it needs a month of it on hand.
        sign: kept ? null : { label: t('career.company.sponsor.sign', { money: f.money(sp.perDay) }), price: sp.perDay, affordable: month(sp.perDay) },
        drop: kept ? t('career.company.sponsor.drop') : null,
      };
    }),
  };
}

/** A wait's button: its price is everything the days cost, so nothing more comes off the bank. */
function waitButton(label: 'career.breakup.wait' | 'career.iceRoad.wait', wait: WaitCost, f: Formatter): ShopButton {
  const price = wait.dollars + wait.others;
  return { label: t(label, { days: num(wait.days), money: f.money(price) }), price, affordable: true };
}

/** What of a wait's price isn't the player's own rig, or nothing when it all is. */
function waitOthers(wait: WaitCost, f: Formatter): string {
  return wait.others > 0 ? t('career.wait.others', { money: f.money(wait.others) }) : '';
}

/** Spring breakup on the career screen: the call a week ahead, or the bans and the Wait out button. */
function breakupCard(career: Career, f: Formatter): CareerView['breakup'] {
  const on = breakupOn(career.seed, career.day);
  if (on) {
    const wait = breakupWait(career);
    return {
      line: [t('career.breakup.on', { date: dateText(on.to) }), wait ? waitOthers(wait, f) : ''].filter(Boolean).join(' '),
      wait: wait ? waitButton('career.breakup.wait', wait, f) : null,
    };
  }
  // The Arctic rig with the ice road shut: the same wait, for the road's next opening.
  const ice = iceRoadWait(career);
  if (ice) {
    return {
      line: [t('career.iceRoad.shut', { date: dateText(career.day + ice.days) }), waitOthers(ice, f)].filter(Boolean).join(' '),
      wait: waitButton('career.iceRoad.wait', ice, f),
      waited: t('career.iceRoad.waited'),
    };
  }
  // Too little reputation for any of the Arctic rig's wells: waiting wouldn't help, so say what would.
  const needs = iceRoadReputation(career);
  if (needs !== null) return { line: t('career.iceRoad.reputation', { need: num(needs), have: num(career.reputation) }), wait: null };
  const soon = breakupSoon(career.seed, career.day);
  return soon ? { line: t('career.breakup.soon', { date: dateText(soon.from) }), wait: null } : null;
}

/** The Legend wells board: each legend, ticked once handed over, or what it needs, or what it pays. */
function legendCards(career: Career, f: Formatter): CareerView['legends'] {
  const slots = legendBoard(career);
  if (slots.length === 0) return null;
  const done = slots.filter((s) => s.done).length;
  return {
    line: t('career.legends.line', { done: num(done), of: num(slots.length), fee: num(legendTuning.feeScale, 1), rep: num(legendTuning.handOverReputation) }),
    wells: slots.map((s) => {
      const template = templateById(s.templateId);
      // The forecast is the same every try, so any seed shows the well.
      const well = template ? generateWell(template, 'legend') : null;
      const rig = s.offer?.loan ?? (template?.bare ? template.rig : career.rig);
      const state = s.done
        ? t('career.legends.done', { day: num(Math.round(s.done.day)) })
        : s.needs && 'rig' in s.needs
          ? s.needs.rig === legendTuning.lease.rig && !ownedRigs(career).includes(s.needs.rig)
            ? t('career.legends.needsRigOrLease', { rig: tDynamic(`career.rig.${s.needs.rig}`), money: f.money(legendTuning.lease.dollars) })
            : t('career.legends.needsRig', { rig: tDynamic(`career.rig.${s.needs.rig}`) })
          : s.needs && 'breakup' in s.needs
            ? t('career.legends.breakup')
            : s.needs
              ? t('career.legends.bankLine')
            : template?.bare
              ? t('career.legends.bare')
              : s.offer?.rentDollars
                ? t('career.legends.lease', { excess: f.money(RIGS[s.offer.loan!].price * economy.blowout.loanExcessShare) })
                : t('career.legends.open');
      return {
        title: well ? wellName(well) : s.templateId,
        facts: well ? t('career.offer.facts', { td: f.full(f.depth, well.tdFt), region: tDynamic(`region.${well.region}`), rig: tDynamic(`report.rig.${s.done || s.needs ? well.rig : rig}`) }) : '',
        state,
        done: s.done !== null,
        pay: well && s.offer ? payLine(well, s.offer.contracts, f) : null,
        risk: well && s.offer ? riskLine(well) : null,
        offer: s.offer,
        lease: s.offer?.rentDollars ? { label: t('career.legends.leaseTake', { money: f.money(s.offer.rentDollars) }), price: s.offer.rentDollars, affordable: true } : null,
      };
    }),
  };
}

/** The call-out card: which rig, which well, where the sand is, and the two ways out. */
function calloutCard(career: Career, f: Formatter): CareerView['callout'] {
  const c = career.callout;
  const rig = c ? career.fleet.find((r) => r.uid === c.uid) : undefined;
  if (!c || !rig) return null;
  return {
    title: t('career.callout.title', { name: rigName(career.looks, rig.uid) }),
    line: t('career.callout.line', {
      name: rigName(career.looks, rig.uid),
      rig: tDynamic(`report.rig.${rig.rig}`).toLowerCase(),
      well: wellNameOf(`${c.job.templateId}~${c.job.wellSeed}`),
      depth: f.full(f.depth, c.depthFt),
      stars: num(rig.crew.stars),
    }),
    take: t('career.callout.take'),
    leave: t('career.callout.leave'),
  };
}

/** The Fleet card: from Rig manager, each rig Sundog owns, where the player sits, and what the others do. */
function fleetCard(career: Career, f: Formatter): CareerView['fleet'] {
  if (rankOf(career) !== 'manager') return null;
  const slots = fleetSlots(career);
  const owned = 1 + career.fleet.length;
  const parts = [t('career.fleet.line', { have: num(owned), slots: num(slots), share: num(Math.round(fleetTuning.stackedShare * 100)) })];
  if (slots < fleetTuning.moreSlots) parts.push(t('career.fleet.more', { wells: num(fleetTuning.moreAtWells), rep: num(fleetTuning.moreAtReputation) }));
  const here: FleetRigCard = {
    uid: career.rigUid,
    rig: career.rig,
    name: rigName(career.looks, career.rigUid),
    title: t('career.fleet.rig', { name: rigName(career.looks, career.rigUid), rig: tDynamic(`report.rig.${career.rig}`) }),
    paint: paintButton(career, career.rigUid, career.rig),
    status: t('career.fleet.here', { stars: num(career.crew.stars) }),
    kit: kitLine(career.upgrades),
    sitIn: null,
    sell: null,
  };
  const others = career.fleet.map((r): FleetRigCard => {
    const name = rigName(career.looks, r.uid);
    const title = t('career.fleet.rig', { name, rig: tDynamic(`report.rig.${r.rig}`) });
    if (r.job) {
      return {
        uid: r.uid,
        rig: r.rig,
        name,
        title,
        paint: paintButton(career, r.uid, r.rig),
        status: t('career.fleet.working', { well: wellNameOf(`${r.job.templateId}~${r.job.wellSeed}`), contract: tDynamic(`contract.${r.job.contract}`).toLowerCase(), stars: num(r.crew.stars) }),
        kit: kitLine(r.upgrades),
        sitIn: null,
        sell: null,
      };
    }
    return {
      uid: r.uid,
      rig: r.rig,
      name,
      title,
      paint: paintButton(career, r.uid, r.rig),
      status: stackedLine(career, r.rig, r.crew.stars, f),
      kit: kitLine(r.upgrades),
      sitIn: career.pad ? null : t('career.fleet.sitIn'),
      sell: t('career.fleet.sell', { price: f.money(Math.round(r.rigSpent * careerTuning.tradeInShare)) }),
    };
  });
  return { line: parts.join(' '), rigs: [here, ...others] };
}

/** A rig's kit in words, for the Fleet card: "Kit: iron roughneck and shakers." */
function kitLine(kit: readonly OwnedUpgrade[]): string {
  if (kit.length === 0) return t('career.fleet.noKit');
  return t('career.fleet.kit', { kit: LIST.format(kit.map((k) => tDynamic(`upgrade.${k.id}.name`).toLowerCase())) });
}

/** The Name and paint button for rig `uid` (src/ui/rigLook.ts opens with it). */
function paintButton(career: Career, uid: number, rig: RigId): RigPaintButton {
  return { label: t('rigLook.open'), look: lookOf(career.looks, uid), rigLabel: tDynamic(`report.rig.${rig}`) };
}

/** One rig's line on the fleet report: its off-screen well, or what it cost stacked. */
function fleetLine(career: Career, r: FleetResult, f: Formatter): string {
  const name = rigName(career.looks, r.uid);
  if (r.callout) return t('career.fleet.report.callout', { name });
  if (!r.well) return t('career.fleet.report.stacked', { name, money: f.money(-r.stackedDollars) });
  const w = r.well;
  const well = wellNameOf(w.wellId);
  const money = w.profit < 0 ? f.money(w.profit) : `+${f.money(w.profit)}`;
  const rep = w.reputationChange > 0 ? `+${num(w.reputationChange)}` : num(w.reputationChange);
  const parts = [t(w.outcome === 'lost' ? 'career.fleet.report.lost' : 'career.fleet.report.well', { name, well, money, rep })];
  // A call-out: the player killed its kick in the chair.
  if (w.chair) parts.push(t(r.writeUps > 0 ? 'career.fleet.report.chairWriteUp' : 'career.fleet.report.chair'));
  else if (r.kicks > 0) parts.push(t(r.writeUps > 0 ? 'career.fleet.report.writeUp' : 'career.fleet.report.kick'));
  if (w.lostTime > 0) parts.push(t('career.fleet.report.lostTime'));
  else if (w.recordables > 0) parts.push(t('career.fleet.report.recordable'));
  // The rig's own crew learns off screen too.
  if ((r.crewStar ?? 0) > 0) parts.push(t('career.fleet.report.crewUp'));
  if ((r.crewStar ?? 0) < 0) parts.push(t('career.fleet.report.crewDown'));
  return parts.join(' ');
}

/** The lease name for a logged well id ("ossara-02~seed"), or the id itself if its template is gone. */
function wellNameOf(wellId: string): string {
  const [templateId, seed] = wellId.split('~');
  const template = templateById(templateId ?? '');
  return template && seed !== undefined ? wellName(generateWell(template, seed)) : wellId;
}

/**
 * The rig the shop and the Crew card fit out: the one the player sits in, or
 * (Rig manager) a stacked fleet rig picked on the screen. A fleet rig that
 * has gone to work, or been sold, falls back to the player's own.
 */
interface FitTarget {
  uid: number;
  rig: RigId;
  upgrades: OwnedUpgrade[];
  crew: CrewSkill;
  /** True for a fleet rig. */
  fleet: boolean;
}

function fitTarget(career: Career, uid: number | null): FitTarget {
  const there = rankOf(career) === 'manager' ? career.fleet.find((r) => r.uid === uid && r.job === null) : undefined;
  if (there) return { uid: there.uid, rig: there.rig, upgrades: there.upgrades, crew: there.crew, fleet: true };
  return { uid: career.rigUid, rig: career.rig, upgrades: career.upgrades, crew: career.crew, fleet: false };
}

/** The Fitting out picker: the player's rig and each stacked fleet rig, or null without one. */
function fittingPicker(career: Career, target: FitTarget): CareerView['fitting'] {
  if (rankOf(career) !== 'manager') return null;
  const stacked = career.fleet.filter((r) => r.job === null);
  if (stacked.length === 0) return null;
  const mine = { uid: career.rigUid, name: t('career.fit.yours', { name: rigName(career.looks, career.rigUid) }), selected: !target.fleet };
  return {
    label: t('career.fit.label'),
    rigs: [mine, ...stacked.map((r) => ({ uid: r.uid, name: rigName(career.looks, r.uid), selected: target.uid === r.uid }))],
  };
}

/** Where the kit goes when the player moves, and what top-tier kit costs to run. */
function kindLine(id: UpgradeId, fleet: boolean, f: Formatter): string {
  const kind = KIT_DATA[id].kind === 'travels' ? t(fleet ? 'career.shop.travelsFleet' : 'career.shop.travels') : t('career.shop.rigKit');
  const upkeep = KIT_DATA[id].upkeepPerDay;
  return upkeep ? t('career.shop.upkeep', { kind, money: f.money(upkeep) }) : kind;
}

function shopItems(career: Career, f: Formatter, target: FitTarget): ShopItem[] {
  // Kit that only fits a bigger rig (the high-temperature MWD) isn't offered on a small one.
  return UPGRADES.filter((id) => kitFits(id, target.rig)).map((id) => {
    const owned = target.upgrades.find((u) => u.id === id) ?? null;
    const button = (secondHand: boolean): ShopButton => {
      const price = kitPrice(id, secondHand);
      return {
        label: t(secondHand ? 'career.shop.buySecondHand' : 'career.shop.buyNew', { price: f.money(price) }),
        price,
        affordable: career.money >= price,
      };
    };
    return {
      id,
      name: tDynamic(`upgrade.${id}.name`),
      effect: tDynamic(`upgrade.${id}.effect`),
      kind: kindLine(id, target.fleet, f),
      owned: owned ? t(owned.secondHand ? 'career.shop.ownedSecondHand' : 'career.shop.owned') : null,
      buyNew: owned && !owned.secondHand ? null : button(false),
      buySecondHand: owned ? null : button(true),
    };
  });
}

/** Every rig some rank may own, but the one Sundog has. */
function rigOffers(career: Career, f: Formatter): RigOfferView[] {
  const all = [...new Set(RANKS.flatMap((rank) => rigsFor(rank)))].filter((rig) => rig !== career.rig);
  return all.map((rig) => {
    const opensAt = RANKS.find((rank) => rigsFor(rank).includes(rig));
    const allowed = rigsFor(rankOf(career)).includes(rig);
    const cost = rigCost(career, rig);
    return {
      rig,
      title: tDynamic(`report.rig.${rig}`),
      facts: t(cost < 0 ? 'career.rig.factsBack' : 'career.rig.facts', {
        price: f.money(RIGS[rig].price),
        tradeIn: f.money(tradeIn(career)),
        current: tDynamic(`career.rig.${career.rig}`),
        cost: f.money(Math.abs(cost)),
      }),
      work: rigWork(rig),
      buy: allowed
        ? { label: t('career.rig.buy', { rig: tDynamic(`career.rig.${rig}`) }), price: cost, affordable: canPayForRig(career, rig) }
        : null,
      addToFleet: fleetButton(career, rig, f),
      note: [
        allowed || !opensAt ? t('career.rig.kitNote') : t('career.rig.opensAt', { rank: tDynamic(`career.rank.${opensAt}`) }),
        // One sentence for everything built in: "Comes with its own autodriller, iron roughneck and gas detector, new."
        ...(RIGS[rig].comesWith?.length
          ? [t('career.rig.comesWith', { kit: LIST.format(RIGS[rig].comesWith!.map((id) => tDynamic(`upgrade.${id}.name`).toLowerCase())) })]
          : []),
      ].join(' '),
    };
  });
}

/** The wells made for a rig, counted region by region: "Its own wells: 4 types in Esker Plains and 3 types in Fireweed Basin." */
function rigWork(rig: RigId): string {
  const regions = Object.entries(TEMPLATES)
    .map(([region, list]) => ({ region, n: list.filter((x) => x.rig === rig).length }))
    .filter((x) => x.n > 0);
  if (regions.length === 0) return '';
  return t('career.rig.work', { wells: LIST.format(regions.map((x) => t('career.rig.workIn', { n: num(x.n), region: tDynamic(`region.${x.region}`) }))) });
}

/** A Rig manager with a free fleet slot can buy a rig outright into the fleet. */
function fleetButton(career: Career, rig: RigId, f: Formatter): ShopButton | null {
  if (rankOf(career) !== 'manager' || !careerTuning.rigs.manager.includes(rig) || 1 + career.fleet.length >= fleetSlots(career)) return null;
  const price = RIGS[rig].price;
  return { label: t('career.rig.addFleet', { price: f.money(price) }), price, affordable: career.money >= price };
}

/** Joins kit names, or regions, the Canadian English way: "a, b and c". */
const LIST = new Intl.ListFormat('en-CA', { style: 'long', type: 'conjunction' });

function offerCard(career: Career, offer: Offer, f: Formatter): OfferCard {
  const take = playerCanDrill(career, offer);
  // A well only a fleet rig can drill shows the rig it was planned for.
  const template = templateById(offer.templateId);
  const well = take || !template ? wellForOffer(career, offer) : generateWell(template, offer.wellSeed);
  const sends = idleRigsFor(career, offer).map((r) => {
    const name = rigName(career.looks, r.uid);
    return { uid: r.uid, name, label: t('career.fleet.send', { name }) };
  });
  const twist = twistLine(well, f);
  return {
    take,
    // A pad is drilled from the chair, so it can't be sent: the player moves to a rig that can drill it.
    takeNote: take ? null : t(offer.pad ? 'career.offer.padMove' : 'career.offer.fleetOnly'),
    send: sends,
    offer,
    title: wellName(well),
    facts: t(`career.offer.facts${wellKind(well)}`, {
      region: tDynamic(`region.${well.region}`),
      td: f.full(f.depth, well.tdFt),
      rig: tDynamic(`report.rig.${well.rig}`),
    }),
    pay: payLine(well, offer.contracts, f),
    risk: riskLine(well),
    // A fleet rig's crew drills the plain job: the term is the player's.
    twist: twist && sends.length > 0 ? `${twist} ${t('career.twist.yours')}` : twist,
    pad: offer.loan ? t('career.offer.loan', { rig: tDynamic(`career.rig.${offer.loan}`), excess: f.money(RIGS[offer.loan].price * economy.blowout.loanExcessShare) }) : padLine(offer, f),
  };
}

/** The Hands card: Sundog's four named hands, in role order, and who has moved on. */
function handsCard(career: Career): CareerView['hands'] {
  const list = career.hands.crew.map((h): HandCard => {
    const word = trustWord(h.trust);
    const trait = h.trait === null ? t('hand.trait.none') : traitWorks(h) ? tDynamic(`hand.trait.${h.trait}`) : t('hand.trait.idle', { trait: tDynamic(`hand.trait.${h.trait}`) });
    return {
      id: h.name,
      name: t('hand.title', { name: tDynamic(`hand.${h.name}`), role: tDynamic(`speaker.${h.role}`).toLowerCase() }),
      trust: tDynamic(`hand.word.${word}`),
      word,
      trait,
      line: t('hand.said', { line: tDynamic(lineFor(h, career.log)) }),
    };
  });
  const gone = career.hands.movedOn;
  const movedOn =
    gone.length === 0
      ? null
      : t('hand.movedOn', { names: gone.map((m) => t('hand.movedOnOne', { name: tDynamic(`hand.${m.name}`), date: dateText(m.day) })).join('; ') });
  return { list, movedOn };
}

/** The Crew card: a Toolpush's crew, how close the next star is, and the crews for hire. */
function crewCard(career: Career, f: Formatter, target: FitTarget): CareerView['crew'] {
  const hires: Hire[] = crewHires(career, target.uid);
  if (hires.length === 0) return null;
  const crew = target.crew;
  const need = crewTuning.starAfterWells;
  const progress =
    crew.stars >= 5 ? t('career.crew.top') : t('career.crew.clean', { n: num(crew.cleanWells), need: num(need) });
  const about = tDynamic(`career.crew.about.${crew.stars}`);
  return {
    line: target.fleet
      ? t('career.crew.fleetLine', { name: rigName(career.looks, target.uid), stars: num(crew.stars), about, progress })
      : t('career.crew.line', { stars: num(crew.stars), about, progress }),
    note: t(target.fleet ? 'career.crew.fleetNote' : 'career.crew.note'),
    hires: hires.map((h, index) => ({
      index,
      title: t('career.crew.hire.title', { n: num(index + 1), stars: num(h.stars) }),
      facts: t('career.crew.hire.facts', { wage: wageText(h.wageDollarsPerDay, f) }),
      about: tDynamic(`career.crew.about.${h.stars}`),
    })),
  };
}

function wageText(dollars: number, f: Formatter): string {
  if (dollars === 0) return t('career.crew.wage.same');
  return t(dollars > 0 ? 'career.crew.wage.more' : 'career.crew.wage.less', { money: f.money(Math.abs(dollars)) });
}

/** What a pad offer means: how many wells, the walk and the bonus; later, which well this is. */
function padLine(offer: Offer, f: Formatter): string | null {
  const pad = offer.pad;
  if (!pad) return null;
  if (pad.well > 1) return t('career.offer.padWell', { well: num(pad.well), wells: num(pad.wells) });
  return t('career.offer.pad', {
    wells: num(pad.wells),
    hours: num(careerTuning.pads.walkHours),
    bonus: f.money(careerTuning.pads.bonusDollars),
  });
}

/**
 * What a well should make on each contract, the plan screen's own estimate at
 * par on the well's default plan: "At par, 14.4 h: daywork $24,000, footage $22,000".
 */
function payLine(well: WellSpec, contracts: readonly ContractType[], f: Formatter): string {
  const plans = contracts.map((contract) => makePlan(well, { ...defaultChoices(well), contract }));
  const pay = plans.map((plan) => t('career.offer.payOne', { contract: tDynamic(`contract.${plan.contract}`).toLowerCase(), profit: f.money(Math.round(parProfit(well, plan) / 1000) * 1000) }));
  return t('career.offer.pay', { hours: t('plan.hours', { hours: num(plans[0]?.parHours ?? 0, 1) }), pay: pay.join(', ') });
}

/** The forecast's one or two biggest risks, or that it flags nothing. */
function riskLine(well: WellSpec): string {
  const risks = risksOf(well).slice(0, careerTuning.board.risks.most);
  if (risks.length === 0) return t('career.offer.riskNone');
  return t('career.offer.risk', { risks: risks.map((id) => tDynamic(`career.risk.${id}`)).join(', ') });
}

/**
 * Something to beat and something to reach, for the report of a career well
 * just paid in: the player's best pay in this region (or a new best), a run of
 * wells with nobody hurt, and how far the next rank is. All of it is read from
 * the career log, so there is nothing new to save. Fleet wells don't count.
 */
export function aheadLines(career: Career, wellId: string, promotedTo: RankId | null, f: Formatter): RunLine[] {
  const own = career.log.filter((w) => !w.offScreen);
  const at = own.map((w) => w.wellId).lastIndexOf(wellId);
  const well = own[at];
  const regionId = regionOf(wellId);
  if (!well || !regionId) return [];
  const region = tDynamic(`region.${regionId}`);
  const made = well.outcome === 'handedOver' ? well.profit : -Infinity;
  const before = Math.max(-Infinity, ...own.slice(0, at).filter((w) => w.outcome === 'handedOver' && regionOf(w.wellId) === regionId).map((w) => w.profit));
  const lines: RunLine[] = [];
  if (before === -Infinity) {
    if (made > 0) lines.push({ chip: null, text: t('ahead.first', { region, money: f.money(made) }) });
  } else if (made > before) lines.push({ chip: t('ahead.newBest'), text: t('ahead.beat', { region, money: f.money(before) }) });
  else if (before > 0) lines.push({ chip: null, text: t('ahead.toBeat', { region, money: f.money(before) }) });
  // Wells in a row, this one back: handed over with no recordable or worse.
  const safe = at - own.slice(0, at + 1).map((w) => w.outcome === 'handedOver' && w.recordables === 0 && w.lostTime === 0).lastIndexOf(false);
  if (safe >= STREAK_FROM) lines.push({ chip: null, text: t('ahead.streak', { n: num(safe) }) });
  if (promotedTo) lines.push({ chip: t('ahead.promoted'), text: t('career.change.promoted', { rank: tDynamic(`career.rank.${promotedTo}`) }) });
  const next = promotedTo ? '' : nextRankLine(career);
  if (next) lines.push({ chip: null, text: next });
  return lines;
}
/** The region a logged well was in, from its template (undefined for one no longer in the game). */
function regionOf(wellId: string): string | undefined {
  return templateById(wellId.split('~')[0] ?? '')?.region;
}
/** Wells in a row with nobody hurt before the report mentions it. */
const STREAK_FROM = 3;

/** "To Driller: 2 of 3 wells handed over, reputation 25." Empty at the top of the ladder. */
function nextRankLine(career: Career): string {
  const p = promotionProgress(career);
  if (!p) return '';
  const needs = [t('ahead.rank.wells', { have: num(Math.min(p.wells.have, p.wells.need)), need: num(p.wells.need) })];
  // Only what's still missing, so the line says what to go and do.
  if (p.reputation.have < p.reputation.need) needs.push(t('ahead.rank.reputation', { need: num(p.reputation.need) }));
  if (p.kicksKilledCleanly.have < p.kicksKilledCleanly.need) needs.push(t('ahead.rank.kicks', { need: num(p.kicksKilledCleanly.need) }));
  return t('ahead.rank', { rank: tDynamic(`career.rank.${p.rank}`), needs: needs.join(', ') });
}

/** The Overview's record: reputation, what the next rank needs, and the safety record. */
function recordOf(career: Career): CareerRecord {
  const p = promotionProgress(career);
  const rank = p ? tDynamic(`career.rank.${p.rank}`) : '';
  const repNeed = p?.reputation.need || null;
  const days = daysSinceLostTime(career);
  const { lostTime, recordables, nearMisses } = career.safety;
  const of = (have: number, need: number): string => t('career.record.of', { have: num(have), need: num(need) });
  const count = (label: string, n: number) => ({ label, value: num(n), clear: n === 0 });
  return {
    reputation: { value: of(career.reputation, 100), have: career.reputation, need: repNeed, note: repNeed === null ? '' : t('career.record.repNeed', { rank, need: num(repNeed) }) },
    next: p && {
      rank,
      needs: [
        { label: t('career.record.wells'), ...p.wells },
        { label: t('career.record.kicks'), ...p.kicksKilledCleanly },
      ]
        .filter((n) => n.need > 0)
        .map((n) => ({ ...n, have: Math.min(n.have, n.need), value: of(n.have, n.need) })),
    },
    safety: {
      counts: [count(t('career.record.lostTime'), lostTime), count(t('career.record.recordables'), recordables), count(t('career.record.nearMisses'), nearMisses)],
      note: [days === null ? '' : days === 1 ? t('plan.safety.oneDay') : t('plan.safety.days', { days: num(days) }), safetyStreak(career)].filter(Boolean).join(' '),
    },
  };
}

/** "Last well: +$45,210, reputation +7." plus interest and a promotion. */
function changeLine(change: CareerChange, f: Formatter): string {
  if (change.breakup) {
    const others = change.fleet.filter((r) => r.well).length;
    return [
      t(change.breakup.iceRoad ? 'career.change.iceRoad' : 'career.change.breakup', { days: num(change.breakup.days), money: f.money(change.breakup.dollars) }),
      ...(change.interest > 0 ? [t('career.change.interest', { money: f.money(change.interest) })] : []),
      ...(others > 0 ? [t(others === 1 ? 'career.change.fleetOne' : 'career.change.fleetMany', { n: num(others) })] : []),
    ].join(' ');
  }
  // The player's own well: the fleet's go in the log after it. (A call-out's change has only the fleet's.)
  const last = change.well ?? change.career.log[change.career.log.length - 1];
  const profit = last?.profit ?? 0;
  const parts = [
    t('career.change', {
      money: profit < 0 ? f.money(profit) : `+${f.money(profit)}`,
      reputation: change.reputationChange > 0 ? `+${num(change.reputationChange)}` : num(change.reputationChange),
    }),
  ];
  if (change.reputationTapered) parts.push(t('career.change.repTop', { n: num(change.reputationTapered) }));
  if (change.reputationCushioned) parts.push(t('career.change.repCushion', { n: num(change.reputationCushioned) }));
  if (change.healed) {
    const wells = num(careerTuning.safetyHeal.wells);
    parts.push(change.healed.reputation > 0 ? t('career.change.healed', { wells, n: num(change.healed.reputation) }) : t('career.change.healedMisses', { wells }));
  }
  if (change.interest > 0) parts.push(t('career.change.interest', { money: f.money(change.interest) }));
  if (change.padBonus > 0) parts.push(t('career.change.padBonus', { money: f.money(change.padBonus) }));
  if (change.walking) parts.push(t('career.change.walking', { hours: num(careerTuning.pads.walkHours) }));
  if (change.crewStar > 0) parts.push(t('career.change.crewUp', { stars: num(change.career.crew.stars) }));
  if (change.crewStar < 0) parts.push(t('career.change.crewDown', { stars: num(change.career.crew.stars) }));
  const others = change.fleet.filter((r) => r.well).length;
  if (others > 0) parts.push(t(others === 1 ? 'career.change.fleetOne' : 'career.change.fleetMany', { n: num(others) }));
  if (change.promotedTo) parts.push(t('career.change.promoted', { rank: tDynamic(`career.rank.${change.promotedTo}`) }));
  if (change.legend) parts.push(t('career.change.legend', { name: tDynamic(`legend.${change.legend}`) }));
  // Bev at dispatch says who has moved on (docs/rules/CREW.md, section 3).
  for (const q of change.quit ?? []) parts.push(t('hand.quit', { name: tDynamic(`hand.${q.name}`), replacement: tDynamic(`hand.${q.replacedBy}`) }));
  return parts.join(' ');
}

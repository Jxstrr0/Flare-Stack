// The career screen (plan v2.1, Career and Ranks; milestone 6): Sundog's
// money, reputation and safety record, how far the next promotion is, what
// the last well did, and the job board. Opened from the pause card's Career
// button, and after a career well's report.
//
// Before a career starts it says what one is and offers to start it; the tour
// on screen carries on as free play until a well is taken off the board.
// The words come from careerview.ts; this file only lays them out.

import { t, tDynamic } from '../data/strings';
import type { CareerChange, Offer, ShopRefusal, UpgradeId } from '../game/career';
import type { FleetRefusal } from '../game/fleet';
import type { CompanyRefusal, SponsorId } from '../game/company';
import type { RigId } from '../sim/data';
import { WELL_CHOICES, type Session, type WellChoice } from '../game/session';
import { careerView, type CareerRecord, type CareerView, type RigPaintButton, type ShopButton } from './careerview';
import { picture, type PictureKind } from './pictures';
import { createRigLookCard } from './rigLook';
import { defaultRigName, type RigLook } from '../game/rigLook';
import { countTo } from './motion';
import { el, setData, setText } from './dom';
import { formatter } from './format';
import { createCareerMap } from './careermap';
import { backButton, createTabs } from './menu';

/** The career screen's sections. */
type CareerTab = 'overview' | 'shop' | 'rigs' | 'crew' | 'job';

export interface CareerScreen {
  root: HTMLElement;
  /** Shows the screen (open) or hides it. Cheap to call every frame: it redraws only on a change. */
  /** `onJobs`: opens on the Jobs tab, for the way there from a finished well. */
  show(session: Session, open: boolean, change: CareerChange | null, onJobs?: boolean): void;
}

export interface CareerHooks {
  onStart: () => void;
  onTake: (offer: Offer) => void;
  onClose: () => void;
  /** Buys an upgrade for rig `uid` (the player's, or a Rig manager's stacked fleet rig); null when it went through. */
  onBuyKit: (id: UpgradeId, secondHand: boolean, uid: number) => ShopRefusal | 'none' | 'busy' | null;
  /** Moves Sundog to another rig; null when it went through. */
  onBuyRig: (rig: RigId) => ShopRefusal | null;
  /** Walks away from the pad part-way. */
  onQuitPad: () => void;
  /** Hires crew `index` off the Crew card, for rig `uid` (the player's, or a stacked fleet rig). */
  onHireCrew: (index: number, uid: number) => void;
  /** Rig manager: sends an offer to a stacked fleet rig; null when it went through. */
  onSendOffer: (offer: Offer, uid: number) => FleetRefusal | null;
  /** Rig manager: buys a rig into the fleet; null when it went through. */
  onBuyFleetRig: (rig: RigId) => FleetRefusal | null;
  /** Rig manager: sells a stacked fleet rig; null when it went through. */
  onSellFleetRig: (uid: number) => FleetRefusal | null;
  /** Rig manager: moves to a stacked fleet rig for the next well; null when it went through. */
  onSitIn: (uid: number) => FleetRefusal | null;
  /** Rig manager: takes the chair on a fleet rig's call-out. */
  onTakeChair: () => void;
  /** Rig manager: leaves the call-out to the rig's crew. */
  onLeaveCallout: () => void;
  /** Plays the finale again (its button shows once it has played). */
  onFinale: () => void;
  /** Waits out spring breakup: the calendar moves to the day the bans come off. */
  onWaitBreakup: () => void;
  /** Saves rig `uid`'s name and paint (looks only). */
  onRigLook: (uid: number, look: RigLook) => void;
  /** Rig manager: builds the training yard; null when it went through. */
  onBuildYard: () => CompanyRefusal | 'none' | null;
  /** Rig manager: signs or stops a community sponsorship; null when it went through. */
  onSponsor: (id: SponsorId, keep: boolean) => CompanyRefusal | 'none' | null;
}

/** Set once the player has read the career screen's first-time card. */
const CAREER_HELP_KEY = 'flarestack.careerHelp.v1';

function readHelp(): boolean {
  try {
    return localStorage.getItem(CAREER_HELP_KEY) === '1';
  } catch {
    return false;
  }
}

/** How long a "Tap again to pay" waits for the second tap, ms. */
const CONFIRM_MS = 4000;
/** One sooner than this is the tail of a double tap: the question hasn't been read yet. */
const TAP_AGAIN_MS = 400;

/** What a tap on a two-tap button does: asks, pays, or nothing (too soon after the asking). */
export function confirmTap(askedAt: number | null, now: number): 'ask' | 'tooSoon' | 'pay' {
  if (askedAt === null || now > askedAt + CONFIRM_MS) return 'ask';
  return now < askedAt + TAP_AGAIN_MS ? 'tooSoon' : 'pay';
}

/** A card's picture (src/ui/pictures.ts) as a list to spread into its parts: empty when there's none yet. */
function pic(kind: PictureKind, id: string): HTMLElement[] {
  const p = picture(kind, id);
  return p ? [p] : [];
}

export function createCareerScreen(hooks: CareerHooks): CareerScreen {
  const title = el('h2', { id: 'career-title', class: 'overlay__title menu-page__title', tabindex: -1 });

  // Before a career: what it is, and the button to start one.
  const startText = el('p', { class: 'overlay__note' }, [t('career.start.text')]);
  const startNote = el('p', { class: 'overlay__fine' }, [t('career.start.note')]);
  const startButton = el('button', { class: 'big-button', type: 'button' }, [t('career.start.button')]);
  startButton.addEventListener('click', () => hooks.onStart());
  const intro = el('div', { class: 'career__intro' }, [startText, startButton, startNote]);

  // A career: the last well, the numbers, the board and what's still to come.
  const change = el('p', { class: 'career__change', role: 'status', hidden: true });
  const moneyLabel = el('dt');
  const moneyValue = el('dd', { class: 'career__money' });
  // The record: reputation, the next rank and the safety record, a tile each.
  const recordTitle = el('h3', { class: 'overlay__subtitle' }, [t('career.record')]);
  const record = el('div', { class: 'record' });
  // Spring breakup (docs/rules/SEASONS.md).
  const breakupLine = el('p', { class: 'overlay__note', hidden: true });
  const breakupBox = el('div', { class: 'career__buys', hidden: true });
  const boardTitle = el('h3', { class: 'overlay__subtitle' }, [t('career.board')]);
  const board = el('ul', { class: 'career__board' });
  const empty = el('p', { class: 'overlay__note', hidden: true });
  // An empty board always shows a way on, right under it (Kelbo, 20 Dec 2026:
  // "how to advance from here? no work? no skip option?"): breakup's or the
  // ice road's Wait button (the same one Overview has), and a jump to the Rigs
  // tab for a rig that has work.
  const emptyWays = el('div', { class: 'career__buys', hidden: true });
  const toRigs = el('button', { class: 'choice career__buy', type: 'button' }, [t('career.board.toRigs')]);
  toRigs.addEventListener('click', () => tabs.select('rigs', true));
  // Mid-way through a career well the board is for the next one: no taking a new well to escape this one.
  const busy = el('p', { class: 'overlay__note', hidden: true }, [t('career.board.busy')]);
  // On a pad: where it stands, and walking away from it (two taps, like a purchase).
  const padLine = el('p', { class: 'overlay__note', hidden: true });
  const padQuit = el('button', { class: 'choice career__buy', type: 'button', hidden: true });
  let padQuitLabel = '';
  let padQuitAskedAt: number | null = null;
  padQuit.addEventListener('click', () => {
    const tap = confirmTap(padQuitAskedAt, performance.now());
    if (tap === 'ask') {
      padQuitAskedAt = performance.now();
      setText(padQuit, t('career.pad.confirm'));
    }
    if (tap !== 'pay') return;
    padQuitAskedAt = null;
    hooks.onQuitPad();
  });
  // The hands (docs/rules/CREW.md): Sundog's four named hands, their trust as a word, trait and line.
  const handsTitle = el('h3', { class: 'overlay__subtitle' }, [t('career.hands')]);
  const handsNote = el('p', { class: 'overlay__fine' }, [t('career.hands.note')]);
  const handsList = el('ul', { class: 'career__board' });
  const handsGone = el('p', { class: 'overlay__fine', hidden: true });
  // The Crew card (Toolpush and up): the crew, and crews for hire (two taps each).
  const crewTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('career.crew')]);
  const crewLine = el('p', { class: 'career__line', hidden: true });
  const crewNote = el('p', { class: 'overlay__fine', hidden: true });
  const crewStatus = el('p', { class: 'career__status', role: 'status' });
  const crewList = el('ul', { class: 'career__board', hidden: true });
  const mapTitle = el('h3', { class: 'overlay__subtitle' }, [t('career.map')]);
  const map = createCareerMap();
  // The shop: each buy takes two taps, so a stray tap never spends money.
  const shopTitle = el('h3', { class: 'overlay__subtitle' }, [t('career.shop')]);
  const shopNote = el('p', { class: 'overlay__fine' }, [t('career.shop.note')]);
  const shopStatus = el('p', { class: 'career__status', role: 'status' });
  const shop = el('ul', { class: 'career__board' });
  // What's already on the rig, in short rows under what's for sale.
  const haveTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('career.shop.have')]);
  const have = el('ul', { class: 'career__board career__have' });
  // Rig manager: which rig the shop and the Crew card fit out (theirs or a stacked fleet rig).
  const fittingLabel = el('p', { id: 'career-fitting', class: 'career__line', hidden: true });
  const fitting = el('div', { class: 'career__buys', role: 'group', 'aria-labelledby': 'career-fitting', hidden: true });
  // The fleet (Rig manager): what each rig did during the last well, and every rig Sundog owns.
  const fleetReportTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('career.fleet.report')]);
  const fleetReport = el('ul', { class: 'overlay__kicks', hidden: true });
  const fleetTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('career.fleet.title')]);
  const fleetLine = el('p', { class: 'overlay__fine', hidden: true });
  const fleetStatus = el('p', { class: 'career__status', role: 'status' });
  const fleetList = el('ul', { class: 'career__board', hidden: true });
  // A fleet rig's call-out (Rig manager): its kick waits on the player.
  const calloutTitle = el('h3', { class: 'overlay__subtitle' });
  const calloutLine = el('p', { class: 'overlay__note' });
  const calloutTake = el('button', { class: 'big-button', type: 'button' });
  calloutTake.addEventListener('click', () => hooks.onTakeChair());
  const calloutLeave = el('button', { class: 'choice', type: 'button' });
  calloutLeave.addEventListener('click', () => hooks.onLeaveCallout());
  const callout = el('section', { class: 'career__callout', hidden: true, 'aria-labelledby': 'career-callout' }, [
    calloutTitle,
    calloutLine,
    el('div', { class: 'career__buys' }, [calloutTake, calloutLeave]),
  ]);
  calloutTitle.id = 'career-callout';
  // The Legend wells board (Rig manager, docs/rules/LEGENDS.md): above the regular offers.
  const legendsTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('career.legends.title')]);
  const legendsLine = el('p', { class: 'overlay__fine', hidden: true });
  const legendsList = el('ul', { class: 'career__board', hidden: true });
  const finaleButton = el('button', { class: 'choice', type: 'button', hidden: true });
  finaleButton.addEventListener('click', () => hooks.onFinale());
  let legendOffers: (Offer | null)[] = [];
  // The Company card (Rig manager): the training yard and the sponsorships.
  const companyTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('career.company')]);
  const companyLine = el('p', { class: 'overlay__fine', hidden: true });
  const companyStatus = el('p', { class: 'career__status', role: 'status' });
  const companyList = el('ul', { class: 'career__board', hidden: true });
  const rigsTitle = el('h3', { class: 'overlay__subtitle' }, [t('career.rigs')]);
  const daysOff = el('p', { class: 'career__line career__fine', hidden: true });
  const rigStatus = el('p', { class: 'career__status', role: 'status' });
  const rigs = el('ul', { class: 'career__board' });
  // The Name and paint card (src/ui/rigLook.ts), over the career screen.
  const rigLookCard = createRigLookCard();
  const sheet = el('div', { class: 'overlay__card career__card' });
  // The first time a player has a career: a short card on the Overview on how
  // the screen works (the tabs, the job board, crew pace, spring breakup),
  // until they tap Got it. One line that opens. Kept for the player (localStorage), not the save, like the
  // toolpush's tips: a second career doesn't need it again.
  const helpOk = el('button', { class: 'choice career__help-ok', type: 'button' }, [t('career.help.ok')]);
  const help = el('section', { class: 'career__help', 'aria-labelledby': 'career-help-title', hidden: true }, [
    el('details', { class: 'career__help-more' }, [
      el('summary', { class: 'career__help-title', id: 'career-help-title' }, [t('career.help.title')]),
      el('ul', { class: 'career__help-list' }, (['jobs', 'spend', 'pace', 'breakup'] as const).map((line) => el('li', {}, [t(`career.help.${line}`)]))),
    ]),
    helpOk,
  ]);
  let helpRead = readHelp();
  helpOk.addEventListener('click', () => {
    helpRead = true;
    help.hidden = true;
    try {
      localStorage.setItem(CAREER_HELP_KEY, '1');
    } catch {
      // Storage blocked: the card just shows again next visit.
    }
  });
  // Between wells, one clear way on, at the foot of the card: straight to the
  // Jobs tab (hidden there, and mid-well, when the board is only a look).
  const nextJob = el('button', { class: 'big-button career__next', type: 'button' }, [t('career.nextJob')]);
  nextJob.addEventListener('click', () => tabs.select('job', true));
  const foot = el('div', { class: 'career__foot' }, [nextJob]);
  let nextJobAllowed = false;
  // The career screen in sections (Kelbo, 20 Dec 2026: "make sections in the
  // menu so it's not ... scrolling long pages"). The rank, the date, the money
  // and the tabs stay put at the top of the card, and the way to the next job
  // at its foot; one tab at a time scrolls between them, Settings-style:
  // Overview (what the last well did, a fleet rig's call-out, the record),
  // Shop, Rigs, Crew and Jobs. On a wide screen the tabs stand down the left.
  // Every well so far, folded away under the record.
  const pastTitle = el('summary', {});
  const pastSum = el('p', { class: 'overlay__fine' });
  const pastList = el('ul', { class: 'report__kicks' });
  const past = el('details', { class: 'report__explainer', hidden: true }, [pastTitle, pastSum, pastList]);
  const tabs = createTabs<CareerTab>(
    'career',
    t('career.tabs'),
    [
      { id: 'overview', label: t('career.tab.overview'), content: [help, callout, breakupLine, breakupBox, recordTitle, record, daysOff, fleetReportTitle, fleetReport, finaleButton, mapTitle, map.root, past] },
      { id: 'shop', label: t('career.tab.shop'), content: [shopTitle, shopNote, fittingLabel, fitting, shopStatus, shop, haveTitle, have] },
      { id: 'rigs', label: t('career.tab.rigs'), content: [rigsTitle, rigStatus, rigs, fleetTitle, fleetLine, fleetList, companyTitle, companyLine, companyStatus, companyList] },
      { id: 'crew', label: t('career.tab.crew'), content: [handsTitle, handsNote, handsList, handsGone, crewTitle, crewLine, crewNote, crewStatus, crewList] },
      { id: 'job', label: t('career.tab.job'), content: [legendsTitle, legendsLine, legendsList, boardTitle, busy, padLine, padQuit, fleetStatus, board, empty, emptyWays] },
    ],
    () => {
      // A half-made purchase doesn't follow the player to another tab.
      disarm();
      toTop();
      showFoot();
    },
  );
  const showFoot = (): void => {
    foot.hidden = !nextJobAllowed || tabs.current() === 'job';
  };
  const scroller = el('div', { class: 'menu-panels career__scroll' }, [intro, change, ...tabs.panels.values()]);
  /** The top of the tab showing (with big text on a small phone the whole card scrolls instead). */
  const toTop = (): void => {
    scroller.scrollTop = sheet.scrollTop = 0;
  };
  const close = backButton(t('career.close'));
  close.addEventListener('click', () => hooks.onClose());
  const kicker = el('p', { class: 'career__kicker' });
  const money = el('dl', { class: 'career__purse' }, [moneyLabel, moneyValue]);
  sheet.append(el('header', { class: 'career__top' }, [close, el('div', { class: 'career__who' }, [title, kicker]), money]), tabs.list, scroller, foot);

  const root = el(
    'div',
    { class: 'overlay overlay--backdrop career', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'career-title', hidden: true },
    [sheet, rigLookCard.root],
  );

  let drawn = '';
  let offers: Offer[] = [];
  /** The rig the shop and Crew card fit out (null: the one the player sits in). A screen choice, not career state. */
  let fitUid: number | null = null;
  /** What the screen was last shown with, to draw it again after a screen-only choice. */
  let shown: Parameters<CareerScreen['show']> | null = null;
  let formatPrice: (b: ShopButton) => string = (b) => String(b.price);
  /** The buy button waiting for its second tap, and when it stops waiting. */
  let armed: { button: HTMLButtonElement; label: string; askedAt: number } | null = null;

  const disarm = (): void => {
    if (armed) setText(armed.button, armed.label);
    armed = null;
  };

  /** A shop button: first tap asks, second tap pays. Says why when it can't (refusal keys under `refused`). */
  function buyButton(
    spec: ShopButton,
    price: string,
    buy: () => ShopRefusal | FleetRefusal | CompanyRefusal | null,
    done: string,
    refused = 'career.shop.refused',
    status = shopStatus,
  ): HTMLButtonElement {
    const button = el('button', { class: 'choice career__buy', type: 'button', 'aria-disabled': spec.affordable ? undefined : 'true' }, [spec.label]);
    button.addEventListener('click', () => {
      if (!spec.affordable) {
        setText(status, t('career.shop.short'));
        return;
      }
      const tap = confirmTap(armed?.button === button ? armed.askedAt : null, performance.now());
      if (tap === 'tooSoon') return;
      if (tap === 'ask') {
        disarm();
        armed = { button, label: spec.label, askedAt: performance.now() };
        // A trade down pays Sundog, so there is no price to name.
        setText(button, spec.price < 0 ? t('career.rig.confirmTrade') : t('career.shop.confirm', { price }));
        return;
      }
      armed = null;
      const refusal = buy();
      setText(status, refusal ? tDynamic(`${refused}.${refusal}`) : done);
    });
    return button;
  }

  /** A rig's Name and paint button: opens the card, saves through the hook, and puts focus back on the button. */
  function paintButton(uid: number, spec: RigPaintButton): HTMLButtonElement {
    const button = el('button', { class: 'choice career__buy', type: 'button' }, [spec.label]);
    button.dataset.paintUid = String(uid);
    const back = (): void => {
      // The list may have been drawn again: find this rig's button afresh.
      requestAnimationFrame(() => (root.querySelector(`[data-paint-uid="${uid}"]`) as HTMLElement | null)?.focus({ preventScroll: true }));
    };
    button.addEventListener('click', () => {
      disarm();
      rigLookCard.show({
        uid,
        rigLabel: spec.rigLabel,
        look: spec.look,
        onSave(look) {
          hooks.onRigLook(uid, look);
          setText(rigStatus, t('rigLook.saved', { name: look.name || defaultRigName(uid) }));
          back();
        },
        onCancel: back,
      });
    });
    return button;
  }

  /** A tile of the record: its name and value, then whatever it measures. */
  const tile = (label: string, value: string, rest: HTMLElement[]): HTMLElement =>
    el('section', { class: 'record__tile' }, [
      el('p', { class: 'record__head' }, [el('span', { class: 'record__label' }, [label]), el('strong', { class: 'record__value' }, [value])]),
      ...rest,
    ]);
  /** A bar filled `have` of `of`, with a notch at `need`. The words beside it say the same. */
  const bar = (have: number, of: number, need: number | null = null): HTMLElement => {
    const fill = el('span', { class: 'record__fill' });
    fill.style.width = `${Math.min(100, (100 * have) / of)}%`;
    const notch = el('span', { class: 'record__notch', hidden: need === null });
    notch.style.left = `${(100 * (need ?? 0)) / of}%`;
    return el('span', { class: 'record__bar', 'aria-hidden': 'true' }, [fill, notch]);
  };
  const fine = (text: string): HTMLElement[] => (text ? [el('p', { class: 'overlay__fine' }, [text])] : []);

  function drawRecord(r: CareerRecord): void {
    record.replaceChildren(
      tile(t('career.record.reputation'), r.reputation.value, [bar(r.reputation.have, 100, r.reputation.need), ...fine(r.reputation.note)]),
      r.next
        ? tile(t('career.record.next'), r.next.rank, r.next.needs.flatMap((n) => [
            el('p', { class: 'record__need' }, [el('span', {}, [n.label]), el('span', {}, [n.value])]),
            bar(n.have, n.need),
          ]))
        : tile(t('career.record.next'), t('career.record.top'), fine(t('career.promotion.later'))),
      tile(t('career.record.safety'), '', [
        el('dl', { class: 'record__counts' }, r.safety.counts.map((c) =>
          el('div', { 'data-clear': c.clear ? 'true' : 'false' }, [el('dt', {}, [c.label]), el('dd', {}, [c.value])]),
        )),
        ...fine(r.safety.note),
      ]),
    );
  }

  function draw(view: CareerView, onWell: boolean): void {
    busy.hidden = !onWell;
    setText(title, view.title);
    change.hidden = view.change === null;
    setText(change, view.change ?? '');
    setData(change, 'promoted', view.promoted ? 'true' : 'false');
    setText(moneyLabel, view.money.label);
    // Money counts to its new value (a buy, a well's pay) rather than jumping.
    countTo(moneyValue, view.money.value);
    setData(moneyValue, 'level', view.money.level);
    setText(kicker, view.kicker);
    drawRecord(view.record);
    legendsTitle.hidden = legendsLine.hidden = legendsList.hidden = view.legends === null;
    setText(legendsLine, view.legends?.line ?? '');
    legendOffers = (view.legends?.wells ?? []).map((card) => card.offer);
    legendsList.replaceChildren(
      ...(view.legends?.wells ?? []).map((card, i) => {
        const go = (): void => {
          const offer = legendOffers[i];
          if (offer) hooks.onTake(offer);
        };
        // A leased rig costs money up front, so it takes two taps like any purchase.
        const take = card.lease
          ? buyButton(card.lease, formatPrice(card.lease), () => (go(), null), '', undefined, fleetStatus)
          : el('button', { class: 'choice career__take', type: 'button' }, [t('career.legends.take')]);
        if (!card.lease) take.addEventListener('click', go);
        take.hidden = onWell || !card.offer;
        return el('li', { class: 'career__offer', 'data-done': card.done ? 'true' : 'false' }, [
          el('span', { class: 'career__offer-title' }, [card.title]),
          el('span', { class: 'career__offer-facts' }, [card.facts]),
          el('span', { class: 'career__offer-facts' }, [card.state]),
          ...(card.pay ? [el('span', { class: 'career__offer-pay' }, [card.pay])] : []),
          ...(card.risk ? [el('span', { class: 'career__offer-facts' }, [card.risk])] : []),
          take,
        ]);
      }),
    );
    daysOff.hidden = view.daysOff === null;
    setText(daysOff, view.daysOff ?? '');
    // Between wells there's the Next job button; mid-well the screen is only a look.
    nextJobAllowed = !onWell;
    showFoot();
    past.hidden = view.past === null;
    setText(pastTitle, view.past?.title ?? '');
    setText(pastSum, view.past?.sum ?? '');
    pastList.replaceChildren(
      ...(view.past?.wells ?? []).map((w) => el('li', {}, [el('span', { class: 'report__grade', 'data-level': w.level }, [w.outcome]), el('span', {}, [w.line])])),
    );
    breakupLine.hidden = view.breakup === null;
    setText(breakupLine, view.breakup?.line ?? '');
    const wait = view.breakup?.wait;
    // Waiting out waits until the well on hand is finished; two taps, like a purchase.
    breakupBox.hidden = !wait || onWell;
    breakupBox.replaceChildren(...(wait && !onWell ? [buyButton(wait, formatPrice(wait), () => (hooks.onWaitBreakup(), null), view.breakup?.waited ?? t('career.breakup.waited'))] : []));
    finaleButton.hidden = view.finale === null;
    setText(finaleButton, view.finale ?? '');
    offers = view.offers.map((card) => card.offer);
    board.replaceChildren(
      ...view.offers.map((card, i) => {
        const take = el('button', { class: 'choice career__take', type: 'button', hidden: onWell || !card.take }, [t('career.offer.take')]);
        take.addEventListener('click', () => {
          const offer = offers[i];
          if (offer) hooks.onTake(offer);
        });
        // A Rig manager can send it to a stacked fleet rig instead, even mid-well.
        const sends = card.send.map((s) => {
          const button = el('button', { class: 'choice career__buy', type: 'button' }, [s.label]);
          button.addEventListener('click', () => {
            const offer = offers[i];
            if (!offer) return;
            const refusal = hooks.onSendOffer(offer, s.uid);
            setText(fleetStatus, refusal ? tDynamic(`career.fleet.refused.${refusal}`) : t('career.fleet.sent', { name: s.name }));
          });
          return button;
        });
        return el('li', { class: 'career__offer' }, [
          el('span', { class: 'career__offer-title' }, [card.title]),
          el('span', { class: 'career__offer-facts' }, [card.facts]),
          el('span', { class: 'career__offer-pay' }, [card.pay]),
          el('span', { class: 'career__offer-facts' }, [card.risk]),
          ...(card.twist ? [el('span', { class: 'career__offer-twist' }, [card.twist])] : []),
          ...(card.pad ? [el('span', { class: 'career__offer-facts' }, [card.pad])] : []),
          ...(card.takeNote ? [el('span', { class: 'career__offer-facts' }, [card.takeNote])] : []),
          take,
          ...(sends.length > 0 ? [el('div', { class: 'career__buys' }, sends)] : []),
        ]);
      }),
    );
    padLine.hidden = view.pad === null;
    setText(padLine, view.pad?.line ?? '');
    // Walking away waits until the well on hand is finished.
    padQuit.hidden = view.pad === null || onWell;
    padQuitLabel = view.pad?.quit ?? '';
    padQuitAskedAt = null;
    setText(padQuit, padQuitLabel);
    empty.hidden = view.empty === null;
    setText(empty, view.empty ?? '');
    const ways = view.empty === null || onWell ? [] : [...(wait ? [buyButton(wait, formatPrice(wait), () => (hooks.onWaitBreakup(), null), view.breakup?.waited ?? t('career.breakup.waited'), undefined, fleetStatus)] : []), toRigs];
    emptyWays.hidden = ways.length === 0;
    emptyWays.replaceChildren(...ways);
    disarm();
    // Fitting out (Rig manager): one pressed button per rig; the shop and Crew card follow it.
    const fit = view.fitting;
    fitting.hidden = fit === null;
    fittingLabel.hidden = fit === null;
    setText(fittingLabel, fit?.label ?? '');
    const fitFor = fit?.rigs.find((r) => r.selected)?.uid ?? view.rig.uid;
    fitting.replaceChildren(
      ...(fit
        ? [
            ...fit.rigs.map((r) => {
              const pick = el('button', { class: 'choice career__buy', type: 'button', 'aria-pressed': String(r.selected) }, [r.name]);
              pick.addEventListener('click', () => {
                // fitUid is in the screen's key, so showing it again draws it again.
                fitUid = r.uid;
                setText(shopStatus, '');
                if (shown) screen.show(...shown);
              });
              return pick;
            }),
          ]
        : []),
    );
    const forSale = view.shop.items.filter((item) => item.buyNew || item.buySecondHand);
    const owned = view.shop.items.filter((item) => !forSale.includes(item));
    haveTitle.hidden = owned.length === 0;
    have.replaceChildren(
      ...owned.map((item) =>
        el('li', { class: 'career__offer' }, [
          ...pic('kit', item.id),
          el('span', { class: 'career__offer-title' }, [item.name]),
          el('span', { class: 'career__offer-facts' }, [item.effect]),
          el('span', { class: 'career__offer-facts' }, [item.kind]),
        ]),
      ),
    );
    shop.replaceChildren(
      ...forSale.map((item) => {
        const buttons: HTMLElement[] = [];
        const done = t('career.shop.bought', { name: item.name });
        if (item.buyNew) buttons.push(buyButton(item.buyNew, formatPrice(item.buyNew), () => hooks.onBuyKit(item.id, false, fitFor), done));
        if (item.buySecondHand) {
          buttons.push(buyButton(item.buySecondHand, formatPrice(item.buySecondHand), () => hooks.onBuyKit(item.id, true, fitFor), done));
        }
        return el('li', { class: 'career__offer' }, [
          ...pic('kit', item.id),
          el('span', { class: 'career__offer-title' }, [item.name]),
          el('span', { class: 'career__offer-facts' }, [item.effect]),
          el('span', { class: 'career__offer-facts' }, [item.owned ? `${item.kind} · ${item.owned}` : item.kind]),
          ...(buttons.length > 0 ? [el('div', { class: 'career__buys' }, buttons)] : []),
        ]);
      }),
    );
    // The Company card: build the yard, sign or stop each sponsorship.
    const company = view.company;
    companyTitle.hidden = companyLine.hidden = companyList.hidden = company === null;
    setText(companyLine, company?.line ?? '');
    if (!company) setText(companyStatus, '');
    companyList.replaceChildren(
      ...(company
        ? [
            el('li', { class: 'career__offer' }, [
              el('span', { class: 'career__offer-title' }, [company.yard.name]),
              el('span', { class: 'career__offer-facts' }, [company.yard.effect]),
              ...(company.yard.built ? [el('span', { class: 'career__offer-facts' }, [company.yard.built])] : []),
              ...(company.yard.build
                ? [el('div', { class: 'career__buys' }, [buyButton(company.yard.build, formatPrice(company.yard.build), () => hooks.onBuildYard(), t('career.company.built'), 'career.company.refused', companyStatus)])]
                : []),
            ]),
            ...company.sponsors.map((sp) => {
              const buttons: HTMLElement[] = [];
              if (sp.sign) {
                buttons.push(buyButton(sp.sign, t('career.company.sponsor.perDay', { money: formatPrice(sp.sign) }), () => hooks.onSponsor(sp.id, true), t('career.company.signed', { name: sp.name }), 'career.company.refused', companyStatus));
              }
              if (sp.drop) {
                // Stopping costs nothing, so it takes one tap.
                const drop = el('button', { class: 'choice career__buy', type: 'button' }, [sp.drop]);
                drop.addEventListener('click', () => {
                  disarm();
                  hooks.onSponsor(sp.id, false);
                  setText(companyStatus, t('career.company.dropped', { name: sp.name }));
                });
                buttons.push(drop);
              }
              return el('li', { class: 'career__offer' }, [
                el('span', { class: 'career__offer-title' }, [sp.name]),
                el('span', { class: 'career__offer-facts' }, [sp.effect]),
                ...(sp.kept ? [el('span', { class: 'career__offer-facts' }, [sp.kept])] : []),
                ...(buttons.length > 0 ? [el('div', { class: 'career__buys' }, buttons)] : []),
              ]);
            }),
          ]
        : []),
    );
    // The rig the player sits in comes first, with its Name and paint button
    // (a Rig manager names every rig on the Fleet card instead).
    const yours = view.fleet
      ? []
      : [
          el('li', { class: 'career__offer' }, [
            ...pic('rig', view.rig.rig),
            el('span', { class: 'career__offer-title' }, [view.rig.title]),
            el('div', { class: 'career__buys' }, [paintButton(view.rig.uid, view.rig.paint)]),
          ]),
        ];
    rigsTitle.hidden = view.shop.rigs.length === 0 && yours.length === 0;
    rigs.replaceChildren(
      ...yours,
      ...view.shop.rigs.map((rig) => {
        const done = t('career.rig.bought', { rig: tDynamic(`career.rig.${rig.rig}`) });
        return el('li', { class: 'career__offer' }, [
          ...pic('rig', rig.rig),
          el('span', { class: 'career__offer-title' }, [rig.title]),
          ...(rig.work ? [el('span', { class: 'career__offer-facts' }, [rig.work])] : []),
          el('span', { class: 'career__offer-facts' }, [rig.facts]),
          el('span', { class: 'career__offer-facts' }, [rig.note]),
          // A rig move waits until the well on hand is finished.
          ...(rig.buy && !onWell ? [buyButton(rig.buy, formatPrice(rig.buy), () => hooks.onBuyRig(rig.rig), done)] : []),
          // A rig into the fleet doesn't move anyone, so it can be bought mid-well.
          ...(rig.addToFleet
            ? [
                buyButton(
                  rig.addToFleet,
                  formatPrice(rig.addToFleet),
                  () => hooks.onBuyFleetRig(rig.rig),
                  t('career.rig.added', { rig: tDynamic(`report.rig.${rig.rig}`) }),
                  'career.fleet.refused',
                ),
              ]
            : []),
        ]);
      }),
    );
    callout.hidden = view.callout === null || onWell;
    setText(calloutTitle, view.callout?.title ?? '');
    setText(calloutLine, view.callout?.line ?? '');
    setText(calloutTake, view.callout?.take ?? '');
    setText(calloutLeave, view.callout?.leave ?? '');
    fleetReportTitle.hidden = view.fleetReport.length === 0;
    fleetReport.hidden = view.fleetReport.length === 0;
    fleetReport.replaceChildren(...view.fleetReport.map((line) => el('li', {}, [line])));
    const fleet = view.fleet;
    for (const part of [fleetTitle, fleetLine, fleetList]) part.hidden = fleet === null;
    setText(fleetLine, fleet?.line ?? '');
    fleetList.replaceChildren(
      ...(fleet?.rigs ?? []).map((rig) => {
        const buttons: HTMLElement[] = [paintButton(rig.uid, rig.paint)];
        // Moving rigs waits until the well on hand is finished.
        if (rig.sitIn && !onWell) {
          const move = el('button', { class: 'choice career__buy', type: 'button' }, [rig.sitIn]);
          move.addEventListener('click', () => {
            const refusal = hooks.onSitIn(rig.uid);
            setText(fleetStatus, refusal ? tDynamic(`career.fleet.refused.${refusal}`) : t('career.fleet.moved', { name: rig.name }));
          });
          buttons.push(move);
        }
        if (rig.sell) {
          buttons.push(
            buyButton(
              { label: rig.sell, price: 0, affordable: true },
              rig.sell,
              () => hooks.onSellFleetRig(rig.uid),
              t('career.fleet.sold', { name: rig.name }),
              'career.fleet.refused',
            ),
          );
        }
        return el('li', { class: 'career__offer' }, [
          ...pic('rig', rig.rig),
          el('span', { class: 'career__offer-title' }, [rig.title]),
          el('span', { class: 'career__offer-facts' }, [rig.status]),
          el('span', { class: 'career__offer-facts' }, [rig.kit]),
          ...(buttons.length > 0 ? [el('div', { class: 'career__buys' }, buttons)] : []),
        ]);
      }),
    );
    handsList.replaceChildren(
      ...view.hands.list.map((h) =>
        el('li', { class: 'career__offer career__hand', 'data-trust': h.word }, [
          ...pic('hand', h.id),
          el('span', { class: 'career__offer-title' }, [h.name]),
          el('span', { class: 'career__trust' }, [h.trust]),
          el('span', { class: 'career__offer-facts' }, [h.trait]),
          el('span', { class: 'career__offer-facts career__said' }, [h.line]),
        ]),
      ),
    );
    handsGone.hidden = view.hands.movedOn === null;
    setText(handsGone, view.hands.movedOn ?? '');
    const crew = view.crew;
    for (const part of [crewTitle, crewLine, crewNote, crewList]) part.hidden = crew === null;
    setText(crewLine, crew?.line ?? '');
    setText(crewNote, crew?.note ?? '');
    crewList.replaceChildren(
      ...(crew?.hires ?? []).map((hire) => {
        const label = t('career.crew.hire');
        let askedAt: number | null = null;
        const button = el('button', { class: 'choice career__buy', type: 'button', hidden: onWell }, [label]);
        button.addEventListener('click', () => {
          const tap = confirmTap(askedAt, performance.now());
          if (tap === 'ask') {
            askedAt = performance.now();
            setText(button, t('career.crew.confirm'));
          }
          if (tap !== 'pay') return;
          askedAt = null;
          hooks.onHireCrew(hire.index, fitFor);
          setText(crewStatus, t('career.crew.hired'));
        });
        return el('li', { class: 'career__offer' }, [
          el('span', { class: 'career__offer-title' }, [hire.title]),
          el('span', { class: 'career__offer-facts' }, [hire.about]),
          el('span', { class: 'career__offer-facts' }, [hire.facts]),
          button,
        ]);
      }),
    );
    map.draw(view.map);
  }

  const screen: CareerScreen = {
    root,
    show(session, open, last, onJobs = false) {
      shown = [session, open, last];
      const wasHidden = root.hidden;
      root.hidden = !open;
      if (!open) {
        drawn = '';
        setText(shopStatus, '');
        setText(rigStatus, '');
        rigLookCard.hide();
        return;
      }
      const career = session.career;
      const tour = session.tour;
      const onWell =
        career !== null &&
        !WELL_CHOICES.includes(tour.wellId as WellChoice) &&
        tour.mode !== 'done' &&
        tour.mode !== 'lost';
      // Redraw only when something the screen shows has changed.
      const key = career
        ? `${career.log.length}:${career.money}:${career.reputation}:${career.rank}:${career.rig}:${career.upgrades.map((u) => u.id + (u.secondHand ? '~' : '')).join(',')}:${session.settings.units}:${last ? 'change' : ''}:${onWell}:${career.pad ? `${career.pad.done}/${career.pad.wells}` : ''}:${career.crew.stars}/${career.crew.cleanWells}/${career.day}:${career.rigUid}:${career.fleet.map((r) => `${r.uid}${r.rig}${r.job?.wellSeed ?? ''}/${r.crew.stars}/${r.crew.cleanWells}/${r.upgrades.map((u) => u.id + (u.secondHand ? '~' : '')).join('+')}`).join(',')}:${fitUid ?? ''}:${career.callout?.uid ?? ''}:${JSON.stringify(career.looks)}:${JSON.stringify(career.hands)}:${JSON.stringify(career.company)}:${career.dev ? `dev${career.dev.unlockAll ? '+' : ''}` : ''}`
        : 'none';
      if (key !== drawn) {
        drawn = key;
        // A career just started: open the new screen at its top.
        if (!intro.hidden && career !== null) toTop();
        intro.hidden = career !== null;
        // Before a career there's only the start card: no tabs, money or news.
        for (const part of [money, kicker, tabs.list]) part.hidden = career === null;
        setData(sheet, 'career', career ? 'on' : 'none');
        if (!career) change.hidden = foot.hidden = true;
        help.hidden = career === null || helpRead;
        const f = formatter(session.settings.units);
        formatPrice = (b) => f.money(b.price);
        if (career) draw(careerView(career, f, last, fitUid, onWell ? tour.wellId : null), onWell);
        else setText(title, t('career.start.title'));
      }
      if (wasHidden) {
        // Each visit opens on the Overview (or the board, when that's what was asked for), at the top.
        tabs.select(onJobs ? 'job' : 'overview', false);
        toTop();
        title.focus({ preventScroll: true });
      }
    },
  };
  return screen;
}

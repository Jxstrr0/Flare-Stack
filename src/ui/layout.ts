// Which cab the screen shows: the portrait panel, or the landscape cab
// (milestone 9, plan v2.1 "Landscape and desktop").
//
// The landscape cab needs a screen wider than it is tall, at least 37.5
// lines of text wide and 18.75 tall: a phone on its side (640 x 300 or
// more at normal text) or a computer. An em in a media query is the
// browser's own text size (times the game's, below), so with big text a phone on its side keeps the
// portrait panel, which scrolls and never clips, and a computer's window
// still gets the cab. Keep this query in step with the cab rules in
// style.css (`.screen[data-layout='cab']`), which only apply once the screen
// has been told.

export type Layout = 'portrait' | 'cab';

const CAB_QUERY = '(orientation: landscape) and (min-width: 37.5em) and (min-height: 18.75em)';

/** The layout for the screen as it is now. */
export function currentLayout(): Layout {
  return fits(CAB_QUERY) ? 'cab' : 'portrait';
}

// The computer cab: the same landscape cab, laid out for a big window
// (at least 68.75 by 40 lines of text, so 1100 x 640 at normal text). The
// levers stop stretching to the full height, the trend tracks stand beside
// the window, and a mouse and keyboard get key hints. Keep this in step with
// the `.screen[data-desk='true']` rules in style.css.
const DESK_QUERY = `${CAB_QUERY} and (min-width: 68.75em) and (min-height: 40em)`;

/** A tall phone upright, with room for every gauge at once. Not at big text: four small tiles to a row would cut the readings off. */
const TALL_QUERY = '(min-height: 700px) and (min-width: 17.5em)';

/** True when every gauge shows at once (a tall phone, the computer cab), rather than in pages of four to swipe. */
export function gaugesStack(layout: Layout, desk: boolean): boolean {
  return layout === 'cab' ? desk : fits(TALL_QUERY);
}

/** True when the screen is big enough for the computer cab. */
export function isDesk(): boolean {
  return fits(DESK_QUERY);
}

/** The game's own text size (Settings, Display), on top of the browser's. An iPhone's Home Screen app has no other way to it. */
export type TextSize = 'normal' | 'large' | 'largest';
export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, large: 1.25, largest: 1.5 };

let textSize: TextSize = 'normal';
let textScale = 1;
/** Each media rule's own words, before any scaling. */
const ownWords = new WeakMap<CSSMediaRule, string>();

/** A media query with its em and rem lengths made bigger, so it asks about lines of text at the size they're drawn. */
export function scaleEms(query: string, scale: number): string {
  return scale === 1 ? query : query.replace(/(\d*\.?\d+)(r?em)\b/g, (_, n: string, unit: string) => `${Number(n) * scale}${unit}`);
}

function fits(query: string): boolean {
  return window.matchMedia(scaleEms(query, textScale)).matches;
}

/**
 * Sets the game's text size. The root's font size makes every rem bigger,
 * but an em in a media query goes by the browser's size alone, so those are
 * scaled here too: 150% in Settings then lays out just as 150% in the
 * browser does, which the layout check tests.
 */
export function setTextSize(size: TextSize): void {
  if (size === textSize) return;
  textSize = size;
  const root = document.documentElement;
  // With the browser's own size, never past the 200% the layout check goes to.
  root.style.fontSize = '';
  const scale = Math.max(1, Math.min(TEXT_SCALE[size], 32 / parseFloat(getComputedStyle(root).fontSize)));
  textScale = scale;
  root.style.fontSize = scale === 1 ? '' : `${scale * 100}%`;
  const walk = (rules: CSSRuleList): void => {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule) {
        const own = ownWords.get(rule) ?? rule.media.mediaText;
        ownWords.set(rule, own);
        if (/\dr?em\b/.test(own)) rule.media.mediaText = scaleEms(own, scale);
      }
      if ('cssRules' in rule) walk(rule.cssRules as CSSRuleList);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules);
}

// Phone gestures (Kelbo, 19 Dec 2026): the long-press menu and picture drags
// are stopped, except in text boxes and on the photo's thumbnail, and a
// mouse's right click is left alone.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blocksGesture, isSecondTap } from '../../src/ui/gestures';

describe('phone gestures', () => {
  it('stops a touch long-press menu and a drag, but not in a text box or on the photo', () => {
    expect(blocksGesture('contextmenu', false, 'touch')).toBe(true);
    expect(blocksGesture('contextmenu', false, undefined)).toBe(true);
    expect(blocksGesture('dragstart', false, undefined)).toBe(true);
    expect(blocksGesture('contextmenu', true, 'touch')).toBe(false);
    expect(blocksGesture('dragstart', true, undefined)).toBe(false);
  });

  it('leaves a mouse\u2019s right click alone', () => {
    expect(blocksGesture('contextmenu', false, 'mouse')).toBe(false);
  });

  it('stops the magnifier on a touch right after a tap, but never a slow one or a pinch', () => {
    expect(isSecondTap(1200, 1000, 1)).toBe(true);
    expect(isSecondTap(1600, 1000, 1)).toBe(false);
    expect(isSecondTap(1000, -Infinity, 1)).toBe(false);
    expect(isSecondTap(1200, 1000, 2)).toBe(false);
  });

  it('stops the page bouncing in Safari too, which only listens to html', () => {
    expect(readFileSync('src/style.css', 'utf8')).toMatch(/html,\s*body \{\s*overscroll-behavior: none;/);
  });

  it('turns off double-tap zoom and long-press selection in the page, and keeps text boxes selectable', () => {
    const css = readFileSync('src/style.css', 'utf8');
    // On every element: Safari forgets html's touch-action inside a box that scrolls.
    expect(css).toMatch(/\n\* \{\s*touch-action: manipulation;/);
    expect(css).toMatch(/body \{\s*user-select: none;\s*-webkit-user-select: none;\s*-webkit-touch-callout: none;/);
    expect(css).toMatch(/\[contenteditable='true'\] \{\s*user-select: text;/);
    // Pinch zoom stays: the page never turns it off.
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/user-scalable|maximum-scale/);
  });
});

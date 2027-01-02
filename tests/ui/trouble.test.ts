// The frame watch: a hiccup is let go, a stuck game says so once.

import { describe, expect, it } from 'vitest';
import { watchFrames } from '../../src/ui/trouble';

/** Runs `n` frames, swallowing what each throws, as the browser would. */
function run(frame: (now: number) => void, n: number): void {
  for (let i = 0; i < n; i++) {
    try {
      frame(i);
    } catch {
      // logged by the browser
    }
  }
}

describe('the frame watch', () => {
  it('lets a few bad frames go, and calls a long run of them once', () => {
    let broken = true;
    let calls = 0;
    const frame = watchFrames(() => {
      if (broken) throw new Error('bad frame');
    }, () => calls++);
    run(frame, 50);
    broken = false;
    run(frame, 1);
    broken = true;
    run(frame, 50);
    expect(calls).toBe(0);
    run(frame, 300);
    expect(calls).toBe(1);
  });
});

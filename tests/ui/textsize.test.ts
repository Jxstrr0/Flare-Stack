import { describe, expect, it } from 'vitest';
import { scaleEms } from '../../src/ui/layout';

describe('text size (Settings, Display)', () => {
  it('scales the lengths in lines of text and leaves the rest of a media query alone', () => {
    expect(scaleEms('(orientation: landscape) and (min-width: 37.5em) and (min-height: 700px)', 1.5)).toBe(
      '(orientation: landscape) and (min-width: 56.25em) and (min-height: 700px)',
    );
    expect(scaleEms('(width>=44rem) and (max-aspect-ratio: 3/4)', 1.25)).toBe('(width>=55rem) and (max-aspect-ratio: 3/4)');
    expect(scaleEms('(min-width: 60em)', 1)).toBe('(min-width: 60em)');
  });
});

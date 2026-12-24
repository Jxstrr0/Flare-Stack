// The Hole view's chart (src/ui/window.ts): it follows the bit all the way
// down, and on a directional well it draws the hole bending into the lateral.

import { describe, expect, it } from 'vitest';
import { bitLayerTvd, createPath, drillPath, setSliding, type PathState } from '../../src/sim/path';
import { holeSection, holeViewTopFt, sectionTilt } from '../../src/ui/window';

/** The section's points as numbers. */
const points = (path: PathState, md: number): number[][] =>
  holeSection(path, md)
    .line.split(' ')
    .map((p) => p.split(',').map(Number));

/** A hole kicked off at 6,500 ft: a slide to flat, then `lateralFt` rotating. */
function drilled(lateralFt: number, dipDeg = 0): { path: PathState; md: number } {
  const path = createPath(6500, dipDeg);
  let md = 6500;
  const drill = (ft: number): void => {
    drillPath(path, md, ft);
    md += ft;
  };
  setSliding(path, true, 0);
  while (path.incDeg < 90) drill(5);
  setSliding(path, false, 0);
  for (let ft = 0; ft < lateralFt; ft += 5) drill(5);
  return { path, md };
}

describe('the Hole view', () => {
  it('keeps the bit the same height up the window however deep the hole goes', () => {
    expect(holeViewTopFt(300)).toBe(0);
    for (const ft of [2000, 6950, 7400, 8000, 24000]) expect(ft - holeViewTopFt(ft)).toBe(650);
  });

  it('draws the hole from the surveys: straight down, round the curve, then off to the left', () => {
    const straight = points(createPath(6500), 6500);
    expect(new Set(straight.map(([x]) => x)).size).toBe(1);

    const { path, md } = drilled(3000);
    const line = points(path, md);
    const [bitX, bitY] = line[0]!;
    expect(bitY).toBeCloseTo(path.tvdFt, 1);
    // Every survey back from the bit is further left, and past the chart's edge it stops.
    for (let i = 1; i < line.length; i++) expect(line[i]![0]).toBeLessThan(line[i - 1]![0]!);
    expect(line[line.length - 1]![0]).toBeLessThan(0);
    expect(line.length).toBeLessThan(path.stations.length);
    expect(bitX).toBe(straight[0]![0]);
  });

  it('keeps moving along a lateral, where the depth hardly changes', () => {
    const a = drilled(1000);
    const b = drilled(1050);
    expect(Math.abs(a.path.tvdFt - b.path.tvdFt)).toBeLessThan(5);
    expect(holeSection(a.path, a.md).ticks).not.toBe(holeSection(b.path, b.md).ticks);
  });

  it('puts the bit in the layer the sim says it drills when the rock dips', () => {
    const { path, md } = drilled(4000, 0.6);
    const [a, b, c, d, e, f] = sectionTilt(path).slice(7, -1).split(' ').map(Number) as [number, number, number, number, number, number];
    expect([a, c, d, e]).toEqual([1, 0, 1, 0]);
    // The layer depth the sim reads, tilted, lands on the bit.
    const x = points(path, md)[0]![0]!;
    expect(bitLayerTvd(path, md) + b * x + f).toBeCloseTo(path.tvdFt, 0);
  });
});

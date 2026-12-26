// Draws one rig with the game's own 3D stage, at a fixed night shot, for the
// career's Rigs tab pictures (docs/LOOK.md, "Card pictures"). Run by
// scripts/thumbs.mjs through the dev server; never part of the built game.
//
// window.shoot(rig, shot, width, height) builds a tour on a well of that
// rig's region (bare: no kit bought), draws until the rig's pack has loaded
// and the scene has settled, and returns the frame as a PNG data address.

import { createStage } from '../../src/render/stage';
import type { Shot } from '../../src/render/shot';
import { createTour } from '../../src/sim/tour';
import { useSavedWell, type RigId } from '../../src/sim/data';
import { generateWell, templateById } from '../../src/sim/templates';
import type { KitItem } from '../../src/sim/tour';
import { wallClock } from '../../src/sim/clock';
import { dayOfYear } from '../../src/render/look';
import { duskHour } from '../../src/render/titleShot';

/** A well template of each rig's own region, so the ground, sea and sky match. */
const TEMPLATE: Record<RigId, string> = {
  single: 'esker-01',
  double: 'esker-06',
  triple: 'coldspring-01',
  heavy: 'ossara-01',
  jackup: 'greybanks-01',
  semi: 'greybanks-06',
  drillship: 'greybanks-10',
  arctic: 'frostbank-01',
};

const host = document.getElementById('host') as HTMLDivElement;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const frame = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));

/** How long the flare, crew and lights get to settle after the rig is baked, ms. */
const SETTLE_MS = 4000;

/** A shot's hour may be "dusk": blue hour on the tour's own date, as the start screen uses. */
type PictureShot = Omit<Shot, "hour"> & { hour?: number | "dusk"; duskDeg?: number };

async function shoot(rig: RigId, want: PictureShot, width: number, height: number, month: number | null = null, kit: KitItem[] = []): Promise<string> {
  host.style.width = `${width}px`;
  host.style.height = `${height}px`;
  const template = templateById(TEMPLATE[rig]);
  if (!template) throw new Error(`no template ${TEMPLATE[rig]}`);
  const well = generateWell(template, 'pictures');
  if (well.rig !== rig) throw new Error(`${template.id} is a ${well.rig}, not a ${rig}`);
  // The season to show (snow on the ground or not): a month of the shot's choosing.
  if (month !== null) well.start = { ...well.start, month, day: 15 };
  useSavedWell(well);
  const state = createTour(well.id, 'pictures', undefined, kit);
  const clock = wallClock(state);
  const hour = want.hour === 'dusk' ? (duskHour(dayOfYear(clock.month, clock.day), want.duskDeg ?? -7) ?? 22) : want.hour;
  const shot: Shot = { ...want, hour };
  const stage = createStage(host, { onAutoTier() {} });
  const graphics = { choice: 'full' as const, fps: 60 as const, autoTier: 'full' as const };
  stage.setShot(shot);
  // Draw until the pack is in ("rig baked" on the ?perf=1 readout), then let
  // the flare, crew and lights settle for a few seconds.
  const start = performance.now();
  let bakedAt: number | null = null;
  for (;;) {
    const now = await frame();
    stage.frame({ state, view: 'rig', paused: true, graphics }, now);
    const readout = host.querySelector('.perf-readout')?.textContent ?? '';
    if (bakedAt === null && readout.includes('rig baked')) bakedAt = now;
    if (bakedAt !== null && now - bakedAt > SETTLE_MS) break;
    if (now - start > 90_000) throw new Error(`rig never loaded: ${readout}`);
  }
  const view = stage.view();
  if (!view) throw new Error('nothing drawn');
  view.renderer.render(view.scene, view.camera);
  const url = view.renderer.domElement.toDataURL('image/png');
  stage.dispose();
  host.replaceChildren();
  await wait(50);
  return url;
}

(window as unknown as { shoot: typeof shoot }).shoot = shoot;
document.body.dataset.ready = 'yes';

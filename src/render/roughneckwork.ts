// What the iron roughneck does at a joint, step by step, the way the real
// machine works (NOV's ST-80 family and Varco's patent US 6,776,070): it
// drives in with its jaws open, creeps the last of the way to line up, shuts
// its lower jaw on the box, rolls the pin in with the spinner until it
// shoulders, bites with the upper jaw and turns it the last part of a turn in
// one hard pull, then opens up and backs away. Breaking a joint out goes the
// other way round: bite and pull first, then spin it out.
//
// Pure: no DOM and no three. rotary.ts draws the pose (createRoughneck in
// roughneck.ts); pose.ts runs it at a connection. Every part glides (pose.ts
// Glide), so it can be sent home from anywhere without a jump. Numbers are
// in render.json `roughneck`.

import tuning from '../data/tuning/render.json';
import { Glide, substeps } from './pose';

const N = tuning.roughneck;

/** Where every moving part is this frame. All 0 to 1 unless said. */
export interface RoughneckPose {
  /** 0 folded back at its pedestal, 1 with the pipe in its jaws. */
  travel: number;
  /** 0 the head hangs low, 1 level with the joint. */
  lift: number;
  /** The lower jaw (it holds the box still), the spinner's rollers and the upper jaw: 0 open, 1 on the pipe. */
  lower: number;
  spinner: number;
  upper: number;
  /** How far round its stroke the upper wrench has turned, and which way: 1 tightens (clockwise from above), -1 breaks out. */
  torque: number;
  way: 1 | -1;
  /** How fast it turns the pipe now, rpm: clockwise from above is positive. */
  rpm: number;
  /** The rollers' own turn, radians, rolling on the pipe. */
  roll: number;
  /** The head rocking on its arm as it starts and stops, radians (positive: its foot swings toward the well). */
  sway: number;
  /** The shudder as the joint comes up tight, -1 to 1. */
  shudder: number;
}

/** One step of the job. `parked` waits for work; `done` has finished and gone home. */
type Phase = 'parked' | 'in' | 'clamp' | 'grip' | 'spin' | 'bite' | 'pull' | 'hold' | 'letGo' | 'open' | 'back' | 'done';

/** The order of the work once the head is at the pipe. */
const ORDER: Record<'make' | 'break', Phase[]> = {
  make: ['in', 'clamp', 'grip', 'spin', 'bite', 'pull', 'hold', 'open', 'back', 'done'],
  break: ['in', 'clamp', 'bite', 'pull', 'hold', 'letGo', 'grip', 'spin', 'open', 'back', 'done'],
};

export interface RoughneckJob {
  /**
   * Moves the machine on by `dt` seconds: 'make' screws a joint together,
   * 'break' undoes one, null sends it home from wherever it is. It does one
   * joint each time it is asked, so ask null once it is `done`.
   */
  step(dt: number, work: 'make' | 'break' | null): RoughneckPose;
  readonly pose: RoughneckPose;
  /** This joint is finished and the machine is back at its pedestal. */
  readonly done: boolean;
  /** It has let go and is on its way home: the slips' hand may step up. */
  readonly leaving: boolean;
  /** True on the frame its recorded sound should start, so the clank lands with the pull. */
  readonly sound: boolean;
  /** Straight back to its pedestal (reduced motion). */
  park(): void;
}

export function createRoughneckJob(): RoughneckJob {
  let phase: Phase = 'parked';
  let way: 'make' | 'break' = 'make';
  let held = 0; // seconds into the phase
  const travel = new Glide(0, 1 / N.travelS, N.travelEase);
  const lift = new Glide(0, 1 / N.liftS, N.travelEase);
  const lower = new Glide(0, 1 / N.jawS, N.jawEase);
  const spinner = new Glide(0, 1 / N.jawS, N.jawEase);
  const upper = new Glide(0, 1 / N.jawS, N.jawEase);
  const torque = new Glide(0, 1 / N.pullS, N.pullEase);
  const rpm = new Glide(0, N.spinRpm / N.spinUpS, N.jawEase);
  let roll = 0;
  let sway = 0;
  let swayV = 0;
  let sinceTight = Infinity;
  let sound = false;
  const pose: RoughneckPose = { travel: 0, lift: 0, lower: 0, spinner: 0, upper: 0, torque: 0, way: 1, rpm: 0, roll: 0, sway: 0, shudder: 0 };

  function go(next: Phase): void {
    phase = next;
    held = 0;
  }
  function onward(): void {
    const order = ORDER[way];
    go(order[order.indexOf(phase) + 1]!);
  }

  function advance(h: number): void {
    held += h;
    const was = phase;
    const is = (...p: Phase[]): boolean => p.includes(phase);
    const working = !is('parked', 'in', 'open', 'back', 'done');
    // Jaws first: nothing drives in or out with a jaw on the pipe, and the
    // wrench only swings back once it has let go.
    const clear = lower.x < N.clearAt && spinner.x < N.clearAt && upper.x < N.clearAt && torque.x < N.clearAt;
    const hadV = travel.v;
    if (is('in')) {
      // Up to just short of the pipe, a look, then the last bit slowly.
      const lined = lift.x > 0.97 && travel.x > N.standOff - 0.01;
      const creeping = held > 0 && (lined || travel.x > N.standOff);
      travel.step(creeping ? 1 : N.standOff, h, creeping ? 1 / N.creepS : undefined);
    } else if (working) {
      travel.step(1, h, 1 / N.creepS);
      travel.at(1);
    } else if (is('parked', 'back', 'done')) {
      if (clear) travel.step(0, h);
    }
    lift.step(is('parked', 'done') || (is('back') && travel.x < N.dropBelow) ? 0 : 1, h);
    lower.step(working ? 1 : 0, h);
    spinner.step(is('grip', 'spin') ? 1 : 0, h);
    upper.step(is('bite', 'pull', 'hold') ? 1 : 0, h);
    if (is('pull', 'hold')) torque.step(1, h);
    else if (upper.x < N.clearAt) torque.step(0, h, 1 / N.returnS);
    rpm.step(is('spin') && held < N.spinS ? N.spinRpm : 0, h, is('spin') && held < N.spinS ? undefined : N.spinRpm / N.shoulderS);

    // The head is a heavy weight on a long arm: it rocks as the arm starts and stops.
    const push = (travel.v - hadV) / Math.max(h, 1e-6);
    swayV += (-N.swayPush * push - N.swayHz * N.swayHz * 39.5 * sway - 2 * N.swayDamp * N.swayHz * 6.28 * swayV) * h;
    sway += swayV * h;
    sinceTight += h;

    switch (phase) {
      case 'in':
        if (travel.x > 0.985) onward(); // the jaw starts to close as the head comes to rest
        break;
      case 'clamp':
        if (lower.x > 0.9) onward();
        break;
      case 'grip':
        if (spinner.x > 0.97) onward();
        break;
      case 'spin':
        if (held >= N.spinS && rpm.x < 1) {
          rpm.snap(0);
          onward();
        }
        break;
      case 'bite':
        if (upper.x > 0.97) onward();
        break;
      case 'pull':
        if (torque.x > 0.8 && sinceTight > 1) sinceTight = 0;
        if (torque.at(1)) onward();
        break;
      case 'hold':
        if (held >= N.holdS) onward();
        break;
      case 'letGo':
        if (upper.x < N.clearAt) onward();
        break;
      case 'open':
        if (clear) onward();
        break;
      case 'back':
        if (travel.x < 0.015) onward(); // home, bar the last settling
        break;
      default:
        travel.at(0);
        lift.at(0);
    }
    // Its recording (spinner, then a clank 2.7 s in) starts so that the clank
    // lands with the pull: from the lower jaw when it makes a joint up, and
    // on the way in when it breaks one, where the pull comes first.
    if (way === 'make' ? was === 'in' && phase === 'clamp' : was === 'in' && travel.x >= N.breakSoundAt && travel.x - travel.v * h < N.breakSoundAt) sound = true;
  }

  return {
    pose,
    get done() {
      return phase === 'done';
    },
    get leaving() {
      return phase === 'back' || phase === 'done';
    },
    get sound() {
      return sound;
    },
    park() {
      go('parked');
      for (const g of [travel, lift, lower, spinner, upper, torque, rpm]) g.snap(0);
      sway = swayV = 0;
      Object.assign(pose, { travel: 0, lift: 0, lower: 0, spinner: 0, upper: 0, torque: 0, rpm: 0, sway: 0, shudder: 0 });
    },
    step(dt, work) {
      sound = false;
      if (work && phase === 'parked') {
        way = work;
        go('in');
      } else if (!work && phase !== 'parked') go('parked');
      substeps(dt, (h) => {
        advance(h);
        const sign = way === 'make' ? 1 : -1;
        const grip = phase === 'pull' || phase === 'hold';
        pose.rpm = rpm.x > 0 ? sign * rpm.x : grip ? (sign * torque.v * N.strokeDeg) / 6 : 0;
        roll -= (rpm.x * sign * h * Math.PI) / 30 / N.rollerRatio;
      });
      pose.travel = travel.x;
      pose.lift = lift.x;
      pose.lower = lower.x;
      pose.spinner = spinner.x;
      pose.upper = upper.x;
      pose.torque = torque.x;
      pose.way = way === 'make' ? 1 : -1;
      pose.roll = roll;
      pose.sway = sway;
      pose.shudder = sinceTight < 1 ? Math.sin(sinceTight * N.shudderHz * 2 * Math.PI) * Math.exp(-sinceTight * 7) : 0;
      return pose;
    },
  };
}

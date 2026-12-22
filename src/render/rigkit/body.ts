// Puts one of the crew's skeletons where their gait and their hands say
// (src/render/gait.ts, src/render/crew.ts), every frame, with no clip to
// change over from and so nothing to jump:
//
//   - the feet stand where the gait planted them, the knees bend to suit,
//     the heels lift as the body moves on, and the hips ride over both;
//   - the hands close on the tool they are given and stay on it while it
//     moves, the back bending and the knees giving as far as it is low;
//   - the head turns to what they are watching;
//   - under all that runs a recorded standing pose, for the breathing and
//     the small shifts, and the arms and back of a recorded walk, turned by
//     the steps the feet take instead of by a clock.
//
// The skeleton is Rocketbox's (3ds Max Biped): every bone points along its
// own +x, and knees, elbows and fingers all bend about their own z. On the
// hands +y is the palm's side; the thumb is at -z on the left, +z on the right.

import * as THREE from 'three';
import tuning from '../../data/tuning/render.json';
import { newGrip, type BodyPose, type Grip, type Runner } from '../crew';
import { angleTo, floorUnder, type Foot } from '../gait';
import { Glide, smooth } from '../pose';

const P = tuning.crew.posture;
const G = tuning.crew.gestures;

export interface Body {
  /** Standing, stepping, climbing and working: from their gait and their hands. */
  pose(p: BodyPose, dt: number): void;
  /** Running clear of a lost well: the recorded run, in step with the ground they cover. */
  run(r: Runner, dt: number): void;
}

export interface Clips {
  idle: THREE.AnimationAction;
  walk: THREE.AnimationAction;
  run: THREE.AnimationAction;
  /** Metres the recorded run covers in one loop. */
  runLoopM: number;
}

const { clamp } = THREE.MathUtils;
/** How far ahead the hips see a long step coming, seconds. */
const SOON_S = 0.14;
/** Seconds to change between standing and running. */
const BLEND_S = 0.35;
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** The bones the pose sets, by their Biped names (three.js drops the spaces or turns them to underscores). */
function bonesOf(root: THREE.Object3D): (name: string) => THREE.Object3D {
  const found = new Map<string, THREE.Object3D>();
  root.traverse((o) => found.set(o.name.replace(/[ _]/g, ''), o));
  return (name) => {
    const b = found.get(`Bip01${name.replace(/ /g, '')}`);
    if (!b) throw new Error(`crew skeleton: no bone "${name}"`);
    return b;
  };
}

interface Limb {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  end: THREE.Object3D;
  /** Lengths of the two bones, m. */
  a: number;
  b: number;
}

export function createBody(root: THREE.Object3D, mixer: THREE.AnimationMixer, { idle, walk, run, runLoopM }: Clips): Body {
  const bone = bonesOf(root);
  const pelvis = bone('Pelvis');
  const spine = [bone('Spine1'), bone('Spine2')] as const;
  const neck = bone('Neck');
  const head = bone('Head');
  const limb = (upper: string, lower: string, end: string): Limb => {
    const l = { upper: bone(upper), lower: bone(lower), end: bone(end) };
    return { ...l, a: l.lower.position.length(), b: l.end.position.length() };
  };
  const legs = [limb('L Thigh', 'L Calf', 'L Foot'), limb('R Thigh', 'R Calf', 'R Foot')] as const;
  const toes = [bone('L Toe0'), bone('R Toe0')] as const;
  const arms = [limb('L UpperArm', 'L Forearm', 'L Hand'), limb('R UpperArm', 'R Forearm', 'R Hand')] as const;
  const shoulderAt = arms.map((l) => l.upper.parent!.position.clone());
  const fingers = ['L', 'R'].map((s) => [1, 2, 3, 4].flatMap((n) => ['', '1', '2'].map((j) => bone(`${s} Finger${n}${j}`))));
  // The hips' height over the floor in the model, and the ankle's over the sole with the foot flat.
  const armature = pelvis.parent!;
  const hipY = armature.position.y;
  const leg = legs[0].a + legs[0].b;
  const ballUp = Math.abs(toes[0].position.x);
  const ballAhead = Math.abs(toes[0].position.y);
  const armM = arms[0].a + arms[0].b;

  const loop = walk.getClip().duration;
  for (const a of [idle, walk, run]) a.play();
  walk.timeScale = run.timeScale = 0;
  run.setEffectiveWeight(0);
  walk.setEffectiveWeight(0);
  mixer.update(0);

  // Every bone as the clips leave it. The mixer only writes a bone whose
  // clip has moved, so last frame's own turns come off before it runs.
  const bones: THREE.Object3D[] = [];
  pelvis.traverse((o) => bones.push(o));
  const clean = bones.map((b) => b.quaternion.clone());
  const cleanHips = pelvis.position.clone();
  function sample(dt: number): void {
    bones.forEach((b, i) => b.quaternion.copy(clean[i]!));
    pelvis.position.copy(cleanHips);
    arms.forEach((l, i) => l.upper.parent!.position.copy(shoulderAt[i]!));
    mixer.update(dt);
    bones.forEach((b, i) => clean[i]!.copy(b.quaternion));
    cleanHips.copy(pelvis.position);
  }

  // Changing between standing and running, the new pose takes over from the one they were in.
  let running = false;
  let blend = 1;
  const were = bones.map((b) => b.quaternion.clone());
  const wereHips = new THREE.Vector3();
  const wereShoulders = shoulderAt.map((p) => p.clone());
  /** The hips in the world this frame, and how far they came since the last. */
  const hipsAt = new THREE.Vector3();
  const hipsBy = new THREE.Vector3();
  function change(toRun: boolean): void {
    if (running === toRun) return;
    running = toRun;
    blend = 0;
    bones.forEach((b, i) => were[i]!.copy(b.quaternion));
    arms.forEach((l, i) => wereShoulders[i]!.copy(l.upper.parent!.position));
    wereHips.addVectors(hipsAt, hipsBy);
    pelvis.getWorldQuaternion(were[0]!);
  }
  function settle(dt: number): void {
    if (blend < 1) takeOver(dt);
    hipsBy.copy(hipsAt).negate();
    hipsBy.add(pelvis.getWorldPosition(hipsAt));
  }
  function takeOver(dt: number): void {
    if (blend === 0) {
      // The hips take over from where they were in the world, wherever the figure's middle is now.
      armature.updateWorldMatrix(true, false);
      armature.worldToLocal(wereHips);
      were[0]!.premultiply(armature.getWorldQuaternion(q2).invert());
    }
    blend = Math.min(1, blend + dt / BLEND_S);
    const k = smooth(blend);
    bones.forEach((b, i) => b.quaternion.slerp(were[i]!, 1 - k));
    pelvis.position.lerpVectors(wereHips, pelvis.position, k);
    arms.forEach((l, i) => l.upper.parent!.position.lerp(wereShoulders[i]!, 1 - k));
  }

  // The recorded walk's place in its loop where the left foot lifts, so its arms swing with the steps taken here.
  const liftAt = ((): number => {
    let at = 0;
    let least = Infinity;
    idle.setEffectiveWeight(0);
    walk.setEffectiveWeight(1);
    const v = new THREE.Vector3();
    for (let i = 0; i < 48; i++) {
      walk.time = (i / 48) * loop;
      sample(0);
      const z = root.worldToLocal(legs[0].end.getWorldPosition(v)).z;
      if (z < least) {
        least = z;
        at = i / 48;
      }
    }
    return at;
  })();

  const walking = new Glide(0, 4, 9);
  const cycle = new Glide(0, 9, 14);
  const height = new Glide(NaN, 1.6, 13);
  const sway = new Glide(0, 0.5, 8);
  /** How far the hips are ahead of the feet, to suit the work. */
  const shifted = new Glide(0, 0.35, 9);
  const lookYaw = new Glide(0, 2.4, 6);
  const lookPitch = new Glide(0, 2, 6);
  let breath = Math.random() * 6;
  /** How far each heel was up as it left the ground, radians. */
  const heelAtLift = [0, 0];

  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const hip = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const hinge = new THREE.Vector3();
  const side = new THREE.Vector3();
  const joint = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const target = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const q1 = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const hipsMid = new THREE.Vector3();
  const end = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  const gripQ = new THREE.Quaternion();
  const handQ = new THREE.Quaternion();

  /** The turn whose x and z axes are these (y follows). */
  function facing(out: THREE.Quaternion, x: THREE.Vector3, z: THREE.Vector3): THREE.Quaternion {
    return out.setFromRotationMatrix(basis.makeBasis(x, v3.crossVectors(z, x), z));
  }
  // Where a bone is and how it is turned in the world, read straight off its
  // matrix. three's own getWorldPosition works every bone above it out again,
  // which was most of the cost of a pose. So a bone that has been turned is
  // brought up to date here, and only it: the pose works its way down each
  // limb, and the renderer does the rest (the fingers, the face).
  const placeOf = (out: THREE.Vector3, b: THREE.Object3D): THREE.Vector3 => out.setFromMatrixPosition(b.matrixWorld);
  const turnOf = (out: THREE.Quaternion, b: THREE.Object3D): THREE.Quaternion => out.setFromRotationMatrix(b.matrixWorld);
  function refresh(b: THREE.Object3D): void {
    b.updateMatrix();
    b.matrixWorld.multiplyMatrices(b.parent!.matrixWorld, b.matrix);
  }
  /** Turns a bone to `q` in the world. */
  function turnTo(b: THREE.Object3D, q: THREE.Quaternion): void {
    b.quaternion.copy(turnOf(q2, b.parent!).invert().multiply(q));
    refresh(b);
  }

  /**
   * Bends a leg or an arm so its end reaches `to`, the knee or elbow toward
   * `bend`. Almost straight, it eases into the last of its reach rather than
   * snapping straight.
   */
  function reach(l: Limb, to: THREE.Vector3, bend: THREE.Vector3): void {
    placeOf(v1, l.upper);
    dir.subVectors(to, v1);
    const full = l.a + l.b;
    const soft = full * 0.97;
    let d = dir.length();
    dir.divideScalar(Math.max(1e-6, d));
    if (d > soft) d = full * 0.999 - (full * 0.999 - soft) * Math.exp(-(d - soft) / (full * 0.999 - soft));
    d = Math.max(d, Math.abs(l.a - l.b) + 0.05);
    hinge.crossVectors(dir, bend).normalize();
    side.crossVectors(hinge, dir);
    const along = (l.a * l.a + d * d - l.b * l.b) / (2 * d);
    const off = Math.sqrt(Math.max(0, l.a * l.a - along * along));
    joint.copy(v1).addScaledVector(dir, along).addScaledVector(side, off);
    v2.copy(v1).addScaledVector(dir, d); // where the end comes to
    turnTo(l.upper, facing(q1, target.subVectors(joint, v1).normalize(), hinge));
    turnTo(l.lower, facing(q1, target.subVectors(v2, joint).normalize(), hinge));
  }

  /** The ankle over a foot that has its heel up by `rise` (rolling on the ball of the foot), and how far ahead of flat it is. */
  const ankleAt = (rise: number): { up: number; ahead: number } => ({
    up: ballUp * Math.cos(rise) + ballAhead * Math.sin(rise),
    ahead: ballAhead - ballAhead * Math.cos(rise) + ballUp * Math.sin(rise),
  });

  /** The most a heel can come up with the hip `behind` metres ahead of the foot: none with the foot out in front. */
  const heelMost = (behind: number): number => P.heelMaxRad * smooth(behind / 0.2);

  /** The foot's pitch while it swings and as it lands: the heel's lift goes, the toes come up, then the sole settles. */
  function pitchOf(f: Foot, i: number): number {
    const toesUp = P.toesUpRad * f.stride;
    if (f.swing !== null) return heelAtLift[i]! * (1 - smooth(f.swing / 0.75)) - toesUp * smooth((f.swing - 0.45) / 0.55);
    return -toesUp * (1 - smooth(f.since / 0.16));
  }

  /** A direction given from the body's own side (left and right mirrored by `s`), up and ahead, in the world. */
  function inBody(out: THREE.Vector3, [x, y, z]: number[], s: number, h: number): THREE.Vector3 {
    return out.set(x! * s * Math.cos(h) + z! * Math.sin(h), y!, z! * Math.cos(h) - x! * s * Math.sin(h));
  }
  /** Where a free hand goes for a gesture, `t` seconds into it: a place from the middle of the hips (or the head), moved to and fro by `sweep` or round by `circleM`, `perS` times a second. */
  const own: Grip = newGrip();
  function place(g: (typeof G)['hips'], s: number, t: number, h: number): Grip {
    const turn = 2 * Math.PI * g.perS * t;
    const to = [0, 1, 2].map((k) => g.at[k]! + g.sweep[k]! * Math.sin(turn));
    to[0]! += g.circleM * Math.cos(turn);
    to[2]! += g.circleM * Math.sin(turn);
    inBody(own.at, to, s, h).add(g.onHead ? placeOf(v1, head) : hipsMid);
    inBody(own.fingers, g.fingers, s, h).normalize();
    inBody(own.palm, g.palm, s, h).addScaledVector(own.fingers, -own.palm.dot(own.fingers)).normalize();
    return own;
  }

  return {
    pose(p, dt) {
      const { gait, grips, hold } = p;
      const h = gait.heading;
      const sin = Math.sin(h);
      const cos = Math.cos(h);

      // --- The recorded standing pose and walk -------------------------------
      const w = walking.step(clamp((gait.forward - 0.15) / 0.75, 0, 1), dt);
      const c = cycle.step(gait.cycle, dt);
      run.setEffectiveWeight(0);
      idle.setEffectiveWeight(1 - w);
      walk.setEffectiveWeight(w);
      walk.time = ((((c + liftAt) % 1) + 1) % 1) * loop;
      change(false);
      sample(dt);
      root.position.set(gait.x, 0, gait.z);
      root.rotation.set(0, h, 0);

      // --- Bending to the work -------------------------------------------------
      const floor = floorUnder(gait.feet);
      v1.addVectors(grips[0].at, grips[1].at).multiplyScalar(0.5);
      const workY = v1.y - floor;
      const workAhead = (v1.x - gait.x) * sin + (v1.z - gait.z) * cos;
      const low = smooth((P.uprightAboveM - workY) / P.bendOverM);
      // Out of breath, the back and shoulders rise and fall further and faster.
      const tired = p.tired ?? 0;
      breath += dt * (P.breathsPerS + P.windedPerS * tired) * 2 * Math.PI;
      const breathe = Math.sin(breath) * (P.breathRad + P.windedRad * tired);
      const bend = (P.bendRad * low) * hold + p.lean - breathe;
      const stand = hipY - P.easyKneesM;
      // The knees give until the arms are at an easy stretch to the work from
      // where they stand; what's left over, the hips move over the feet.
      const stretch = armM * P.armUse + P.palmM;
      const across0 = P.torsoM * Math.sin(P.bendRad * low);
      const drop = stand + P.torsoM * Math.cos(P.bendRad * low) - workY;
      const level = clamp(workAhead - across0, 0, stretch * 0.95);
      const crouchTo = clamp(drop - Math.sqrt(stretch * stretch - level * level), 0, P.crouchM);
      const crouch = (crouchTo + P.effortCrouchM * (p.effort ?? 0)) * hold;
      const armsLevel = Math.sqrt(Math.max(0.01, stretch * stretch - (drop - crouchTo) ** 2));
      const from = workAhead - across0;
      const shift = shifted.step(clamp(from > armsLevel ? from - armsLevel : Math.min(0, from - Math.min(P.elbowRoomM, armsLevel)), -P.shiftM, P.shiftM) * hold, dt);

      // --- The hips: over the feet, low enough for both to reach the ground ----
      const [left, right] = gait.feet;
      const on = left.swing !== null ? -1 : right.swing !== null ? 1 : 0;
      const across = sway.step(on !== 0 ? on * P.swayM : (p.rest ?? 0) * P.restSwayM, dt) + pelvis.position.x * 0.6;
      const px = gait.x + across * cos + shift * sin;
      const pz = gait.z - across * sin + shift * cos;
      let want = floor + stand - crouch;
      let must = Infinity;
      // How fast the hips go over the ground, bending to the work included.
      const vx = gait.vx + shifted.v * sin;
      const vz = gait.vz + shifted.v * cos;
      for (const f of gait.feet) {
        const fs = Math.sin(f.yaw);
        const fc = Math.cos(f.yaw);
        const at = f.swing === null ? f : f.to;
        // How high the hip can be and still reach this foot, `soon` seconds from now.
        const most = (soon: number, straight: number, heels: number): number => {
          const hx = px + vx * soon + f.side * P.hipHalfM * cos - at.x;
          const hz = pz + vz * soon - f.side * P.hipHalfM * sin - at.z;
          const a = ankleAt(heels * heelMost(hx * fs + hz * fc));
          const near = Math.max(0, Math.hypot(hx, hz) - a.ahead);
          return at.y + P.toeThickM + a.up + Math.sqrt(Math.max(0.09, (leg * straight) ** 2 - near * near));
        };
        if (f.swing === null) {
          want = Math.min(want, most(0, 0.985, 0.8), most(SOON_S / 2, 0.985, 0.7), most(SOON_S, 0.985, 0.6));
          must = Math.min(must, most(0, 0.999, 1));
        } else {
          // One in the air only has to be in reach as it lands: they come down to it at an even pace.
          want = Math.min(want, most(f.landsIn, 0.98, 0) + 0.6 * Math.max(0, f.landsIn - 2 * SOON_S));
        }
      }
      if (Number.isNaN(height.x)) height.snap(want);
      height.step(want, dt);
      if (height.x > must) height.x = must;
      const py = height.x;
      pelvis.position.set(across, py - hipY, shift);
      // Leaning: the hips tip with the back, and drop a little to the swinging leg's side.
      q1.setFromAxisAngle(X, bend * 0.5);
      q2.setFromAxisAngle(Z, -sway.x * P.hipDrop);
      pelvis.quaternion.premultiply(q2).premultiply(q1);
      q1.setFromAxisAngle(Z, bend * 0.25);
      for (const s of spine) s.quaternion.multiply(q1);
      root.updateMatrixWorld(true);
      placeOf(hipsMid, pelvis);

      // --- The legs --------------------------------------------------------------
      gait.feet.forEach((f, i) => {
        const l = legs[i]!;
        placeOf(hip, l.upper);
        const fs = Math.sin(f.yaw);
        const fc = Math.cos(f.yaw);
        let pitch = pitchOf(f, i);
        // The heel comes up only as far as the leg needs to reach; the same
        // as a foot lands, if it lands behind them.
        const short = (rise: number): boolean => {
          const a = ankleAt(rise);
          return Math.hypot(hip.x - f.x - fs * a.ahead, hip.y - f.y - P.toeThickM - a.up, hip.z - f.z - fc * a.ahead) > leg * 0.985;
        };
        let rise = 0;
        if ((f.swing ?? 1) > 0.5 && short(0)) {
          let hi = heelMost(Math.max(0, (hip.x - f.x) * fs + (hip.z - f.z) * fc));
          for (let k = 0; k < 14; k++) {
            const mid = (rise + hi) / 2;
            if (short(mid)) rise = mid;
            else hi = mid;
          }
        }
        if (f.swing === null) heelAtLift[i] = rise;
        const down = f.swing === null ? 1 : smooth(f.swing * 2 - 1);
        if (rise > 0) pitch = pitch * (1 - down) + rise * down;
        const a = pitch > 0 ? ankleAt(pitch) : { up: ballUp, ahead: 0 };
        end.set(f.x + fs * a.ahead, f.y + P.toeThickM + a.up, f.z + fc * a.ahead);
        // Knees go the way between the hips and the toes.
        const kneeYaw = h + angleTo(h, f.yaw) * 0.6 + f.side * (P.kneesOutRad + 0.55 * (p.snug ?? 0));
        reach(l, end, pole.set(Math.sin(kneeYaw), 0, Math.cos(kneeYaw)));
        // The sole: x down through the ankle, z across.
        hinge.set(-fc, 0, fs);
        dir.set(fs * Math.cos(pitch), -Math.sin(pitch), fc * Math.cos(pitch));
        turnTo(l.end, facing(q1, side.crossVectors(dir, hinge), hinge));
        // The toes stay flat under a lifted heel, and go with the foot in the air.
        const toe = pitch > 0 ? pitch * (f.swing === null ? 0 : smooth(f.swing * 3)) : pitch;
        dir.set(fs * Math.cos(toe), -Math.sin(toe), fc * Math.cos(toe));
        turnTo(toes[i]!, facing(q1, dir, hinge));
      });

      // --- The head ----------------------------------------------------------------
      placeOf(v1, head);
      dir.subVectors(p.look, v1);
      const ahead = dir.x * sin + dir.z * cos;
      const over = dir.x * cos - dir.z * sin;
      const yaw = Math.atan2(over, ahead);
      const pitch = Math.atan2(-dir.y, Math.hypot(ahead, over));
      // Something behind them: they don't wring their necks.
      const canSee = Math.abs(yaw) < P.lookBehindRad;
      const ly = lookYaw.step(canSee ? clamp(yaw, -P.lookSideRad, P.lookSideRad) : 0, dt);
      const lp = lookPitch.step(canSee ? clamp(pitch, -P.lookUpRad, P.lookDownRad) : 0.1, dt) - bend;
      q1.setFromAxisAngle(X, ly / 2);
      q2.setFromAxisAngle(Z, lp / 2);
      for (const b of [neck, head]) b.quaternion.multiply(q1).multiply(q2);
      // On this skeleton the shoulders hang from the neck: they stay with the chest when it turns.
      q1.multiply(q2).invert();
      arms.forEach((l, i) => {
        l.upper.parent!.position.copy(shoulderAt[i]!).applyQuaternion(q1);
        l.upper.parent!.quaternion.premultiply(q1);
      });

      // --- The arms ------------------------------------------------------------------
      refresh(neck);
      refresh(head);
      for (const i of [0, 1] as const) {
        const l = arms[i];
        const s = i === 0 ? 1 : -1;
        const shoulders = l.upper.parent!;
        // On a tool, or free and doing something of their own (never both).
        const free = (i === 0 ? p.gesture?.left : p.gesture?.right) ?? 0;
        const doing = free > 0.001 ? G[p.gesture!.is] : null;
        const w = doing ? free : hold;
        if (w <= 0.001) continue;
        const g = doing ? place(doing, s, p.gesture!.t, h) : grips[i];
        for (const b of [shoulders, l.upper, l.lower, l.end]) refresh(b);
        // The hand's own turn on the grip: x along the fingers, y out of the palm.
        facing(gripQ, g.fingers, hinge.crossVectors(g.fingers, g.palm).normalize());
        turnOf(handQ, l.end).slerp(gripQ, w);
        // The elbow's side: as it hangs, turning to out and down as they take hold.
        placeOf(shoulder, l.upper);
        placeOf(end, l.end);
        dir.subVectors(end, shoulder).normalize();
        pole.subVectors(placeOf(joint, l.lower), shoulder);
        pole.addScaledVector(dir, -pole.dot(dir)).normalize();
        if (doing) inBody(side, doing.elbow, s, h);
        else {
          const out = (P.elbowOut + low * 0.4) * (1 - (p.snug ?? 0));
          side.set(cos * s * out - sin * 0.35, -0.75 * (1 - low * 0.6), -sin * s * out - cos * 0.35);
        }
        pole.lerp(side.normalize(), w);
        // The wrist, back from the middle of the palm. A hand goes round in front of them on its way, not through them.
        target.copy(g.at).addScaledVector(g.fingers, -P.palmM).addScaledVector(g.palm, -P.palmThickM);
        end.lerp(target, w);
        end.addScaledVector(inBody(side, doing?.round ?? P.roundM, s, h), 4 * w * (1 - w));
        reach(l, end, pole);
        // Half of the hand's turn is in the forearm, as in a real one.
        turnOf(q2, l.lower).invert().multiply(handQ);
        const twist = 2 * Math.atan2(q2.x, q2.w);
        l.lower.quaternion.multiply(q1.setFromAxisAngle(X, angleTo(0, twist) * 0.5 * w));
        refresh(l.lower);
        turnTo(l.end, handQ);
        q1.setFromAxisAngle(Z, P.fingersRad * smooth((w - 0.6) / 0.4) * (doing?.curl ?? 1));
        for (const b of fingers[i]!) b.quaternion.multiply(q1);
      }
      settle(dt);
    },

    run(r, dt) {
      change(true);
      idle.setEffectiveWeight(0);
      walk.setEffectiveWeight(0);
      run.setEffectiveWeight(1);
      run.time = ((r.metres / runLoopM) % 1) * run.getClip().duration;
      sample(dt);
      root.position.copy(r.at);
      root.rotation.set(0, r.heading, 0);
      settle(dt);
    },
  };
}

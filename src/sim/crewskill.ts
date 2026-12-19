// Crew skill (docs/rules/OSSARA.md, section 7): what the crew's stars do to
// a tour. 3 stars is Sundog's ordinary crew and changes nothing; each star
// over 3 makes connections quicker, incidents rarer and the warning calls
// sooner, and costs more a day. Under 3 is the reverse. Tuning in
// src/data/tuning/crew.json. Pure.

import tuning from '../data/tuning/crew.json';
import hands from '../data/tuning/hands.json';
import type { CrewTrait } from './crew';

/** Stars away from an ordinary crew: +2 for 5 stars, -2 for 1. */
function over(stars: number): number {
  return Math.min(5, Math.max(1, stars)) - 3;
}

/** Connection time factor: 5 stars x0.84, 1 star x1.16. */
export function connectionFactor(stars: number): number {
  return 1 - tuning.connectionShare * over(stars);
}

/** Incident chance factor on every crew task: 5 stars x0.7, 1 star x1.3. */
export function incidentFactor(stars: number): number {
  return 1 - tuning.incidentShare * over(stars);
}

/** Warning call threshold factor (pit gain, gas): 5 stars call at x0.7 the gain, 1 star at x1.3. */
export function callFactor(stars: number): number {
  return 1 - tuning.callShare * over(stars);
}

/** What the crew adds to the rig's day rate, dollars a day (negative for a cheap crew). */
export function wageDollarsPerDay(stars: number): number {
  const n = over(stars);
  return n >= 0 ? n * tuning.wageUpDollars : n * tuning.wageDownDollars;
}

// The named hands' traits (docs/rules/CREW.md, section 1): small leans, 10%
// or so, read from tour.crew.traits. Tuning in src/data/tuning/hands.json.
const T = hands.traits;
const has = (traits: readonly CrewTrait[], trait: CrewTrait): boolean => traits.includes(trait);

/** Gord, steady: the pit gain and gas warnings at this times the usual line. */
export function steadyCallFactor(traits: readonly CrewTrait[]): number {
  return has(traits, 'steady') ? T.steadyCall : 1;
}

/** Noor, sharp eyes: the gas read this times as far apart without a gas detector. */
export function sharpReadFactor(traits: readonly CrewTrait[]): number {
  return has(traits, 'sharp') ? T.sharpRead : 1;
}

/** Shay, feel for the bit: a worn bit called at this times the usual life left. */
export function feelBitFactor(traits: readonly CrewTrait[]): number {
  return has(traits, 'feel') ? T.feelBit : 1;
}

/** Mitch, keen: connections this times as long. */
export function keenConnectionFactor(traits: readonly CrewTrait[]): number {
  return has(traits, 'keen') ? T.keenConnection : 1;
}

/** Mitch, keen: near misses this times as likely. */
export function keenNearMissFactor(traits: readonly CrewTrait[]): number {
  return has(traits, 'keen') ? T.keenNearMiss : 1;
}

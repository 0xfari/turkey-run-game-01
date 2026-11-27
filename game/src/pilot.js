// The autopilot that stages the ?shot=escaped scene: it plays the real rules forward,
// steering with the same actions a player has. It is kept in its own module, away from
// the renderer and the input handlers, so it can be run headless in Node to measure how
// often it escapes (see /tmp/turkey-test/sim.mjs).
//
// How it steers: a short-horizon lookahead. For each lane it runs a "ghost" of the next
// second — the turkey drifting to that lane, jumping and sliding on the same triggers
// the real step uses — against the obstacles already on the track (new rows spawn 60 m
// out, too far to matter in a second), and picks the lane whose ghost survives longest.
// A hit in the ghost counts as death: the pilot plans to avoid hits, not trade them.
import { OBSTACLE, PLAYER, STEP } from './config.js';
import { ACTION_JUMP, ACTION_LEFT, ACTION_RIGHT, ACTION_SLIDE } from './input.js';

/** The collision rule sets the timing: an obstacle is cleared or hits at the first
 * step where |z| <= 2.2, so the turkey must already be high (or sliding) when the
 * obstacle ENTERS that window. The jump is above a fence (0.8 m) from 0.107 s to
 * 0.657 s after it starts, and the slide lasts 0.55 s, so both fire on the obstacle's
 * arrival at the window's near edge. */
function jumpAt(state, lane, speed) {
  for (const e of state.entities) {
    if (e.lane !== lane || e.z < 0.5) continue;
    if ((e.kind === 'hay' || e.kind === 'fence') && e.z / speed <= 0.657 + 2.2 / speed) return true;
  }
  return false;
}

function slideAt(state, lane, speed) {
  for (const e of state.entities) {
    if (e.lane !== lane || e.z < 0.5) continue;
    if (e.kind === 'knife' && e.z / speed <= 0.55 + 2.2 / speed) return true;
  }
  return false;
}

/** Ghost-simulate the next `seconds` with the turkey heading for `targetLane`.
 * Returns how many steps it survived and how much corn it ate; a hit ends the run. */
function ghostSurvival(state, targetLane, seconds) {
  let lane = state.lane;
  let jumpY = state.jumpY;
  let jumpV = state.jumpV;
  let sliding = state.sliding;
  let invulnerable = state.invulnerable;
  const speed = state.speed;
  const ents = state.entities.map((e) => ({ kind: e.kind, lane: e.lane, z: e.z, air: e.air }));
  const steps = Math.ceil(seconds / STEP);
  let corn = 0;
  for (let i = 0; i < steps; i += 1) {
    const rounded = Math.round(lane);
    if (jumpY === 0 && sliding === 0 && jumpAt({ entities: ents }, rounded, speed)) jumpV = PLAYER.jumpSpeed;
    else if (sliding === 0 && jumpY === 0 && slideAt({ entities: ents }, rounded, speed)) sliding = PLAYER.slideTime;
    const delta = targetLane - lane;
    const laneStep = PLAYER.laneSpeed * STEP;
    lane += Math.max(-laneStep, Math.min(laneStep, delta));
    if (jumpV !== 0 || jumpY > 0) {
      jumpY += jumpV * STEP;
      jumpV -= PLAYER.gravity * STEP;
      if (jumpY <= 0) {
        jumpY = 0;
        jumpV = 0;
      }
    }
    if (sliding > 0) sliding = Math.max(0, sliding - STEP);
    if (invulnerable > 0) invulnerable = Math.max(0, invulnerable - STEP);
    const dz = speed * STEP;
    for (const e of ents) e.z -= dz;
    const playerLane = Math.round(lane);
    for (let j = ents.length - 1; j >= 0; j -= 1) {
      const e = ents[j];
      if (Math.abs(e.z) > 2.2 || e.lane !== playerLane) continue;
      if (e.kind === 'corn' || e.kind === 'gold' || e.kind === 'pie') {
        ents.splice(j, 1);
        corn += 1;
        continue;
      }
      if (invulnerable > 0) {
        ents.splice(j, 1);
        continue;
      }
      if (e.kind === 'hay' || e.kind === 'fence') {
        if (jumpY >= OBSTACLE[e.kind].height) {
          ents.splice(j, 1);
          continue;
        }
        return { survived: i, corn };
      }
      if (e.kind === 'oven') return { survived: i, corn };
      if (e.kind === 'knife') {
        if (sliding > 0) {
          ents.splice(j, 1);
          continue;
        }
        return { survived: i, corn };
      }
    }
  }
  return { survived: steps, corn };
}

/** Is this lane blocked soon by something the turkey cannot pass as it stands? */
export function laneDanger(state, lane, sliding) {
  let danger = 0;
  for (const e of state.entities) {
    if (e.lane !== lane || e.z < 0 || e.z > 34) continue;
    if (e.kind === 'oven') danger += 34 - e.z;
    else if (e.kind === 'knife') {
      if (!sliding) danger += 34 - e.z;
    } else if (e.kind === 'hay' || e.kind === 'fence') {
      if (state.jumpY < 0.5) danger += (34 - e.z) * 0.5;
    }
  }
  return danger;
}

/** Corn ahead in this lane, nearer first; null when there is none. */
export function cornAhead(state, lane) {
  let best = null;
  for (const e of state.entities) {
    if ((e.kind !== 'corn' && e.kind !== 'gold' && e.kind !== 'pie') || e.lane !== lane || e.z < 0) continue;
    if (best === null || e.z < best.z) best = e;
  }
  return best;
}

/** One step of steering: pick the lane whose ghost survives longest, jump a low
 * obstacle and slide under a knife on the entry-time triggers. */
export function autopilot(state) {
  let actions = 0;
  const current = Math.round(state.lane);
  const speed = state.speed;
  // Jump and slide on the entry-time triggers, watching the lane the turkey is
  // heading for as well as the one it is in: the rounded lane flips halfway
  // across, and a bale there is already too close then.
  const watchLanes = state.laneTarget === current ? [current] : [current, state.laneTarget];
  for (const e of state.entities) {
    if (!watchLanes.includes(e.lane) || e.z < 0.5) continue;
    const arrival = e.z / speed;
    if ((e.kind === 'hay' || e.kind === 'fence') && arrival <= 0.657 + 2.2 / speed && state.jumpY === 0 && state.sliding === 0) actions |= ACTION_JUMP;
    if (e.kind === 'knife' && arrival <= 0.55 + 2.2 / speed && state.sliding === 0 && state.jumpY === 0) actions |= ACTION_SLIDE;
  }
  // Pick the lane: ghost-simulate each one for a second and take the survivor.
  // Only pay for the simulations when the road ahead needs a decision.
  const needsDecision = laneDanger(state, current, state.sliding > 0) > 0
    || cornAhead(state, -1) !== null || cornAhead(state, 0) !== null || cornAhead(state, 1) !== null;
  if (needsDecision) {
    let bestLane = current;
    let bestScore = -Infinity;
    for (const lane of [-1, 0, 1]) {
      const sim = ghostSurvival(state, lane, 1.0);
      const score = sim.survived * 10 + sim.corn - Math.abs(lane - current) * 4;
      if (score > bestScore) {
        bestScore = score;
        bestLane = lane;
      }
    }
    if (bestLane < state.laneTarget) actions |= ACTION_LEFT;
    else if (bestLane > state.laneTarget) actions |= ACTION_RIGHT;
  }
  return actions;
}

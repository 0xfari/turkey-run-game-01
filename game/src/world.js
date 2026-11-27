// The game's rules and state, with no drawing and no browser in it: the turkey running
// down three lanes toward the forest, the farmer closing in behind, obstacles, corn, the
// combo, hearts and the win. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound.

import {
  BEST_KEY,
  COMBO_MAX_MULT,
  COMBO_WINDOW,
  FARMER_HIT_PULL,
  FARMER_RECOVER,
  FARMER_START,
  GOAL_METRES,
  HEARTS_MAX,
  HEARTS_START,
  OBSTACLE,
  PICKUP,
  PLAYER,
  ROW_GAP,
  SPEED,
  VIEW_METRES,
} from './config.js';

export const KIND_HAY = 'hay';
export const KIND_FENCE = 'fence';
export const KIND_OVEN = 'oven';
export const KIND_KNIFE = 'knife';
export const KIND_CORN = 'corn';
export const KIND_GOLD = 'gold';
export const KIND_PIE = 'pie';

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_GOLD = 4;
export const EVENT_HEAL = 8;
export const EVENT_CLEAR = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_FARMER_CLOSE = 128;
export const EVENT_JUMP = 256;
export const EVENT_LAND = 512;

const ACTION_LEFT = 8;
const ACTION_RIGHT = 16;
const ACTION_JUMP = 32;
const ACTION_SLIDE = 64;

/** The turkey is this tall on screen, in jump units, when standing. */
const TURKEY_HEIGHT = 1;

function laneOf(random) {
  return random.int(-1, 1);
}

export function createWorld(random) {
  const state = {
    distance: 0,
    score: 0,
    bonus: 0,
    corn: 0,
    combo: 0,
    comboTimer: 0,
    comboMult: 1,
    hearts: HEARTS_START,
    farmerGap: FARMER_START,
    timeSinceHit: 99,
    lane: 0,
    laneTarget: 0,
    jumpY: 0,
    jumpV: 0,
    sliding: 0,
    invulnerable: 0,
    speed: SPEED.start,
    elapsed: 0,
    shake: 0,
    over: false,
    won: false,
    entities: [],
    particles: [],
    popups: [],
    decor: [],
    nextRowAt: 35,
    decorTimer: 0,
  };

  function reset() {
    state.distance = 0;
    state.score = 0;
    state.bonus = 0;
    state.corn = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.comboMult = 1;
    state.hearts = HEARTS_START;
    state.farmerGap = FARMER_START;
    state.timeSinceHit = 99;
    state.lane = 0;
    state.laneTarget = 0;
    state.jumpY = 0;
    state.jumpV = 0;
    state.sliding = 0;
    state.invulnerable = 0;
    state.speed = SPEED.start;
    state.elapsed = 0;
    state.shake = 0;
    state.over = false;
    state.won = false;
    state.entities.length = 0;
    state.particles.length = 0;
    state.popups.length = 0;
    state.decor.length = 0;
    state.nextRowAt = 35;
    state.decorTimer = 0;
    // A gentle opening: corn to chase, then one hay bale to jump.
    for (let i = 0; i < 3; i += 1) state.entities.push({ kind: KIND_CORN, lane: 0, z: 18 + i * 4, air: false });
    state.entities.push({ kind: KIND_HAY, lane: 0, z: 34, air: false });
  }

  function addPopup(text, lane, color) {
    state.popups.push({ text, lane, life: 0.9, max: 0.9, color });
  }

  function burst(kind, lane, count) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        kind,
        lane,
        x: random.range(-30, 30),
        y: random.range(0, 50),
        vx: random.range(-90, 90),
        vy: random.range(-160, -20),
        life: random.range(0.4, 0.9),
        max: 0.9,
        size: random.range(4, 9),
      });
    }
  }

  function spawnRow() {
    const d = state.distance;
    const z = VIEW_METRES;
    const roll = random.next();
    if (roll < 0.22) {
      // One obstacle in one lane.
      const kinds = d > 200 ? [KIND_HAY, KIND_FENCE, KIND_OVEN, KIND_KNIFE] : [KIND_HAY, KIND_FENCE];
      state.entities.push({ kind: random.pick(kinds), lane: laneOf(random), z, air: false });
    } else if (roll < 0.46) {
      // Two lanes blocked, one always free.
      const free = laneOf(random);
      for (const lane of [-1, 0, 1]) {
        if (lane === free) continue;
        const kind = random.chance(0.35) && d > 200 ? KIND_OVEN : random.pick([KIND_HAY, KIND_FENCE]);
        state.entities.push({ kind, lane, z: z + random.range(0, 3), air: false });
      }
    } else if (roll < 0.62) {
      // A line of corn down one lane, starting inside the view so the whole line shows.
      const lane = laneOf(random);
      for (let i = 0; i < 4; i += 1) state.entities.push({ kind: KIND_CORN, lane, z: z - 12 + i * 4, air: false });
    } else if (roll < 0.78) {
      // A hay bale with corn arcing over it: jump to eat.
      const lane = laneOf(random);
      state.entities.push({ kind: KIND_HAY, lane, z, air: false });
      for (let i = -1; i <= 1; i += 1) state.entities.push({ kind: KIND_CORN, lane, z: z + i * 4, air: true });
    } else if (roll < 0.86 && d > 300) {
      // Knives across all three lanes at once: the only way through is to slide.
      for (const lane of [-1, 0, 1]) state.entities.push({ kind: KIND_KNIFE, lane, z, air: false });
    } else if (roll < 0.94 && d > 200) {
      // An oven in one lane and a fence in another.
      const lanes = [-1, 0, 1].sort(() => random.next() - 0.5);
      state.entities.push({ kind: KIND_OVEN, lane: lanes[0], z, air: false });
      state.entities.push({ kind: KIND_FENCE, lane: lanes[1], z: z + 2, air: false });
      if (random.chance(0.6)) state.entities.push({ kind: KIND_CORN, lane: lanes[2], z: z + 1, air: false });
    } else if (d > 400 && random.chance(0.5)) {
      // A rare pie, worth a heart, out in the open.
      state.entities.push({ kind: KIND_PIE, lane: laneOf(random), z, air: false });
    } else {
      // Fallback: a golden corn, worth more.
      state.entities.push({ kind: KIND_GOLD, lane: laneOf(random), z, air: false });
    }
    state.nextRowAt = d + random.range(ROW_GAP.min, ROW_GAP.max);
  }

  function spawnDecor() {
    const side = random.chance(0.5) ? -1 : 1;
    const kind = random.pick(['tuft', 'tuft', 'tuft', 'pumpkin', 'flower', 'rock']);
    state.decor.push({ kind, side, z: VIEW_METRES, offset: random.range(0.4, 1.4), variant: random.int(0, 2) });
  }

  function collect(entity, events) {
    if (entity.kind === KIND_CORN || entity.kind === KIND_GOLD) {
      const base = entity.kind === KIND_GOLD ? PICKUP.goldCorn : PICKUP.corn;
      state.combo += 1;
      state.comboTimer = COMBO_WINDOW;
      state.comboMult = Math.min(COMBO_MAX_MULT, 1 + Math.floor(state.combo / 5));
      const points = base * state.comboMult;
      state.bonus += points;
      state.corn += 1;
      addPopup(`+${points}`, entity.lane, entity.kind === KIND_GOLD ? '#ffd700' : '#ffe9a8');
      burst('spark', entity.lane, entity.kind === KIND_GOLD ? 10 : 5);
      return events | (entity.kind === KIND_GOLD ? EVENT_GOLD : EVENT_CORN);
    }
    // Pie: mend one heart, never past the max.
    if (state.hearts < HEARTS_MAX) state.hearts += 1;
    state.bonus += 25;
    addPopup('+1 ♥', entity.lane, '#ff9aa8');
    burst('spark', entity.lane, 8);
    return events | EVENT_HEAL;
  }

  function hit(events) {
    if (state.invulnerable > 0 || state.over) return events;
    state.hearts -= 1;
    state.invulnerable = PLAYER.invulnerable;
    state.timeSinceHit = 0;
    state.combo = 0;
    state.comboMult = 1;
    state.comboTimer = 0;
    state.shake = 0.45;
    const wasFar = state.farmerGap > 0.4;
    state.farmerGap = Math.max(0, state.farmerGap - FARMER_HIT_PULL);
    burst('feather', Math.round(state.lane), 14);
    events |= EVENT_HIT;
    if (wasFar && state.farmerGap <= 0.4) events |= EVENT_FARMER_CLOSE;
    if (state.hearts <= 0 || state.farmerGap <= 0) {
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `actions` are the input flags for this step. With `attract` set (the
   * title screen's backdrop) the turkey runs on its own, nothing hits it and nothing scores.
   */
  function step(dt, actions, attract) {
    let events = 0;
    if (state.over || state.won) return events;
    state.elapsed += dt;
    state.timeSinceHit += dt;

    state.speed = SPEED.start + Math.min(state.distance / SPEED.rampMetres, 1) * (SPEED.max - SPEED.start);
    state.distance += state.speed * dt;
    state.score = Math.floor(state.distance * 10) + state.bonus;

    if (!attract) {
      if (actions & ACTION_LEFT) state.laneTarget = Math.max(-1, state.laneTarget - 1);
      if (actions & ACTION_RIGHT) state.laneTarget = Math.min(1, state.laneTarget + 1);
      if (actions & ACTION_JUMP && state.jumpY === 0 && state.sliding === 0) {
        state.jumpV = PLAYER.jumpSpeed;
        events |= EVENT_JUMP;
      }
      if (actions & ACTION_SLIDE && state.jumpY === 0 && state.sliding === 0) {
        state.sliding = PLAYER.slideTime;
      }
    } else if (state.elapsed % 2 < dt) {
      // The title screen's turkey idles between lanes so the backdrop feels alive.
      state.laneTarget = random.pick([-1, 0, 1]);
    }

    // Lane drift, jump arc, slide timer, invulnerability, farmer recovery.
    const laneDelta = state.laneTarget - state.lane;
    const laneStep = PLAYER.laneSpeed * dt;
    state.lane += Math.max(-laneStep, Math.min(laneStep, laneDelta));
    if (state.jumpV !== 0 || state.jumpY > 0) {
      state.jumpY += state.jumpV * dt;
      state.jumpV -= PLAYER.gravity * dt;
      if (state.jumpY <= 0) {
        state.jumpY = 0;
        state.jumpV = 0;
        if (!attract) events |= EVENT_LAND;
      }
    }
    if (state.sliding > 0) state.sliding = Math.max(0, state.sliding - dt);
    if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.comboMult = 1;
      }
    }
    if (state.timeSinceHit > 4 && state.farmerGap < FARMER_START) {
      state.farmerGap = Math.min(FARMER_START, state.farmerGap + FARMER_RECOVER * dt);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);

    // Spawning.
    if (state.distance >= state.nextRowAt) spawnRow();
    state.decorTimer -= dt;
    if (state.decorTimer <= 0) {
      spawnDecor();
      state.decorTimer = random.range(0.25, 0.6);
    }

    // The world moves toward the player; dust kicks up under its feet.
    const dz = state.speed * dt;
    for (let i = state.entities.length - 1; i >= 0; i -= 1) {
      state.entities[i].z -= dz;
      if (state.entities[i].z < -6) state.entities.splice(i, 1);
    }
    for (let i = state.decor.length - 1; i >= 0; i -= 1) {
      state.decor[i].z -= dz;
      if (state.decor[i].z < -6) state.decor.splice(i, 1);
    }
    if (random.chance(0.5)) {
      state.particles.push({
        kind: 'dust',
        lane: state.lane,
        x: random.range(-24, 24),
        y: random.range(0, 8),
        vx: random.range(-30, 30),
        vy: random.range(-50, -10),
        life: random.range(0.3, 0.6),
        max: 0.6,
        size: random.range(3, 6),
      });
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'feather') p.vy += 60 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      state.popups[i].life -= dt;
      if (state.popups[i].life <= 0) state.popups.splice(i, 1);
    }

    // Collisions at the player plane.
    if (!attract) {
      const playerLane = Math.round(state.lane);
      for (let i = state.entities.length - 1; i >= 0; i -= 1) {
        const e = state.entities[i];
        if (Math.abs(e.z) > 2.2 || e.lane !== playerLane) continue;
        if (e.kind === KIND_CORN || e.kind === KIND_GOLD || e.kind === KIND_PIE) {
          if (e.air && state.jumpY < 0.25) continue;
          state.entities.splice(i, 1);
          events = collect(e, events);
          continue;
        }
        if (e.kind === KIND_HAY || e.kind === KIND_FENCE) {
          const height = OBSTACLE[e.kind].height;
          if (state.jumpY >= height) {
            state.entities.splice(i, 1);
            state.bonus += OBSTACLE[e.kind].clearBonus;
            addPopup(`+${OBSTACLE[e.kind].clearBonus}`, e.lane, '#cfe8ff');
            events |= EVENT_CLEAR;
          } else {
            state.entities.splice(i, 1);
            events = hit(events);
          }
        } else if (e.kind === KIND_OVEN) {
          state.entities.splice(i, 1);
          events = hit(events);
        } else if (e.kind === KIND_KNIFE) {
          if (state.sliding > 0) {
            state.entities.splice(i, 1);
            state.bonus += 10;
            addPopup('+10', e.lane, '#cfe8ff');
            events |= EVENT_CLEAR;
          } else {
            state.entities.splice(i, 1);
            events = hit(events);
          }
        }
        if (state.over) break;
      }
    }

    // The forest at last: escaping wins the game.
    if (!attract && state.distance >= GOAL_METRES) {
      state.won = true;
      events |= EVENT_WIN;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

/** Read the best distance without touching the world (used by the screens). */
export function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

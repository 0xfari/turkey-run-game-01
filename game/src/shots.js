// The screenshot scenes behind ?shot=start|play|caught|escaped. Each one plays the real
// rules forward from a fresh world for a fixed stretch, steered by a simple autopilot (look
// ahead at the next rows, keep a lane clear, jump the hay, slide under the knives, chase
// the corn), so the frame is what a real game looks like and the same seed always gives
// the same frame. The caught scene steers badly on purpose, as a hurried player does.
import { STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN, readBest } from './world.js';
import { autopilot } from './pilot.js';
import { SCREEN_CAUGHT, SCREEN_ESCAPED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 14;
const LIMIT_SECONDS = 400;
const SAMPLE = 1 / 30;

/**
 * Set `world` to the named scene (start, play, caught or escaped; any other name is start)
 * and return the screen to draw over it and the best distance to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'caught' && name !== 'escaped') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, 0, true);
    return { screen: SCREEN_TITLE, best: readBest() };
  }
  const limit = name === 'play' ? PLAY_SECONDS : LIMIT_SECONDS;
  const pilot = name === 'caught' ? () => 0 : autopilot;
  let over = false;
  let won = false;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = world.step(STEP, pilot(world.state), false);
    if (events & EVENT_OVER) {
      over = true;
      break;
    }
    if (events & EVENT_WIN) {
      won = true;
      break;
    }
  }
  const best = Math.max(readBest(), Math.floor(world.state.distance));
  if (over) return { screen: SCREEN_CAUGHT, best };
  if (won) return { screen: SCREEN_ESCAPED, best };
  return { screen: SCREEN_PLAY, best };
}

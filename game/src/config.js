// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The turkey runs away from the camera down a farm track toward the forest 1500 m ahead:
// three lanes, a horizon at y=300, the player plane at y=700.

export const FIELD = { width: 1280, height: 720, horizonY: 300, groundY: 700, centreX: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many metres of track are visible ahead of the player plane. */
export const VIEW_METRES = 60;

/** Distance to the forest: reaching it wins the game. */
export const GOAL_METRES = 1500;

export const PLAYER = {
  /** Jump strength in height units (1.0 is one turkey tall, about 150 px on screen). */
  jumpSpeed: 8.4,
  gravity: 22,
  /** Seconds a slide lasts. */
  slideTime: 0.55,
  /** Seconds of no further hits after one lands. */
  invulnerable: 1.5,
  /** How fast the turkey slides between lanes, lanes per second. */
  laneSpeed: 11,
};

export const HEARTS_START = 3;
export const HEARTS_MAX = 3;

/** The farmer starts this far behind (1 = far, 0 = caught). A hit pulls him closer. */
export const FARMER_START = 1;
export const FARMER_HIT_PULL = 0.34;
export const FARMER_RECOVER = 0.012;

/** Speed in metres per second: starts gentle, tops out once the turkey is far in. */
export const SPEED = { start: 9, max: 20, rampMetres: 600 };

/** Obstacle heights in jump units: a jump peaks near 1.6, so hay and fence clear and the oven never does. */
export const OBSTACLE = {
  hay: { height: 0.55, clearBonus: 5 },
  fence: { height: 0.8, clearBonus: 10 },
  oven: { height: 1.7 },
  knife: { height: 1.7 },
};

/** Pickups: corn feeds the combo, golden corn is worth more, pie mends one heart. */
export const PICKUP = { corn: 50, goldCorn: 150, pie: 1 };

/** A corn eaten within this many seconds of the last one raises the combo. */
export const COMBO_WINDOW = 3;
/** Combo multiplier: 1 + floor(combo / 5), capped here. */
export const COMBO_MAX_MULT = 5;

/** Rows of track furniture spawn this far apart, in metres, shrinking as speed grows. */
export const ROW_GAP = { min: 17, max: 26 };

export const PALETTE = {
  skyTop: '#7ec8e3',
  skyMid: '#f6c98b',
  skyLow: '#f9a26b',
  sun: '#ffd76a',
  sunCore: '#fff3b0',
  cloud: '#fff8ec',
  hillFar: '#8aa864',
  hillNear: '#6f9a52',
  barn: '#b8452f',
  barnRoof: '#7e2f20',
  silo: '#c8cdd4',
  tree: '#3e6b34',
  treeDark: '#2f5227',
  grass: '#7cb350',
  grassDark: '#5d9440',
  dirt: '#b98a56',
  dirtDark: '#9c6f42',
  dirtLight: '#d0a06e',
  laneLine: '#e8d9b0',
  turkeyBody: '#8a5230',
  turkeyDark: '#6b3d22',
  turkeyLight: '#a9713f',
  tail: ['#a0522d', '#d2691e', '#e8a33c', '#c96a2e', '#8a4a1f'],
  head: '#e8ecf2',
  beak: '#e8a33c',
  wattle: '#e5534b',
  snood: '#d63d36',
  leg: '#e8a33c',
  farmerShirt: '#4a7ec2',
  farmerOveralls: '#3a5a8c',
  farmerSkin: '#e8b98a',
  farmerHat: '#d9b64a',
  hay: '#e8c33c',
  hayDark: '#c99a2a',
  fence: '#8a6a42',
  fenceDark: '#6b4f30',
  oven: '#2b2b30',
  ovenDoor: '#ff7a2a',
  knifeBlade: '#dfe5ec',
  knifeHandle: '#5a3a22',
  corn: '#f2c94c',
  goldCorn: '#ffd700',
  pie: '#c98a4a',
  panel: '#2a2118',
  panelEdge: '#e8a33c',
  text: '#fff6e8',
  muted: '#d9c9a8',
  heart: '#e5534b',
  heartEmpty: '#5a4632',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best distance is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';

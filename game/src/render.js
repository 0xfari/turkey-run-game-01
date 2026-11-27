// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is hand-drawn canvas vector art: a dawn farm track in perspective,
// the turkey seen from behind, the farmer closing in, and the HUD. Text that holds a
// number is rebuilt only when the number changes, so a frame allocates nothing.
import {
  FIELD,
  FONT,
  GOAL_METRES,
  HEARTS_MAX,
  PALETTE,
  VIEW_METRES,
} from './config.js';
import { KIND_CORN, KIND_FENCE, KIND_GOLD, KIND_HAY, KIND_KNIFE, KIND_OVEN, KIND_PIE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_ESCAPED = 'escaped';

/** Project a track position into screen space: d is 0 at the player, 1 at the horizon.
 * The scale never drops below a sliver, so a thing spawned just past the horizon still
 * draws instead of throwing on a negative radius. */
function project(d, lane) {
  const s = Math.max(0.02, 0.15 + 0.85 * (1 - d));
  return { x: FIELD.centreX + lane * 215 * s, y: FIELD.groundY - (FIELD.groundY - FIELD.horizonY) * d, s };
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const finalScoreLabel = cachedLabel('Score  ');
  const finalDistLabel = cachedLabel('Distance  ');
  const finalCornLabel = cachedLabel('Corn  ');
  const finalBestLabel = cachedLabel('Best  ');
  const forestLabel = cachedLabel('');
  const fonts = new Map();
  let skyGradient = null;
  let dirtGradient = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    skyGradient = context.createLinearGradient(0, 0, 0, FIELD.horizonY + 40);
    skyGradient.addColorStop(0, PALETTE.skyTop);
    skyGradient.addColorStop(0.55, PALETTE.skyMid);
    skyGradient.addColorStop(1, PALETTE.skyLow);
    dirtGradient = context.createLinearGradient(0, FIELD.horizonY, 0, FIELD.height);
    dirtGradient.addColorStop(0, PALETTE.dirtLight);
    dirtGradient.addColorStop(1, PALETTE.dirtDark);
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function textOutlined(value, x, y, size, color, outline, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.lineWidth = Math.max(2, size / 8);
    context.strokeStyle = outline;
    context.lineJoin = 'round';
    context.strokeText(value, x, y);
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  function ellipse(x, y, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawCloud(x, y, s) {
    context.fillStyle = PALETTE.cloud;
    ellipse(x, y, 46 * s, 16 * s, PALETTE.cloud);
    ellipse(x - 28 * s, y + 6 * s, 30 * s, 12 * s, PALETTE.cloud);
    ellipse(x + 30 * s, y + 6 * s, 32 * s, 13 * s, PALETTE.cloud);
  }

  function drawSky(now) {
    context.fillStyle = skyGradient;
    context.fillRect(0, 0, FIELD.width, FIELD.horizonY + 40);
    // Low sun with a soft halo.
    const glow = context.createRadialGradient(1050, 110, 10, 1050, 110, 130);
    glow.addColorStop(0, PALETTE.sunCore);
    glow.addColorStop(0.4, PALETTE.sun);
    glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
    context.fillStyle = glow;
    context.fillRect(900, -40, 300, 300);
    ellipse(1050, 110, 42, 42, PALETTE.sunCore);
    drawCloud(((now * 6 + 120) % 1500) - 110, 80, 1);
    drawCloud(((now * 9 + 700) % 1500) - 110, 150, 0.7);
    drawCloud(((now * 4 + 1100) % 1500) - 110, 55, 1.25);
    // Three birds crossing the dawn sky.
    context.strokeStyle = '#3a3a3a';
    context.lineWidth = 2.5;
    for (let i = 0; i < 3; i += 1) {
      const bx = ((now * 22 + i * 180 + 300) % 1400) - 60;
      const by = 120 + i * 26 + Math.sin(now * 2 + i) * 6;
      context.beginPath();
      context.moveTo(bx - 9, by);
      context.quadraticCurveTo(bx, by - 7, bx + 9, by);
      context.stroke();
    }
  }

  function drawTree(x, y, s, color) {
    context.fillStyle = '#5a4632';
    context.fillRect(x - 3 * s, y - 26 * s, 6 * s, 26 * s);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, y - 78 * s);
    context.lineTo(x - 26 * s, y - 20 * s);
    context.lineTo(x + 26 * s, y - 20 * s);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(x, y - 58 * s);
    context.lineTo(x - 20 * s, y - 8 * s);
    context.lineTo(x + 20 * s, y - 8 * s);
    context.closePath();
    context.fill();
  }

  function drawFar(now, state) {
    // Rolling hills and the tree line at the horizon.
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.horizonY);
    context.quadraticCurveTo(320, 258, 640, FIELD.horizonY);
    context.quadraticCurveTo(960, 262, 1280, FIELD.horizonY);
    context.lineTo(1280, FIELD.horizonY + 40);
    context.lineTo(0, FIELD.horizonY + 40);
    context.closePath();
    context.fill();
    // The forest the turkey is running toward: it thickens as the goal nears.
    const forest = Math.max(0, Math.min(1, (state.distance - 1200) / 300));
    const treeCount = 6 + Math.floor(forest * 22);
    for (let i = 0; i < treeCount; i += 1) {
      const tx = (i * 1280) / treeCount + (i % 2) * 30;
      drawTree(tx, FIELD.horizonY + 8, 0.5 + forest * 0.9 + (i % 3) * 0.15, i % 2 ? PALETTE.tree : PALETTE.treeDark);
    }
    // The red barn, silo and windmill of the farm left behind.
    context.fillStyle = PALETTE.barn;
    context.fillRect(238, 236, 120, 64);
    context.fillStyle = PALETTE.barnRoof;
    context.beginPath();
    context.moveTo(228, 238);
    context.lineTo(298, 204);
    context.lineTo(368, 238);
    context.closePath();
    context.fill();
    context.fillStyle = '#fff6e8';
    context.fillRect(292, 258, 16, 42);
    context.fillStyle = PALETTE.silo;
    context.fillRect(372, 226, 26, 74);
    context.beginPath();
    context.arc(385, 226, 13, Math.PI, 0);
    context.fill();
    // Windmill, blades turning slowly.
    context.strokeStyle = '#6b4f30';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(950, 300);
    context.lineTo(938, 236);
    context.moveTo(950, 300);
    context.lineTo(962, 236);
    context.stroke();
    context.save();
    context.translate(950, 232);
    context.rotate(now * 0.7);
    context.strokeStyle = '#8a6a42';
    context.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      context.rotate(Math.PI / 2);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(0, -34);
      context.stroke();
      context.fillStyle = 'rgba(255, 248, 236, 0.85)';
      context.fillRect(-2, -34, 10, 8);
    }
    context.restore();
    ellipse(950, 232, 6, 6, '#5a4632');
  }

  function drawGround(state) {
    // Grass on both sides of the track.
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, FIELD.horizonY + 20, FIELD.width, FIELD.height - FIELD.horizonY - 20);
    context.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 26; i += 1) {
      const gx = (i * 97 + 31) % 1280;
      const gy = FIELD.horizonY + 60 + ((i * 53) % 380);
      context.fillRect(gx, gy, 26, 4);
    }
    // The dirt track, wide at the player and narrow at the horizon.
    context.fillStyle = dirtGradient;
    context.beginPath();
    context.moveTo(560, FIELD.horizonY);
    context.lineTo(720, FIELD.horizonY);
    context.lineTo(1120, FIELD.height);
    context.lineTo(160, FIELD.height);
    context.closePath();
    context.fill();
    // Lane guides, dashed and scrolling with the distance.
    context.strokeStyle = PALETTE.laneLine;
    context.lineWidth = 3;
    context.setLineDash([26, 22]);
    context.lineDashOffset = -(state.distance * 9) % 48;
    for (const edge of [-0.5, 0.5]) {
      context.beginPath();
      context.moveTo(FIELD.centreX + edge * 215 * 0.15, FIELD.horizonY);
      context.lineTo(FIELD.centreX + edge * 215, FIELD.height);
      context.stroke();
    }
    context.setLineDash([]);
    // Fence posts marching down both edges of the track.
    for (let k = 0; k < 9; k += 1) {
      const z = VIEW_METRES - (((state.distance % 7) + k * 7) % VIEW_METRES);
      const d = z / VIEW_METRES;
      for (const side of [-1, 1]) {
        const p = project(d, side * 1.55);
        context.fillStyle = PALETTE.fence;
        context.fillRect(p.x - 3 * p.s, p.y - 34 * p.s, 6 * p.s, 34 * p.s);
      }
    }
  }

  function drawDecor(state) {
    const items = [...state.decor].sort((a, b) => b.z - a.z);
    for (const d of items) {
      const p = project(d.z / VIEW_METRES, d.side * (1.7 + d.offset * 0.5));
      if (d.kind === 'tuft') {
        context.strokeStyle = PALETTE.grassDark;
        context.lineWidth = 2.5 * p.s;
        for (let i = -1; i <= 1; i += 1) {
          context.beginPath();
          context.moveTo(p.x + i * 6 * p.s, p.y);
          context.quadraticCurveTo(p.x + i * 8 * p.s, p.y - 16 * p.s, p.x + i * 11 * p.s, p.y - 20 * p.s);
          context.stroke();
        }
      } else if (d.kind === 'pumpkin') {
        ellipse(p.x, p.y - 10 * p.s, 16 * p.s, 12 * p.s, '#e07b2a');
        context.fillStyle = '#3e6b34';
        context.fillRect(p.x - 2 * p.s, p.y - 26 * p.s, 4 * p.s, 8 * p.s);
      } else if (d.kind === 'flower') {
        context.fillStyle = ['#ff8fb0', '#fff3b0', '#c9a8ff'][d.variant];
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 5) * Math.PI * 2;
          ellipse(p.x + Math.cos(a) * 6 * p.s, p.y - 12 * p.s + Math.sin(a) * 6 * p.s, 4 * p.s, 4 * p.s, ['#ff8fb0', '#fff3b0', '#c9a8ff'][d.variant]);
        }
        ellipse(p.x, p.y - 12 * p.s, 4 * p.s, 4 * p.s, '#e8a33c');
      } else {
        ellipse(p.x, p.y - 4 * p.s, 12 * p.s, 8 * p.s, '#8a8a86');
      }
    }
  }

  /** The turkey seen from behind: tail fan first, head peeking over it, legs running. */
  function drawTurkeyAt(x, y, s, phase, air, sliding) {
    const bob = air ? 0 : Math.abs(Math.sin(phase * Math.PI * 2)) * 3 * s;
    const legSwing = air ? 0 : Math.sin(phase * Math.PI * 2) * 13 * s;
    context.save();
    context.translate(x, y - bob);
    if (sliding) context.scale(1.25, 0.62);
    // Legs.
    context.strokeStyle = PALETTE.leg;
    context.lineWidth = 5 * s;
    context.lineCap = 'round';
    if (air) {
      context.beginPath();
      context.moveTo(-8 * s, -8 * s);
      context.lineTo(-14 * s, 2 * s);
      context.moveTo(8 * s, -8 * s);
      context.lineTo(14 * s, 2 * s);
      context.stroke();
    } else {
      context.beginPath();
      context.moveTo(-8 * s, -10 * s);
      context.lineTo(-8 * s + legSwing, 0);
      context.moveTo(8 * s, -10 * s);
      context.lineTo(8 * s - legSwing, 0);
      context.stroke();
    }
    // Tail fan: five feathers spread wide, wider still in the air.
    const spread = air ? 1.25 : 1;
    for (let i = -2; i <= 2; i += 1) {
      const angle = (i / 2) * 1.05 * spread;
      context.save();
      context.translate(0, -52 * s);
      context.rotate(angle);
      context.fillStyle = PALETTE.tail[i + 2];
      context.beginPath();
      context.ellipse(0, -34 * s, 13 * s, 38 * s, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255, 246, 232, 0.85)';
      context.beginPath();
      context.ellipse(0, -62 * s, 5 * s, 9 * s, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    // Body.
    ellipse(0, -52 * s, 44 * s, 40 * s, PALETTE.turkeyBody);
    ellipse(-14 * s, -66 * s, 22 * s, 20 * s, PALETTE.turkeyLight);
    // Wing.
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(26 * s, -48 * s, 16 * s, 24 * s, 0.5, 0, Math.PI * 2);
    context.fill();
    // Head, beak, snood and wattle.
    ellipse(0, -104 * s, 15 * s, 14 * s, PALETTE.head);
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(-4 * s, -108 * s);
    context.lineTo(12 * s, -102 * s);
    context.lineTo(-4 * s, -98 * s);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.snood;
    context.fillRect(-2 * s, -118 * s, 4 * s, 12 * s);
    ellipse(4 * s, -92 * s, 5 * s, 7 * s, PALETTE.wattle);
    context.fillStyle = '#222';
    ellipse(6 * s, -108 * s, 2 * s, 2 * s, '#222');
    context.restore();
  }

  function drawFarmerAt(x, y, s, phase, lunging) {
    const legSwing = Math.sin(phase * Math.PI * 2) * 12 * s;
    context.save();
    context.translate(x, y);
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 6 * s;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-7 * s, -34 * s);
    context.lineTo(-7 * s + legSwing, 0);
    context.moveTo(7 * s, -34 * s);
    context.lineTo(7 * s - legSwing, 0);
    context.stroke();
    // Body: shirt and overalls.
    ellipse(0, -58 * s, 24 * s, 26 * s, PALETTE.farmerShirt);
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(-18 * s, -66 * s, 36 * s, 34 * s);
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(-14 * s, -84 * s, 5 * s, 20 * s);
    context.fillRect(9 * s, -84 * s, 5 * s, 20 * s);
    // Head with straw hat.
    ellipse(0, -96 * s, 14 * s, 13 * s, PALETTE.farmerSkin);
    ellipse(0, -104 * s, 22 * s, 5 * s, PALETTE.farmerHat);
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(0, -108 * s, 12 * s, 7 * s, 0, Math.PI, 0);
    context.fill();
    context.fillStyle = '#222';
    ellipse(-5 * s, -98 * s, 2 * s, 2 * s, '#222');
    ellipse(5 * s, -98 * s, 2 * s, 2 * s, '#222');
    // Pitchfork held forward, toward the turkey.
    context.save();
    context.translate(20 * s, -60 * s);
    context.rotate(lunging ? -0.5 : -0.25);
    context.strokeStyle = '#6b4f30';
    context.lineWidth = 4 * s;
    context.beginPath();
    context.moveTo(0, 26 * s);
    context.lineTo(0, -30 * s);
    context.stroke();
    context.strokeStyle = '#dfe5ec';
    context.lineWidth = 3 * s;
    for (const px of [-7, 0, 7]) {
      context.beginPath();
      context.moveTo(px * s, -30 * s);
      context.lineTo(px * s, -44 * s);
      context.stroke();
    }
    context.restore();
    context.restore();
  }

  function drawHay(p, s) {
    // A round bale: a shaded side under a spiral top, so it reads as a bale, not a disc.
    context.fillStyle = PALETTE.hayDark;
    context.fillRect(p.x - 52 * s, p.y - 26 * s, 104 * s, 28 * s);
    context.strokeStyle = '#a87e1e';
    context.lineWidth = 2 * s;
    for (const off of [-30, 0, 30]) {
      context.beginPath();
      context.moveTo(p.x + off * s, p.y - 24 * s);
      context.lineTo(p.x + off * s, p.y - 2 * s);
      context.stroke();
    }
    ellipse(p.x, p.y - 26 * s, 52 * s, 30 * s, PALETTE.hay);
    ellipse(p.x, p.y - 26 * s, 40 * s, 20 * s, PALETTE.hayDark);
    context.strokeStyle = PALETTE.hayDark;
    context.lineWidth = 2 * s;
    context.beginPath();
    context.arc(p.x, p.y - 26 * s, 22 * s, 0, Math.PI * 1.5);
    context.stroke();
  }

  function drawFence(p, s) {
    context.fillStyle = PALETTE.fence;
    context.fillRect(p.x - 46 * s, p.y - 52 * s, 8 * s, 52 * s);
    context.fillRect(p.x + 38 * s, p.y - 52 * s, 8 * s, 52 * s);
    context.fillStyle = PALETTE.fenceDark;
    context.fillRect(p.x - 52 * s, p.y - 44 * s, 104 * s, 8 * s);
    context.fillRect(p.x - 52 * s, p.y - 24 * s, 104 * s, 8 * s);
  }

  function drawOven(p, s, now) {
    // A black farm oven with a glowing door and a smoking chimney.
    context.fillStyle = PALETTE.oven;
    context.fillRect(p.x - 52 * s, p.y - 150 * s, 104 * s, 150 * s);
    context.fillStyle = '#1a1a1e';
    context.fillRect(p.x - 52 * s, p.y - 150 * s, 104 * s, 12 * s);
    context.fillRect(p.x + 28 * s, p.y - 178 * s, 18 * s, 30 * s);
    const flicker = 0.75 + Math.sin(now * 9) * 0.15 + Math.sin(now * 23) * 0.1;
    context.fillStyle = `rgba(255, 122, 42, ${flicker})`;
    context.beginPath();
    context.arc(p.x, p.y - 62 * s, 26 * s, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a1c08';
    context.beginPath();
    context.arc(p.x, p.y - 62 * s, 18 * s, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#888';
    context.lineWidth = 3 * s;
    context.beginPath();
    context.moveTo(p.x - 26 * s, p.y - 62 * s);
    context.lineTo(p.x + 26 * s, p.y - 62 * s);
    context.stroke();
    // Smoke curls.
    context.fillStyle = 'rgba(220, 220, 220, 0.55)';
    for (let i = 0; i < 3; i += 1) {
      const t = ((now * 0.5 + i / 3) % 1);
      ellipse(p.x + 37 * s + Math.sin(t * 5) * 8 * s, p.y - (178 + t * 60) * s, (6 + t * 10) * s, (5 + t * 8) * s, 'rgba(220, 220, 220, 0.5)');
    }
    text('OVEN', p.x, p.y - 158 * s, Math.max(10, 15 * s), '#fff', 'center');
  }

  function drawKnife(p, s, now) {
    // A carving knife hangs from a branch, blade down at head height: slide under it.
    context.strokeStyle = '#5a4632';
    context.lineWidth = 5 * s;
    context.beginPath();
    context.moveTo(p.x - 60 * s, p.y - 168 * s);
    context.lineTo(p.x + 60 * s, p.y - 168 * s);
    context.stroke();
    const sway = Math.sin(now * 2.2 + p.x) * 4 * s;
    context.save();
    context.translate(p.x + sway, 0);
    context.strokeStyle = '#8a6a42';
    context.lineWidth = 3 * s;
    context.beginPath();
    context.moveTo(0, p.y - 168 * s);
    context.lineTo(0, p.y - 150 * s);
    context.stroke();
    // Handle then blade, tip pointing down, bottom at 70 px above the ground.
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(-7 * s, p.y - 152 * s, 14 * s, 26 * s);
    context.fillStyle = PALETTE.knifeBlade;
    context.beginPath();
    context.moveTo(-11 * s, p.y - 126 * s);
    context.lineTo(11 * s, p.y - 126 * s);
    context.lineTo(0, p.y - 70 * s);
    context.closePath();
    context.fill();
    // A glint that travels down the blade.
    const glint = ((now * 0.7) % 1) * 56;
    context.fillStyle = 'rgba(255, 255, 255, 0.9)';
    context.fillRect(-2 * s, p.y - (126 - glint) * s, 4 * s, 10 * s);
    context.restore();
  }

  function drawCorn(p, s, gold, air, now) {
    const y = air ? p.y - 95 * s : p.y - 30 * s;
    const bob = Math.sin(now * 3 + p.x) * 3 * s;
    context.save();
    context.translate(p.x, y + bob);
    context.rotate(0.35);
    if (gold) {
      const glow = context.createRadialGradient(0, 0, 4, 0, 0, 40 * s);
      glow.addColorStop(0, 'rgba(255, 215, 0, 0.7)');
      glow.addColorStop(1, 'rgba(255, 215, 0, 0)');
      context.fillStyle = glow;
      context.fillRect(-40 * s, -40 * s, 80 * s, 80 * s);
    }
    ellipse(0, 0, 13 * s, 24 * s, gold ? PALETTE.goldCorn : PALETTE.corn);
    context.strokeStyle = gold ? '#b8860b' : '#c99a2a';
    context.lineWidth = 2 * s;
    for (const off of [-6, 0, 6]) {
      context.beginPath();
      context.moveTo(off * s, -18 * s);
      context.lineTo(off * s, 18 * s);
      context.stroke();
    }
    context.fillStyle = '#3e6b34';
    context.beginPath();
    context.moveTo(-10 * s, 18 * s);
    context.lineTo(0, 30 * s);
    context.lineTo(10 * s, 18 * s);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawPie(p, s, now) {
    const y = p.y - 26 * s + Math.sin(now * 3 + p.x) * 3 * s;
    context.save();
    context.translate(p.x, y);
    context.fillStyle = PALETTE.pie;
    context.beginPath();
    context.moveTo(-20 * s, 10 * s);
    context.lineTo(20 * s, 10 * s);
    context.lineTo(0, -16 * s);
    context.closePath();
    context.fill();
    context.fillStyle = '#e8b06a';
    context.beginPath();
    context.moveTo(-16 * s, 10 * s);
    context.lineTo(16 * s, 10 * s);
    context.lineTo(0, -10 * s);
    context.closePath();
    context.fill();
    context.fillStyle = '#a34a2a';
    ellipse(0, -2 * s, 4 * s, 3 * s, '#a34a2a');
    context.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    context.lineWidth = 2 * s;
    context.beginPath();
    context.moveTo(-4 * s, -14 * s);
    context.quadraticCurveTo(-8 * s, -24 * s, -3 * s, -30 * s);
    context.stroke();
    context.restore();
  }

  function drawEntities(state, now) {
    const items = [...state.entities].sort((a, b) => b.z - a.z);
    for (const e of items) {
      const p = project(e.z / VIEW_METRES, e.lane);
      if (e.kind === KIND_HAY) drawHay(p, p.s);
      else if (e.kind === KIND_FENCE) drawFence(p, p.s);
      else if (e.kind === KIND_OVEN) drawOven(p, p.s, now);
      else if (e.kind === KIND_KNIFE) drawKnife(p, p.s, now);
      else if (e.kind === KIND_CORN) drawCorn(p, p.s, false, e.air, now);
      else if (e.kind === KIND_GOLD) drawCorn(p, p.s, true, e.air, now);
      else if (e.kind === KIND_PIE) drawPie(p, p.s, now);
    }
  }

  function drawHeart(x, y, s, filled) {
    context.fillStyle = filled ? PALETTE.heart : PALETTE.heartEmpty;
    context.beginPath();
    context.moveTo(x, y + 8 * s);
    context.bezierCurveTo(x - 12 * s, y - 4 * s, x - 6 * s, y - 12 * s, x, y - 5 * s);
    context.bezierCurveTo(x + 6 * s, y - 12 * s, x + 12 * s, y - 4 * s, x, y + 8 * s);
    context.fill();
  }

  function drawHud(state, best, muted, now) {
    // Score, top left, on a dark chip so clouds never wash it out.
    context.fillStyle = 'rgba(42, 33, 24, 0.55)';
    context.fillRect(14, 12, 232, 68);
    text(scoreLabel(state.score.toLocaleString('en-US')), 24, 46, 30, PALETTE.text, 'left', 'bold ');
    text(bestLabel(best.toLocaleString('en-US')), 24, 72, 16, PALETTE.muted, 'left');
    // Progress to the forest, top centre.
    const barX = 430;
    const barW = 420;
    const barY = 26;
    const frac = Math.min(1, state.distance / GOAL_METRES);
    context.fillStyle = 'rgba(42, 33, 24, 0.55)';
    context.fillRect(barX - 8, barY - 6, barW + 16, 30);
    context.fillStyle = '#5a4632';
    context.fillRect(barX, barY, barW, 14);
    context.fillStyle = PALETTE.grass;
    context.fillRect(barX, barY, barW * frac, 14);
    // Turkey marker and forest marker on the bar.
    ellipse(barX + barW * frac, barY + 7, 9, 9, PALETTE.turkeyBody);
    drawTree(barX + barW + 8, barY + 14, 0.42, PALETTE.treeDark);
    const remaining = Math.max(0, Math.ceil(GOAL_METRES - state.distance));
    text(forestLabel(`${remaining.toLocaleString('en-US')} m to the forest`), FIELD.centreX, barY + 40, 15, PALETTE.text, 'center');
    // Hearts and the two buttons, top right; speed sits below them, clear of both,
    // on its own dark chip so it reads against the bright sky.
    for (let i = 0; i < HEARTS_MAX; i += 1) drawHeart(1010 - i * 34, 30, 1.15, i < state.hearts);
    context.fillStyle = 'rgba(42, 33, 24, 0.55)';
    context.fillRect(1188, 62, 80, 24);
    text(`${Math.round(state.speed)} m/s`, 1256, 78, 16, PALETTE.text, 'right');
    context.fillStyle = 'rgba(42, 33, 24, 0.55)';
    context.fillRect(1040, 16, 52, 44);
    context.fillRect(1160, 16, 52, 44);
    context.fillStyle = PALETTE.text;
    context.fillRect(1058, 28, 5, 20);
    context.fillRect(1068, 28, 5, 20);
    text(muted ? '✕' : '♪', 1186, 50, 26, PALETTE.text, 'center', 'bold ');
    // Combo badge above the turkey when it is paying off.
    if (state.comboMult > 1) {
      const px = FIELD.centreX + state.lane * 215;
      const pulse = 1 + Math.sin(now * 6) * 0.06;
      context.save();
      context.translate(px, 500);
      context.scale(pulse, pulse);
      textOutlined(`COMBO x${state.comboMult}`, 0, 0, 26, '#ffd700', '#5a3200', 'center', 'bold ');
      context.restore();
    }
    // The farmer is close: warn the player.
    if (state.farmerGap < 0.4 && !state.over && !state.won) {
      const blink = Math.floor(now * 4) % 2 === 0;
      if (blink) textOutlined("HE'S CLOSE!", 240, 130, 24, '#ff6b5e', '#4a0d08', 'left', 'bold ');
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.max);
      const px = FIELD.centreX + p.lane * 215 + p.x;
      const py = FIELD.groundY - 6 - p.y;
      if (p.kind === 'dust') {
        context.fillStyle = `rgba(210, 180, 140, ${alpha * 0.7})`;
        context.beginPath();
        context.arc(px, py, p.size, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'feather') {
        context.save();
        context.translate(px, py);
        context.rotate(p.x * 0.05);
        context.fillStyle = `rgba(168, 82, 45, ${alpha})`;
        context.beginPath();
        context.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      } else {
        context.fillStyle = `rgba(255, 233, 168, ${alpha})`;
        context.beginPath();
        context.arc(px, py, p.size * 0.6, 0, Math.PI * 2);
        context.fill();
      }
    }
    for (const pop of state.popups) {
      const alpha = Math.max(0, pop.life / pop.max);
      const px = FIELD.centreX + pop.lane * 215;
      const py = 520 - (0.9 - pop.life) * 90;
      textOutlined(pop.text, px, py, 24, pop.color, 'rgba(42, 33, 24, 0.8)', 'center', 'bold ');
      void alpha;
    }
  }

  function drawPlayer(state, now) {
    const px = FIELD.centreX + state.lane * 215;
    const py = FIELD.groundY - state.jumpY * 150;
    const phase = state.elapsed * 2.2;
    if (state.invulnerable > 0 && Math.floor(state.invulnerable * 10) % 2 === 0) return; // blink after a hit
    drawTurkeyAt(px, py, 1, phase, state.jumpY > 0.05, state.sliding > 0);
  }

  function drawFarmer(state, now) {
    const fx = 60 + state.farmerGap * 150;
    const fy = FIELD.groundY + 6;
    const phase = state.elapsed * 2.4;
    drawFarmerAt(fx, fy, 0.95, phase, state.farmerGap < 0.35);
    if (state.farmerGap < 0.35) {
      textOutlined('!', fx + 34, fy - 150, 34, '#ff6b5e', '#4a0d08', 'center', 'bold ');
    }
  }

  function drawField(state, screen, now) {
    drawSky(now);
    drawFar(now, state);
    drawGround(state);
    drawDecor(state);
    drawEntities(state, now);
    // The title screen draws its own bigger turkey and farmer; the field ones would double them.
    if (screen !== SCREEN_TITLE) {
      drawFarmer(state, now);
      drawPlayer(state, now);
    }
    drawParticles(state);
    // Speed lines at a full sprint.
    if (state.speed > 16) {
      context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      context.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const y = 360 + ((i * 67 + Math.floor(now * 300)) % 320);
        const len = 40 + (i % 3) * 30;
        context.beginPath();
        context.moveTo(i % 2 ? 60 : 1220, y);
        context.lineTo((i % 2 ? 60 : 1220) + (i % 2 ? len : -len), y);
        context.stroke();
      }
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 36 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20, 14, 10, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 4;
    context.strokeRect(x, y, width, height);
    textOutlined(title, FIELD.width / 2, y + 82, 52, PALETTE.text, 'rgba(0,0,0,0.6)', 'center', 'bold ');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 140 + i * 36, 22, PALETTE.muted, 'center');
    }
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.corn, 'center');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, ui) {
    const now = ui.now;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#1b1f2a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    let shakeX = 0;
    let shakeY = 0;
    if (state.shake > 0) {
      shakeX = (Math.random() - 0.5) * state.shake * 26;
      shakeY = (Math.random() - 0.5) * state.shake * 18;
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state, screen, now);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(20, 14, 10, 0.35)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      textOutlined('TURKEY RUN', FIELD.centreX, 150, 84, '#ffd76a', '#4a2408', 'center', 'bold ');
      textOutlined('Escape Thanksgiving!', FIELD.centreX, 200, 30, PALETTE.text, 'rgba(0,0,0,0.6)', 'center');
      drawTurkeyAt(FIELD.centreX, 560, 1.5, now * 1.2, false, false);
      drawFarmerAt(210, 566, 1.1, now * 1.4, false);
      text('Giblet the turkey is on the run. The farmer is right behind him,', FIELD.centreX, 618, 20, PALETTE.text, 'center');
      text('and the farm is full of hay bales, fences, ovens and carving knives.', FIELD.centreX, 644, 20, PALETTE.text, 'center');
      text('← → switch lane    ↑ jump    ↓ slide    P pause    M mute', FIELD.centreX, 676, 18, PALETTE.muted, 'center');
      const blink = Math.floor(now * 2) % 2 === 0;
      if (blink) text('Press ENTER or tap to run', FIELD.centreX, 700, 22, PALETTE.corn, 'center', 'bold ');
      if (best > 0) text(bestLabel(`${best.toLocaleString('en-US')} m best escape`), FIELD.centreX, 230, 18, PALETTE.muted, 'center');
      return;
    }
    drawHud(state, best, ui.muted, now);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The farmer will wait. The oven will not cool down.'], 'Press P to keep running', PALETTE.panelEdge);
    } else if (screen === SCREEN_CAUGHT) {
      drawPanel(
        'CAUGHT!',
        [
          finalScoreLabel(state.score.toLocaleString('en-US')),
          finalDistLabel(`${Math.floor(state.distance).toLocaleString('en-US')} m of ${GOAL_METRES.toLocaleString('en-US')} m`),
          finalCornLabel(`${state.corn} corn`),
          finalBestLabel(`${best.toLocaleString('en-US')} m`),
        ],
        'Press ENTER to run again',
        '#e5534b',
      );
      text('The farmer got Giblet. Thanksgiving is ruined — for Giblet.', FIELD.centreX, 560, 20, PALETTE.text, 'center');
    } else if (screen === SCREEN_ESCAPED) {
      drawPanel(
        'ESCAPED!',
        [
          finalScoreLabel(state.score.toLocaleString('en-US')),
          finalDistLabel(`${GOAL_METRES.toLocaleString('en-US')} m — the whole farm!`),
          finalCornLabel(`${state.corn} corn`),
          finalBestLabel(`${best.toLocaleString('en-US')} m`),
        ],
        'Press ENTER to run again',
        '#7cb350',
      );
      text('Giblet made it to the forest. No turkey dinner this year.', FIELD.centreX, 560, 20, PALETTE.text, 'center');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

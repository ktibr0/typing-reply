import { sceneAt } from '../timeline/scenes';
import { drawGrip } from './grip';
import { drawGestureAccent, gestureTip, sceneTip } from './gestures';
import { drawGlass, drawRag } from './worker';
import { drawLimb } from './paws';
import type { Mode, Timeline } from '../timeline';
import { HOLD_ANCHOR, MOUTH_SCALE, breakAt, breakPose, drawHoldingHand } from './breaks';
import { SCREEN_W, SCREEN_H, keyCenter } from './scene';
import type { Ctx2D, Pt } from './types';

/**
 * Drawn hands. Finger paths are deterministic: they are built from timeline events
 * (a finger lands on a key exactly at the press time), so a frame depends only on t.
 */

interface Waypoint extends Pt {
  arrive: number;
  leave: number;
  press: boolean;
}

interface Finger {
  sceneHand?: boolean;
  character?: Mode;
  kind: 'thumb' | 'index' | 'party';
  /** Where the finger starts (its base, inside the palm). */
  base: Pt;
  /** Resting position. */
  home: Pt;
  /** Palm/fist centre and radii. */
  palm: { x: number; y: number; rx: number; ry: number };
  width: number;
  /** Travel time between keys, s. */
  travel: number;
  /** If the pause is longer than this, the finger returns home. */
  idle: number;
  /** Which way the knuckle bends (±1). */
  bend: number;
  /** Long manicured nail instead of a short natural one. */
  longNail?: boolean;
  waypoints: Waypoint[];
}

const DWELL = 0.06;
const PRESS_WINDOW = 0.08;

const SKIN = { fill: '#efc3a0', edge: '#c98e6b', nail: '#f9e2d6', nailEdge: '#ddb19c' };
/** Manicure: glossy raspberry almond nails. */
const POLISH = { fill: '#d81b60', edge: '#9c0f43', shine: 'rgba(255,255,255,0.55)' };

const CHARACTER_WIDTHS: Partial<Record<Mode, number>> = {
  cat: 62,
  dad: 58,
  secretary: 24,
  boss: 44,
  programmer: 31,
  mittens: 68,
  worker: 48,
  t9: 25,
  duel: 32,
};

function createFingers(mode: Mode): Finger[] {
  const character = mode;
  const width = CHARACTER_WIDTHS[mode];
  if (width !== undefined) {
    const single = ['dad', 'boss', 't9'].includes(character);
    return Array.from({ length: single ? 1 : 2 }, (_, i) => {
      const side = i === 0 ? -1 : 1;

      return {
        character,
        kind: 'thumb',
        base: { x: single ? SCREEN_W / 2 + 70 : SCREEN_W / 2 + side * 170, y: SCREEN_H + 65 },
        home: { x: single ? SCREEN_W / 2 + 55 : SCREEN_W / 2 + side * 100, y: SCREEN_H - 70 },
        palm: {
          x: single ? SCREEN_W / 2 + 100 : SCREEN_W / 2 + side * 190,
          y: SCREEN_H + 115,
          rx: width * 2.1,
          ry: 125,
        },
        width,
        travel: character === 'secretary' ? 0.09 : character === 't9' ? 0.34 : 0.18,
        idle: character === 'programmer' ? 0.5 : 1.5,
        bend: side,
        longNail: character === 'secretary',
        waypoints: [],
      };
    });
  }
  if (mode === 'grandpa' || mode === 'party') {
    const party = mode === 'party';
    return [
      {
        kind: party ? 'party' : 'index',
        base: { x: party ? 240 : 300, y: 960 },
        home: { x: party ? 195 : 285, y: 790 },
        palm: { x: 330, y: 1010, rx: 110, ry: 95 },
        width: party ? 34 : 26,
        travel: party ? 0.56 : 0.35,
        idle: 4,
        bend: 1,
        waypoints: [],
      },
    ];
  }
  const manicure = mode === 'manicure';
  const thumb = (side: -1 | 1): Finger => ({
    kind: 'thumb',
    base: { x: SCREEN_W / 2 + side * 200, y: 890 },
    home: { x: SCREEN_W / 2 + side * 125, y: 805 },
    palm: { x: SCREEN_W / 2 + side * 245, y: 930, rx: manicure ? 78 : 85, ry: manicure ? 120 : 130 },
    width: manicure ? 29 : 34,
    longNail: manicure,
    travel: 0.14,
    idle: 1.2,
    bend: side,
    waypoints: [],
  });
  return [thumb(-1), thumb(1)];
}

const planCache = new WeakMap<Timeline, Finger[]>();

function plan(tl: Timeline): Finger[] {
  const cached = planCache.get(tl);
  if (cached) return cached;

  const fingers = createFingers(tl.mode);
  for (const finger of fingers) finger.sceneHand = tl.scenes.length > 0 && !finger.character;
  const targets: { t: number; pos: Pt; press: boolean }[][] = fingers.map(() => []);
  let lastThumb = 1;

  for (const e of tl.events) {
    if (e.type === 'press' && e.drop) continue;
    const pos = keyCenter(e.kb, e.type === 'send' ? 'send' : e.key);
    let fi = 0;
    if (fingers.length === 2) {
      if (tl.mode === 'duel') {
        fi = e.type !== 'send' && e.key === 'backspace' ? 1 : 0;
        if (e.type === 'send') targets[1]!.push({ t: e.t, pos: { x: pos.x + 16, y: pos.y + 49 }, press: false });
      } else if (e.type === 'send') fi = 1;
      else if (e.type === 'press' && e.key === 'space')
        fi = 1 - lastThumb; // space: alternate thumbs
      else fi = pos.x < SCREEN_W / 2 ? 0 : 1;
      if (e.type !== 'hover') lastThumb = fi;
    }
    targets[fi]!.push({ t: e.t, pos, press: e.type !== 'hover' });
  }

  fingers.forEach((f, i) => {
    const wps: Waypoint[] = [{ ...f.home, arrive: -Infinity, leave: -Infinity, press: false }];
    for (const tg of targets[i]!) {
      const prev = wps[wps.length - 1]!;
      if (Number.isFinite(prev.arrive)) prev.leave = Math.min(prev.leave, prev.arrive + (tg.t - prev.arrive) * 0.4);
      if (prev.leave !== -Infinity && tg.t - prev.leave > f.idle + f.travel * 2) {
        wps.push({ ...f.home, arrive: prev.leave + f.travel, leave: tg.t - f.travel, press: false });
      } else if (prev.leave === -Infinity) {
        prev.leave = tg.t - f.travel;
      }
      wps.push({ ...tg.pos, arrive: tg.t, leave: tg.t + DWELL, press: tg.press });
    }
    const last = wps[wps.length - 1]!;
    if (last.leave === -Infinity) last.leave = Infinity;
    else wps.push({ ...f.home, arrive: last.leave + f.travel * 2, leave: Infinity, press: false });
    f.waypoints = wps;
  });

  planCache.set(tl, fingers);
  return fingers;
}

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function fingerAt(f: Finger, t: number): { tip: Pt; press: number } {
  const w = f.waypoints;
  let i = 0;
  while (i + 1 < w.length && w[i + 1]!.arrive <= t) i++;
  const a = w[i]!;
  const b = w[i + 1];

  let tip: Pt = a;
  if (b && t > a.leave) {
    const start = Math.max(a.leave, b.arrive - f.travel);
    const p = ease(clamp01((t - start) / Math.max(1e-6, b.arrive - start)));
    const arc = Math.sin(Math.PI * p) * (f.character === 'programmer' ? 32 : 16);
    tip = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p - arc };
  }

  let press = 0;
  for (const wp of [a, b]) {
    if (wp?.press) press = Math.max(press, 1 - Math.abs(t - wp.arrive) / PRESS_WINDOW);
  }

  if (f.kind === 'index') {
    // Grandpa's tremor.
    tip = {
      x:
        tip.x +
        (1 - clamp01(press)) *
          (1.6 * Math.sin(t * 13.1) + 1.1 * Math.sin(t * 7.3) + 7 * Math.sin(t * 1.3) ** 8),
      y: tip.y + (1 - clamp01(press)) * 1.4 * Math.sin(t * 11.7 + 1),
    };
  }
  if (f.kind === 'party') {
    // Swing past the target on approach, settle exactly when the key is pressed.
    const sway = (1 - clamp01(press)) * (0.7 + 0.3 * Math.cos(2.4 * t));
    tip = {
      x: tip.x + sway * (58 * Math.sin(5.2 * t) + 22 * Math.sin(9 * t)),
      y: tip.y + sway * 34 * Math.cos(4.1 * t),
    };
  }
  return { tip, press: clamp01(press) };
}

/** pxPerPt — frame pixels per scene point (shadow sizes are in pixels). */
export function drawHands(ctx: Ctx2D, tl: Timeline, t: number, pxPerPt: number, voiceBottom = 499, frame = sceneAt(tl.scenes, t)): void {
  const gesture = tl.gestures.find(g => t >= g.t0 && t < g.t1);
  const u = gesture ? (t - gesture.t0) / (gesture.t1 - gesture.t0) : 0;
  if (tl.mode === 'worker') {
    const wipe = tl.gestures.find(g => g.kind === 'wipe');
    drawGlass(ctx, wipe ? clamp01(((t - wipe.t0) / (wipe.t1 - wipe.t0) - 0.32) * 20) : 0);
  }
  const brk = breakAt(tl, t);
  const fingers = plan(tl);
  fingers.forEach((f, i) => {
    if (frame && frame.kind !== 'wipe') {
      const right = fingers.length === 1 ? frame.kind !== 'compress' && frame.kind !== 'listen' : i === 1;
      const tip = sceneTip(frame, right, fingerAt(f, frame.t0).tip, fingerAt(f, frame.t1).tip, voiceBottom);
      if (tip) return drawFinger(ctx, f, tip, 0, pxPerPt);
    }
    if (gesture) {
      const start = fingerAt(f, gesture.t0);
      const end = fingerAt(f, gesture.t1);
      const right = i === 1 || fingers.length === 1;
      const tip = gestureTip(gesture.kind, u, right, start.tip, end.tip);
      if (gesture.kind === 'wipe' && right) {
        if (frame?.kind === 'wipe') tip.y += 99 * clamp01(Math.min(u, 1 - u) * 5);
        drawRag(ctx, tip, u, pxPerPt);
      }
      const press = start.press * clamp01(1 - 12 * u) + end.press * clamp01(12 * u - 11);
      return drawFinger(ctx, f, tip, press, pxPerPt);
    }
    const { tip, press } = fingerAt(f, t);
    // Breaks: the right hand steps away for coffee or a smoke (see breaks.ts).
    if (!brk || i !== 1) return drawFinger(ctx, f, tip, press, pxPerPt);
    const pose = breakPose(brk, t);
    ctx.save();
    ctx.translate(pose.offset.x, pose.offset.y);
    if (pose.prop) {
      const k = 1 + (MOUTH_SCALE - 1) * pose.raise; // closer to the camera
      ctx.translate(HOLD_ANCHOR.x, HOLD_ANCHOR.y);
      ctx.scale(k, k);
      ctx.translate(-HOLD_ANCHOR.x, -HOLD_ANCHOR.y);
      drawHoldingHand(ctx, pose, t, pxPerPt);
    } else {
      drawFinger(ctx, f, tip, 0, pxPerPt);
    }
    ctx.restore();
  });
  if (gesture) drawGestureAccent(ctx, gesture, u);
}

function drawFinger(ctx: Ctx2D, f: Finger, touch: Pt, press: number, pxPerPt: number): void {
  if (f.character === 'cat' || f.character === 'mittens') {
    return drawLimb(ctx, f.character, f.bend, f.base, touch, press, pxPerPt);
  }
  const lift = 1 - press;
  const w = f.width * (1 + 0.08 * lift + 0.1 * press);
  const material = characterMaterial(f.character);

  const dx = touch.x - f.base.x;
  // As the fingertip exits below the phone the wrist must follow it,
  // otherwise the hand pivots around a fixed wrist and swings back on screen.
  const dy = Math.min(touch.y - f.base.y, -85);
  const len = Math.hypot(dx, dy) || 1;
  const dir = { x: dx / len, y: dy / len };
  const perp = { x: -dir.y, y: dir.x };

  // Fingertip sits slightly below the touch point so the key and its popup stay visible.
  const tip = { x: touch.x - dir.x * w * 0.3, y: touch.y - dir.y * w * 0.3 };
  const grip = f.kind === 'index' ? 'grandpa'
    : f.character === 'worker' || f.character === 'duel' || f.character === 'boss' ? f.character : f.sceneHand ? 'plain' : null;
  const reach = grip === 'worker' ? 139 : grip === 'grandpa' ? 101 : 116;
  const base = grip ? { x: tip.x - dir.x * reach, y: tip.y - dir.y * reach } : f.base;
  const bend = (grip ? 6 : len * 0.12) * f.bend * (perp.x < 0 ? -1 : 1);
  const knuckle = {
    x: (base.x + tip.x) / 2 + perp.x * bend,
    y: (base.y + tip.y) / 2 + perp.y * bend,
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = (6 + 12 * lift) * pxPerPt;
  ctx.shadowOffsetX = (3 + 7 * lift) * pxPerPt;
  ctx.shadowOffsetY = (5 + 9 * lift) * pxPerPt;

  const palm = () => {
    ctx.fillStyle = material.fill;
    ctx.beginPath();
    ctx.ellipse(f.palm.x, f.palm.y, f.palm.rx, f.palm.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  if (grip) {
    drawGrip(ctx, tip, Math.atan2(dy, dx), grip === 'boss' ? 1 : f.bend, grip, material);
    ctx.shadowColor = 'transparent';
  } else palm();

  // Finger: outline, then fill
  const stroke = (color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(knuckle.x, knuckle.y, tip.x, tip.y);
    ctx.stroke();
  };
  if (grip) {
    // Let the outline end at the knuckle, so the finger joins the palm.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(base.x - perp.x * w, base.y - perp.y * w);
    ctx.lineTo(tip.x + dir.x * w - perp.x * w, tip.y + dir.y * w - perp.y * w);
    ctx.lineTo(tip.x + dir.x * w + perp.x * w, tip.y + dir.y * w + perp.y * w);
    ctx.lineTo(base.x + perp.x * w, base.y + perp.y * w);
    ctx.clip();
  }
  stroke(material.edge, w + 3);
  if (grip) ctx.restore();
  ctx.shadowColor = 'transparent';
  stroke(material.fill, w);

  if (!grip) {
    palm();
    ctx.strokeStyle = material.edge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  stroke(material.fill, w);

  // Nail, aligned with the last finger segment
  const angle = Math.atan2(tip.y - knuckle.y, tip.x - knuckle.x);
  ctx.translate(tip.x, tip.y);
  ctx.rotate(angle);
  drawCharacterDetails(ctx, f, w);
  ctx.restore();
}

/** Almond-shaped polished nail that sticks out past the fingertip (local coords: +x = towards the tip). */
function drawLongNail(ctx: Ctx2D, w: number): void {
  const back = -w * 0.38;
  const half = w * 0.3;
  const shoulder = w * 0.42;
  const point = w * 0.95;
  ctx.beginPath();
  ctx.moveTo(back + half, -half);
  ctx.lineTo(shoulder, -half);
  ctx.quadraticCurveTo(point * 0.92, -half * 0.75, point, 0);
  ctx.quadraticCurveTo(point * 0.92, half * 0.75, shoulder, half);
  ctx.lineTo(back + half, half);
  ctx.arcTo(back, half, back, 0, half);
  ctx.arcTo(back, -half, back + half, -half, half);
  ctx.closePath();
  ctx.fillStyle = POLISH.fill;
  ctx.strokeStyle = POLISH.edge;
  ctx.lineWidth = 1.2;
  ctx.fill();
  ctx.stroke();

  // Gloss
  ctx.strokeStyle = POLISH.shine;
  ctx.lineWidth = w * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(back + w * 0.2, -half * 0.45);
  ctx.lineTo(shoulder + w * 0.12, -half * 0.45);
  ctx.stroke();
}

function characterMaterial(character: Mode | undefined): { fill: string; edge: string } {
  return character === 'worker' ? { fill: '#b7ad88', edge: '#726b50' } : SKIN;
}

function drawCharacterDetails(ctx: Ctx2D, f: Finger, w: number): void {
  if (f.character === 'worker') {
    ctx.strokeStyle = '#636850';
    ctx.lineWidth = 2;
    for (let n = 0; n < 5; n++) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.8 - n * 16, -w * 0.35);
      ctx.lineTo(-w * 0.65 - n * 16, w * 0.35);
      ctx.stroke();
    }
    ctx.fillStyle = '#61705b';
    for (let x = -w; x < 0; x += 10)
      for (let y = -w * 0.3; y < w * 0.3; y += 9) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, 7);
        ctx.fill();
      }
  } else if (f.longNail) drawLongNail(ctx, w);
  else {
    ctx.fillStyle = SKIN.nail;
    ctx.strokeStyle = SKIN.nailEdge;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-w * 0.42, -w * 0.29, w * 0.58, w * 0.58, w * 0.22);
    ctx.fill();
    ctx.stroke();
  }
  if (f.character === 'duel') {
    // Coloured boxing tape just behind the nail stays in view during a lunge.
    const wrap = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
    wrap.addColorStop(0, f.bend < 0 ? '#132d60' : '#6a1225');
    wrap.addColorStop(0.42, f.bend < 0 ? '#428cf1' : '#ed534d');
    wrap.addColorStop(1, f.bend < 0 ? '#164887' : '#9d2332');
    ctx.fillStyle = wrap;
    ctx.beginPath();
    ctx.roundRect(-w * 1.53, -w * 0.54, w * 0.83, w * 1.08, 4);
    ctx.fill();
    ctx.fillStyle = '#fff6db';
    for (const x of [-1.4, -0.91]) ctx.fillRect(x * w, -w * 0.52, 2.6, w * 1.04);
  }
  if (f.kind === 'index') {
    ctx.strokeStyle = '#b67f5d';
    ctx.lineWidth = 1.2;
    for (const x of [-33, -37, -41]) {
      ctx.beginPath();
      ctx.moveTo(x, -8);
      ctx.quadraticCurveTo(x + 4, 0, x, 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#ae714a8c';
    for (const [x, y, r] of [[-21, 5, 2.3], [-57, 2, 3], [-64, -3, 1.6]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (f.character === 'boss') {
    const gold = ctx.createLinearGradient(-w * 1.8, 0, -w, 0);
    gold.addColorStop(0, '#80500d');
    gold.addColorStop(0.4, '#ffe9a1');
    gold.addColorStop(1, '#b67c1e');
    ctx.fillStyle = gold;
    ctx.fillRect(-w * 1.7, -w * 0.52, w * 0.45, w * 1.04);
    ctx.fillStyle = '#e7b648';
    ctx.beginPath();
    ctx.ellipse(-w * 1.45, 0, w * 0.32, w * 0.29, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#8c5c13';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

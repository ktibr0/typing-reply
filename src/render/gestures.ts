import { analysis, listenTap, recordStart, restartTap, type SceneFrame } from '../timeline/scenes';
import type { Gesture } from '../timeline';
import { beats } from '../timeline/gestures';
import type { Ctx2D, Pt } from './types';

type Pose = [time: number, x: number, y: number];
const smooth = (p: number) => {
  const x = Math.max(0, Math.min(1, p));
  return x * x * (3 - 2 * x);
};

function path(u: number, from: Pt, to: Pt, poses: Pose[]): Pt {
  let prev = 0;
  let p = from;
  for (const [at, x, y] of poses.concat([[1, to.x, to.y]])) {
    if (u <= at) {
      const k = smooth((u - prev) / (at - prev));
      return { x: p.x + k * (x - p.x), y: p.y + k * (y - p.y) };
    }
    prev = at;
    p = { x, y };
  }
  return to;
}

// Each pair meets, recoils and pushes in a different direction. The final bout
// moves towards Send. In the first two bouts the eraser gets to Backspace.
const contacts = {
  clash: [[189, 643], [148, 625]],
  block: [[296, 678], [243, 702]],
  finish: [[237, 629], [314, 564]],
} as const;

export function gestureTip(kind: Gesture['kind'], u: number, right: boolean, from: Pt, to: Pt): Pt {
  const side = right ? 1 : -1;
  switch (kind) {
    case 'clash': case 'block': case 'finish': {
      const [a, b] = beats[kind];
      const [[x, y], [xx, yy]] = contacts[kind];
      const opening: Pose = kind === 'block' ? [0.21, right ? 363 : 220, right ? 706 : 615]
        : [0.17, right ? 324 : 77, right ? 666 : 680];
      const recoil: Pose = kind === 'finish' ? [0.83, right ? 381 : 277, right ? 558 : 603]
        : [0.82, right ? xx + 80 : xx - 96, right ? yy + 14 : yy + 72];
      return path(u, from, to, [opening, [a, x + side * 13, y],
        [a + 0.13, x + side * 61, y + side * 28], [b, xx + side * 13, yy], recoil]);
    }
    case 'forget':
      return path(u, from, to, [[0.12, 208, 632], [0.21, 164, 608], [0.35, 564, 797],
        [0.61, 560, 778], [0.76, 254, 666], [0.86, 190, 595]]);
    case 'wipe':
      return right ? path(u, from, to, [[0.13, 506, 745], [0.27, 316, 530], [0.43, 82, 542],
        [0.58, 244, 522], [0.7, 133, 537], [0.88, 510, 637]]) : path(u, from, to, [[0.2, 57, 788], [0.8, 65, 787]]);
    case 'rub': {
      const slide = 36 * side * Math.sin((u - 0.2) * Math.PI * 8);
      const x = 195 + side * 34;
      return path(u, from, to, [[0.21, x, 646 + slide], [0.79, x, 646 + slide]]);
    }
    case 'tap': {
      if (!right) return path(u, from, to, [[0.22, 65, 771], [0.78, 70, 760]]);
      const [a, b, c] = beats.tap;
      return path(u, from, to, [[0.19, 327, 655], [a, 390, 667], [0.4, 346, 646],
        [b, 390, 667], [0.6, 327, 641], [c, 390, 667], [0.8, 345, 650]]);
    }
  }
}

function strokes(ctx: Ctx2D, x: number, y: number, angle: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = -1; i <= 1; i++) {
    ctx.moveTo(0, i * 8);
    ctx.lineTo(size * (i ? 0.7 : 1), i * 16);
  }
  ctx.strokeStyle = '#fff8e4';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#653a24';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function impact(ctx: Ctx2D, x: number, y: number, age: number) {
  if (age < -0.02 || age > 0.14) return;
  const scale = 1 - smooth((age - 0.045) / 0.095);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(age * 3);
  ctx.scale(scale, scale);
  const star = (size: number) => {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const radius = size * (i % 2 ? 13 : i % 4 ? 25 : 38);
      ctx.lineTo(radius * Math.cos(i * Math.PI / 8), radius * Math.sin(i * Math.PI / 8));
    }
    ctx.closePath();
  };
  star(1);
  ctx.fillStyle = '#ffb326';
  ctx.strokeStyle = '#89361b';
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  star(0.57);
  ctx.fillStyle = '#fffbd0';
  ctx.fill();
  ctx.restore();
}

function thought(ctx: Ctx2D, u: number, letter?: string) {
  const amount = smooth((u - 0.09) / 0.08) * smooth((0.91 - u) / 0.1);
  if (!amount) return;
  const remembered = u > 0.62;
  const k = amount * (1 + 0.14 * Math.exp(-((u - 0.66) ** 2) * 950));
  ctx.save();
  ctx.translate(188, 562 - 9 * amount);
  ctx.scale(k, k);
  ctx.rotate(remembered ? 0.08 : -0.08);
  ctx.fillStyle = remembered ? '#fff1ac' : '#fffdf5';
  ctx.strokeStyle = '#51372b';
  ctx.lineWidth = 2.6;
  for (const [x, y, rx, ry] of [[48, 36, 4, 4], [34, 28, 8, 7], [0, 0, 43, 30]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#382419';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 36px Arial, sans-serif';
  ctx.fillText(remembered ? (/\p{L}/u.test(letter ?? '') ? letter!.toUpperCase() + '!' : '!') : '?', 0, 2, 65);
  ctx.restore();
  if (u > 0.35 && u < 0.61) {
    strokes(ctx, 389, 708 + 11 * Math.sin(u * 75), Math.PI + 0.35, 28);
  }
}

export function drawGestureAccent(ctx: Ctx2D, gesture: Gesture, u: number) {
  const { kind } = gesture;
  if (kind === 'forget') thought(ctx, u, gesture.letter);
  if (kind === 'clash' || kind === 'block' || kind === 'finish') {
    contacts[kind].forEach(([x, y], i) => impact(ctx, x, y, u - beats[kind][i]));
  }
  if (kind === 'tap' && beats.tap.some(beat => u >= beat - 0.02 && u < beat + 0.085)) {
    strokes(ctx, 374, 642, -2.05, 24);
  }
  if (kind === 'rub' && u > 0.2 && u < 0.8) {
    const slide = Math.sin((u - 0.2) * Math.PI * 8);
    for (const side of [-1, 1]) strokes(ctx, 195 + side * 100, 670 + 28 * side * slide, -1.57 + 0.2 * side, 28);
  }
}

/** Coordinates follow the same chat bubble and buttons as the screen artwork. */
export function sceneTip(f: SceneFrame, right: boolean, start: Pt, end: Pt, voiceBottom: number) {
  const { kind, u } = f;
  const rest: Pt = { x: right ? 324 : 66, y: 922 };
  switch (kind) {
    case 'compress':
      return right ? path(u, start, end, [[0.08, 330, 912], [0.94, 330, 912]])
        : path(u, start, end, [[analysis.hold, 93, voiceBottom - 22], [0.089, 93, voiceBottom - 22],
          [0.122, 173, voiceBottom + 55], [analysis.select, 157, voiceBottom + 34],
          [0.168, 157, voiceBottom + 34], [0.215, 72, 920], [0.94, 72, 920]]);
    case 'listen':
      if (!right) return path(u, start, end, [[listenTap, 32, voiceBottom - 22],
        [listenTap + 0.045, 32, voiceBottom - 22], [0.39, 67, 793], [0.85, 67, 793]]);
      break;
    case 'battery':
      if (right) return path(u, start, rest, [[0.22, 300, 681], [0.46, 337, 575], [0.575, 361, 532]]);
      break;
    case 'update':
      if (right) return path(u, start, rest, [[0.16, 339, 769], [restartTap, 268, 666], [0.315, 333, 909]]);
      break;
    case 'record':
      if (right) return path(u, start, rest, [[0.07, 358, 845], [recordStart, 340, 790],
        [0.147, 340, 790], [0.21, 390, 924]]);
      break;
    case 'charge':
      return path(u, start, end, [[0.12, rest.x, rest.y], [0.91, rest.x, rest.y]]);
    default: return;
  }
}

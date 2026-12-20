import type { Timeline } from '../timeline';
import { COPY } from '../i18n/scene-copy';
import { charged, listenTap, reboot, recordStart, restartTap, type SceneFrame } from '../timeline/scenes';
import { drawAnalysis } from './analysis';
import { rr } from './keyboard';
import { keyCenter } from './scene';
import type { Ctx2D, Pt } from './types';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const time = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s) % 60).padStart(2, '0');
type Copy = typeof COPY[keyof typeof COPY];

function text(c: Ctx2D, font: string, value: string, y: number, size: number, color: string, x = 195, width = 328) {
  c.fillStyle = color;
  c.font = '600 ' + size + 'px ' + font;
  c.fillText(value, x, y, width);
}

function battery(c: Ctx2D, x: number, y: number, fraction: number, color: string) {
  c.fillStyle = '#d8e1e9';
  rr(c, x, y, 56, 27, 6);
  rr(c, x + 57, y + 8, 3, 11, 2);
  c.fillStyle = '#152539';
  rr(c, x + 2, y + 2, 52, 23, 4);
  c.fillStyle = color;
  rr(c, x + 4, y + 4, Math.max(4, fraction * 48), 19, 3);
}

function charging(c: Ctx2D, l: Copy, u: number, font: string) {
  const p = clamp((u - charged) / 0.77);
  c.globalAlpha = clamp(Math.min((u - charged) * 28, (1 - u) * 15));
  c.fillStyle = '#102339f7';
  rr(c, 56, 567, 278, 199, 25);
  battery(c, 96, 593, 0.12 + p * 0.66, '#39c589');
  c.beginPath();
  c.moveTo(132, 586);
  for (const [x, y] of [[115,608],[125,608],[120,625],[139,601],[128,601]]) c.lineTo(x, y);
  c.fillStyle = '#fff';
  c.fill();
  text(c, font, l.charge, 607, 17, '#a3ffd4', 234, 134);
  c.strokeStyle = '#304357';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(195, 685, 53, 0, 2 * Math.PI);
  c.stroke();
  c.beginPath();
  c.arc(195, 685, 53, -Math.PI / 2, p * 2 * Math.PI - Math.PI / 2);
  c.strokeStyle = '#39d69b';
  c.stroke();
  text(c, font, time(60 * p), 678, 28, '#fff');
  text(c, font, l.waited, 704, 10, '#cfdeeb', 195, 86);
}

// The body extends to y=857, just above the bottom of the square video.
export function drawCable(c: Ctx2D, u: number) {
  const p = clamp(u / charged);
  const y = 905 - 49 * (1 - (1 - p) ** 2);
  c.fillStyle = '#949fae';
  rr(c, 185, y - 10, 20, 12, 3);
  c.fillStyle = '#faffff';
  rr(c, 178, y, 34, 24, 5);
  c.fillRect(189, y + 20, 12, 50);
  c.fillStyle = '#b6c1cb';
  for (let i = 0; i < 3; i++) c.fillRect(188, y + 24 + i * 3, 14, 1.5);
}

function update(c: Ctx2D, l: Copy, u: number, font: string) {
  if (u < reboot) {
    c.fillStyle = '#0b132b77';
    c.fillRect(0, 0, 390, 844);
    c.fillStyle = '#fbfcff';
    rr(c, 27, 545, 336, 156, 23);
    text(c, font, l.update, 584, 20, '#19283e', 195, 308);
    text(c, font, l.minute, 616, 14, '#566681', 195, 300);
    c.fillStyle = u >= restartTap ? '#004dac' : '#0079f2';
    rr(c, 184, 644, 167, 45, 14);
    text(c, font, l.now, 667, 15, '#fff', 267, 155);
    text(c, font, l.later, 667, 15, '#0075da', 105, 134);
    return;
  }
  c.fillStyle = '#101621';
  c.fillRect(0, 0, 390, 844);
  if (u < 0.365) return;
  const p = Math.min(0.99, clamp((u - 0.39) / 0.45) ** 0.8);
  c.save();
  c.translate(195, 544);
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6);
    c.globalAlpha = 1 - ((i + Math.floor(100 * u)) % 12) / 14;
    c.fillStyle = '#fff';
    rr(c, -3, 21, 6, 14, 3);
  }
  c.restore();
  text(c, font, l.installing, 617, 19, '#fff');
  c.fillStyle = '#535f70';
  rr(c, 58, 646, 274, 7, 4);
  c.fillStyle = '#f5f8ff';
  if (p) rr(c, 58, 646, 274 * p, 7, 4);
  text(c, font, Math.floor(p * 100) + '%', 687, 23, '#fff');
  text(c, font, l.minute, 730, 15, '#bbc8da');
}

function recording(c: Ctx2D, l: Copy, frame: SceneFrame, font: string) {
  const armed = frame.u >= recordStart;
  const elapsed = Math.max(0, (frame.u - recordStart) * (frame.t1 - frame.t0));
  c.fillStyle = '#f0f3f8';
  c.fillRect(0, 508, 390, 336);
  c.fillStyle = '#fff';
  rr(c, 16, 558, 358, 194, 25);
  const red = '#d52038';
  text(c, font, l.record, 591, 18, '#1d3043');
  text(c, font, time(elapsed), 640, 34, red);
  c.fillStyle = red;
  if (Math.cos(elapsed * 6) > -0.5) {
    c.beginPath();
    c.arc(129, 639, 6, 0, Math.PI * 2);
    c.fill();
  }
  // An absolutely flat trace is the joke. Nothing accesses a microphone.
  c.fillStyle = '#c6d0db';
  rr(c, 52, 685, 286, 3, 1.5);
  c.fillStyle = red;
  rr(c, 52, 685, Math.max(2, 286 * clamp((frame.u - recordStart) / (1 - recordStart))), 3, 1.5);
  if (elapsed > 2) text(c, font, l.silence, 719, 15, '#657381');
  c.fillStyle = armed ? red : '#1f7feb';
  c.beginPath();
  c.arc(340, 790, 26, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff';
  if (armed) rr(c, 331, 781, 18, 18, 4);
  else {
    rr(c, 335, 776, 10, 19, 5);
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(340, 790, 10, 0, Math.PI);
    c.stroke();
    c.fillRect(339, 800, 2, 5);
  }
}

function droplet(c: Ctx2D, tl: Timeline, frame: SceneFrame, t: number) {
  const wipe = frame.kind === 'wipe';
  if (wipe && frame.u >= 0.37) return;
  const presses = tl.events.filter(e => e.type === 'press' && e.drop && e.t <= frame.t1 && e.t >= frame.t0 - (wipe ? 5 : 0));
  const points = presses.flatMap(e => e.type === 'press' ? [{ ...keyCenter(e.kb, e.key), t: e.t }] : []);
  if (!points.length) return;
  const start = { x: points[0].x - 37, y: 380, t: frame.t0 };
  const i = points.findIndex(p => p.t >= t);
  const to = points[i] ?? points.at(-1)!;
  const from = i === -1 ? to : points[i - 1] ?? start;
  const p = i === -1 ? 1 : clamp((t - from.t) / (to.t - from.t));
  const pos: Pt = { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p ** 2 };
  c.save();
  c.globalAlpha = wipe ? clamp((0.37 - frame.u) / 0.06) : 1;
  for (const dot of points.filter(dot => dot.t < t - 0.12)) {
    c.fillStyle = '#249be975';
    c.beginPath();
    c.arc(dot.x - 4, dot.y + 8, 3, 0, 2 * Math.PI);
    c.fill();
  }
  c.translate(pos.x, pos.y);
  c.scale(1 + 0.16 * Math.sin(17 * t), 1 - 0.12 * Math.sin(17 * t));
  c.beginPath();
  c.moveTo(-2, -26);
  c.bezierCurveTo(3, -17, 18, -6, 17, 5);
  c.bezierCurveTo(14, 26, -18, 23, -17, 3);
  c.bezierCurveTo(-16, -6, -6, -15, -2, -26);
  const water = c.createRadialGradient(-5, -4, 1, 0, 3, 19);
  water.addColorStop(0, '#e8ffffba');
  water.addColorStop(0.73, '#44c6ffae');
  water.addColorStop(1, '#0875c2ee');
  c.fillStyle = water;
  c.fill();
  c.strokeStyle = '#0076b0';
  c.lineWidth = 1.2;
  c.stroke();
  c.fillStyle = '#fff';
  c.beginPath();
  c.ellipse(-7, 0, 3, 6, 0.4, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export function drawScene(c: Ctx2D, tl: Timeline, f: SceneFrame, t: number, font: string, voiceBottom: number) {
  const l = COPY[tl.lang];
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  switch (f.kind) {
    case 'charge': charging(c, l, f.u, font); break;
    case 'battery':
      c.fillStyle = '#152539';
      rr(c, 47, 573, 296, 70, 18);
      battery(c, 66, 594, 0.01, '#ff424d');
      text(c, font, l.low, 609, 17, '#fff', 230, 189);
      break;
    case 'update': update(c, l, f.u, font); break;
    case 'compress': drawAnalysis(c, tl.lang, f.u, font, voiceBottom); break;
    case 'record': recording(c, l, f, font); break;
    case 'drop': case 'wipe': droplet(c, tl, f, t); break;
    case 'listen':
      if (f.u > listenTap) {
        const p = clamp((f.u - listenTap) / 0.6);
        c.fillStyle = '#176fce';
        rr(c, 20, voiceBottom - 6, 210 * p, 3, 2);
        text(c, font, p === 1 ? l.listened : time(tl.voiceSeconds * p), voiceBottom - 22, 12, '#14579e', 315, 132);
      }
      break;
  }
  c.restore();
}

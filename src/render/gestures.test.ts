import { createCanvas } from '@napi-rs/canvas';
import { expect, it } from 'vitest';
import { generateTimeline } from '../timeline';
import { drawHands } from './hands';
import { beats } from '../timeline/gestures';

it('shows worker cracks above the keyboard and keeps them exclusive to worker', () => {
  for (const mode of ['worker', 'normal', 'cat', 'mittens'] as const) {
    const timeline = generateTimeline({ text: 'Привет', mode, lang: 'ru', seed: 7 });
    const canvas = createCanvas(390, 844);
    const ctx = canvas.getContext('2d');
    drawHands(ctx as unknown as CanvasRenderingContext2D, timeline, -1, 1);
    const pixels = ctx.getImageData(0, 395, 390, 150).data;
    let dark = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i]! < 85 && pixels[i + 1]! < 70 && pixels[i + 2]! < 65 && pixels[i + 3]! > 200) dark++;
    }
    if (mode === 'worker') expect(dark).toBeGreaterThan(20);
    else expect(dark).toBe(0);
  }
});

function frame(timeline: ReturnType<typeof generateTimeline>, time: number) {
  const ctx = createCanvas(390, 844).getContext('2d');
  drawHands(ctx as unknown as CanvasRenderingContext2D, timeline, time, 1);
  return ctx;
}
function pixels(ctx: ReturnType<typeof frame>, match: (r: number, g: number, b: number, a: number) => boolean, x = 0, y = 0, w = 390, h = 844) {
  const data = ctx.getImageData(x, y, w, h).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (match(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!)) count++;
  return count;
}
const skin = (r: number, g: number, b: number, a: number) => a > 240 && r === 239 && g === 195 && b === 160;
const rag = (r: number, g: number, b: number, a: number) => a > 240 && r === 121 && g === 181 && b === 170;

it('takes grandpa’s entire hand offscreen while scratching and brings it back', () => {
  const tl = generateTimeline({ text: 'Я почти дома', mode: 'grandpa', lang: 'ru', seed: 42 });
  const gesture = tl.gestures.find(g => g.kind === 'forget');
  expect(gesture).toBeDefined();
  if (!gesture) throw new Error('Missing forget gesture');
  const at = (u: number) => frame(tl, gesture.t0 + u * (gesture.t1 - gesture.t0));
  expect(pixels(at(0), skin)).toBeGreaterThan(100);
  for (const u of [0.4, 0.5, 0.6]) expect(pixels(at(u), skin)).toBe(0);
  expect(pixels(at(0.95), skin)).toBeGreaterThan(100);
});

for (const kind of ['clash', 'block', 'finish'] as const) {
  it(`shows both boxing tapes and the impact in ${kind}`, () => {
    const tl = generateTimeline({ text: 'Я почти дома', mode: 'duel', lang: 'ru', seed: 42 });
    const gesture = tl.gestures.find(g => g.kind === kind);
    expect(gesture).toBeDefined();
    if (!gesture) throw new Error(`Missing ${kind}`);
    const ctx = frame(tl, gesture.t0 + beats[kind][0] * (gesture.t1 - gesture.t0));
    expect(pixels(ctx, (r, g, b, a) => a > 240 && b > r * 1.5 && b > g * 1.2)).toBeGreaterThan(30);
    expect(pixels(ctx, (r, g, b, a) => a > 240 && r > g * 1.6 && r > b * 1.5)).toBeGreaterThan(30);
    expect(pixels(ctx, (r, g, b, a) => a > 240 && r > 240 && g > 145 && g < 200 && b < 70), kind).toBeGreaterThan(100);
  });
}

it('widens the duel hand into a palm behind the finger at Send', () => {
  const tl = generateTimeline({ text: 'Я почти дома', mode: 'duel', lang: 'ru', seed: 42 });
  const send = tl.events.find(event => event.type === 'send');
  expect(send).toBeDefined();
  if (!send) throw new Error('Missing send');
  const ctx = frame(tl, send.t);
  // Cross-section 150–210 pt behind the tip must show a palm, not a narrow diagonal strip.
  expect(pixels(ctx, skin, 90, 670, 215, 1)).toBeGreaterThan(78);
});

it('moves the worker rag across the message area then removes it', () => {
  const tl = generateTimeline({ text: 'Я почти дома', mode: 'worker', lang: 'ru', seed: 42 });
  const gesture = tl.gestures.find(g => g.kind === 'wipe');
  expect(gesture).toBeDefined();
  if (!gesture) throw new Error('Missing wipe');
  for (const u of [0.27, 0.43, 0.58]) {
    const ctx = frame(tl, gesture.t0 + u * (gesture.t1 - gesture.t0));
    expect(pixels(ctx, rag, 0, 475, 390, 105)).toBeGreaterThan(100);
  }
  expect(pixels(frame(tl, gesture.t1 + 0.01), rag)).toBe(0);
});

it('alternates which mitten is higher during rubbing', () => {
  const tl = generateTimeline({ text: 'Я почти дома', mode: 'mittens', lang: 'ru', seed: 42 });
  const gesture = tl.gestures.find(g => g.kind === 'rub');
  expect(gesture).toBeDefined();
  if (!gesture) throw new Error('Missing rub');
  const top = (ctx: ReturnType<typeof frame>, left: boolean) => {
    const data = ctx.getImageData(left ? 0 : 195, 570, 195, 220).data;
    for (let y = 0; y < 220; y++) {
      let count = 0;
      for (let x = 0; x < 195; x++) if (data[(y * 195 + x) * 4 + 3]! > 240) count++;
      if (count > 10) return y;
    }
    throw new Error('Mitten missing');
  };
  const a = frame(tl, gesture.t0 + 0.2625 * (gesture.t1 - gesture.t0));
  const b = frame(tl, gesture.t0 + 0.3875 * (gesture.t1 - gesture.t0));
  expect((top(a, true) - top(a, false)) * (top(b, true) - top(b, false))).toBeLessThan(0);
});

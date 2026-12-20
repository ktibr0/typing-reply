import '../../scripts/canvas-fonts';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { generateTimeline } from '../timeline';
import { renderFrame } from './renderFrame';

const width = 480;
const height = 480;
function card(seed = 42) {
  const timeline = generateTimeline({ text: 'Нужен текст.', lang: 'ru', mode: 'normal', seed });
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  renderFrame(ctx as unknown as CanvasRenderingContext2D, timeline, timeline.duration, {
    width, height, watermark: 'Министерство письменности',
  });
  return ctx.getImageData(0, 0, width, height).data;
}
function countPixels(data: Uint8ClampedArray, top: number, bottom: number, match: (r: number, g: number, b: number) => boolean) {
  let count = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (match(data[p]!, data[p + 1]!, data[p + 2]!)) count++;
    }
  }
  return count;
}

describe('ministry final card', () => {
  it('covers the entire frame with opaque paper and uses the paper colour at the corner', () => {
    const pixels = card();
    expect(Array.from(pixels.slice(0, 4))).toEqual([0xf5, 0xf0, 0xe5, 255]);
    expect(pixels.every((value, index) => index % 4 !== 3 || value === 255)).toBe(true);
  });
  it('prints dark heading ink in the upper third', () => {
    expect(countPixels(card(), 0, height / 3, (r, g, b) => r < 100 && g < 100 && b < 100)).toBeGreaterThan(100);
  });
  it('prints a red stamp in the lower third', () => {
    expect(countPixels(card(), height * 2 / 3, height, (r, g, b) => r > 100 && r > g * 1.5 && r > b * 1.5)).toBeGreaterThan(100);
  });
  it('keeps the same decree for the same seed and changes the final card for another seed', () => {
    const first = card(42);
    expect(Buffer.from(first).equals(Buffer.from(card(42)))).toBe(true);
    // The full opaque end card hides the chat; seed-dependent pixels belong to the decree.
    expect(Buffer.from(first).equals(Buffer.from(card(43)))).toBe(false);
  });
});

describe('stamp opt-out frame baseline', () => {
  it('hides watermark and end card while keeping the normal scene at the end and midpoint', () => {
    const options = { text: 'Нужен текст.', lang: 'ru' as const, mode: 'normal' as const, seed: 42 };
    const plain = generateTimeline({ ...options, stamp: false });
    const stamped = generateTimeline({ ...options, stamp: true });
    function frame(timeline: typeof plain, time: number, watermark: string) {
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');
      renderFrame(ctx as unknown as CanvasRenderingContext2D, timeline, time, { width, height, watermark });
      return Buffer.from(ctx.getImageData(0, 0, width, height).data);
    }
    for (const time of [plain.duration / 2, plain.duration]) {
      const pixels = frame(plain, time, 'Министерство письменности');
      expect(pixels.equals(frame(plain, time, ''))).toBe(true);
      expect(pixels.equals(frame(stamped, stamped.duration, 'Министерство письменности'))).toBe(false);
      expect(Array.from(pixels.subarray(0, 4))).not.toEqual([0xf5, 0xf0, 0xe5, 255]);
    }
  });
});

describe('watermark avoids the chat', () => {
  it('does not paint the voice bubble or a two-line reply', () => {
    const timeline = generateTimeline({
      text: 'Это можно было написать в двух словах.', lang: 'ru', mode: 'normal', seed: 7, stamp: true,
    });
    const send = timeline.events.find((event) => event.type === 'send');
    if (!send) throw new Error('Expected send');
    const time = send.t - 0.05;
    function image(watermark: string) {
      const canvas = createCanvas(720, 720);
      const ctx = canvas.getContext('2d');
      renderFrame(ctx as unknown as CanvasRenderingContext2D, timeline, time, {
        width: 720, height: 720, watermark,
      });
      return ctx;
    }
    const marked = image('Министерство письменности');
    const clean = image('');
    // Each line must contain dark glyph pixels, excluding the field border and send button.
    for (const [top, bottom] of [[137, 166], [176, 204]]) {
      const line = clean.getImageData(80, top!, 450, bottom! - top!).data;
      let ink = 0;
      for (let i = 0; i < line.length; i += 4) {
        if (line[i]! < 100 && line[i + 1]! < 100 && line[i + 2]! < 100) ink++;
      }
      expect(ink).toBeGreaterThan(30);
    }
    expect(Buffer.from(marked.getImageData(100, 35, 270, 68).data).equals(
      Buffer.from(clean.getImageData(100, 35, 270, 68).data),
    )).toBe(true);
    expect(Buffer.from(marked.getImageData(60, 110, 590, 110).data).equals(
      Buffer.from(clean.getImageData(60, 110, 590, 110).data),
    )).toBe(true);
  });

  it('still shows a watermark for a short one-line reply', () => {
    const timeline = generateTimeline({ text: 'Ок', lang: 'ru', mode: 'normal', seed: 7, stamp: true });
    function image(watermark: string) {
      const canvas = createCanvas(720, 720);
      const ctx = canvas.getContext('2d');
      renderFrame(ctx as unknown as CanvasRenderingContext2D, timeline, 1, { width: 720, height: 720, watermark });
      return Buffer.from(ctx.getImageData(0, 0, 720, 110).data);
    }
    expect(image('Министерство письменности').equals(image(''))).toBe(false);
  });
});

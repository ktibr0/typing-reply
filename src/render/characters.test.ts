import { createCanvas } from '@napi-rs/canvas';
import { expect, it, vi } from 'vitest';
import { generateTimeline, type Mode } from '../timeline';
import { SCREEN_W, SCREEN_H } from './scene';
import { drawHands } from './hands';
import { drawLimb } from './paws';

it('gives all nine characters distinct deterministic silhouettes and materials', () => {
  const pictures = new Set<string>();
  const modes: Mode[] = ['cat', 'dad', 'secretary', 'boss', 'programmer', 'mittens', 'worker', 't9', 'duel'];
  for (const mode of modes) {
    const tl = generateTimeline({ text: 'Hello', mode: 'normal', lang: 'en', seed: 4 });
    tl.mode = mode;
    const canvas = createCanvas(SCREEN_W, SCREEN_H);
    const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
    drawHands(ctx, tl, 1, 1);
    const first = canvas.toBuffer('image/png').toString('base64');
    ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);
    drawHands(ctx, tl, 1, 1);
    expect(canvas.toBuffer('image/png').toString('base64')).toBe(first);
    pictures.add(first);
  }
  expect(pictures.size).toBe(9);
});

it('shows both furry paw backs without pink pads or paint in the reply area', () => {
  const tl = generateTimeline({ text: 'Hi', mode: 'cat', lang: 'en', seed: 4 });
  const canvas = createCanvas(SCREEN_W, SCREEN_H);
  const ctx = canvas.getContext('2d');
  // Check resting paws and a key press: an empty or off-screen render must fail.
  const press = tl.events.find((event) => event.type === 'press');
  expect(press).toBeDefined();
  for (const t of [-1, press!.t]) {
    ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);
    drawHands(ctx as unknown as CanvasRenderingContext2D, tl, t, 1);
    const pixels = ctx.getImageData(0, 0, SCREEN_W, SCREEN_H).data;
    let pink = 0;
    let cream = 0;
    let ginger = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b, alpha] = pixels.slice(i, i + 4);
      if (alpha! < 200) continue;
      if (r! > 180 && g! < 145 && b! > 110) pink++;
      if (r! > 220 && g! > 200 && b! > 160) cream++;
      if (r! > 150 && g! > 60 && g! < 190 && b! < 110) ginger++;
    }
    expect(pink).toBe(0);
    expect(cream).toBeGreaterThan(200);
    expect(ginger).toBeGreaterThan(500);
    if (t === -1) {
      // Each resting paw must occupy its own half of the frame. During a press
      // its wrist rotates with the target and need not cross a fixed screen box.
      for (const x of [0, SCREEN_W / 2]) {
        const paw = ctx.getImageData(x, 700, SCREEN_W / 2, SCREEN_H - 700).data;
        expect(paw.filter((v, i) => i % 4 === 3 && v > 200).length).toBeGreaterThan(500);
      }
    }
    expect(ctx.getImageData(0, 0, SCREEN_W, 350).data.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true);
  }
});

it('draws a complete mitten with a separate thumb, covered palm, cuff and sleeve', () => {
  for (const side of [-1, 1]) {
    const canvas = createCanvas(SCREEN_W, SCREEN_H);
    const ctx = canvas.getContext('2d');
    const touch = { x: 180, y: 400 };
    drawLimb(ctx as unknown as CanvasRenderingContext2D, 'mittens', side,
      { x: touch.x, y: SCREEN_H }, touch, 0, 1);
    const materialPixels = (localX: number, localY: number, red: boolean) => {
      const x = touch.x - side * localX;
      const pixels = ctx.getImageData(x - 5, touch.y + localY - 5, 10, 10).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3]! > 200 && (red
          ? pixels[i]! > pixels[i + 2]! * 1.5
          : pixels[i + 2]! > pixels[i]! * 1.5)) count++;
      }
      return count;
    };
    // These regions belong to a whole glove, rather than a narrow human finger.
    expect(materialPixels(-25, 30, true)).toBeGreaterThan(70);
    expect(materialPixels(59, 52, true)).toBeGreaterThan(70);
    expect(materialPixels(0, 120, true)).toBeGreaterThan(70);
    expect(materialPixels(0, 200, false)).toBeGreaterThan(70);
  }
});

it('brings both duel fingers to the send button during their contest', () => {
  const tl = generateTimeline({ text: 'Hi', mode: 'duel', lang: 'en', seed: 4 });
  const send = tl.events.find((event) => event.type === 'send');
  expect(send).toBeDefined();
  if (!send) return;
  const canvas = createCanvas(SCREEN_W, SCREEN_H);
  const ctx = canvas.getContext('2d');
  const curves = vi.spyOn(ctx, 'quadraticCurveTo');
  drawHands(ctx as unknown as CanvasRenderingContext2D, tl, send.t + 0.06, 1);
  const tips = curves.mock.calls.map(([, , x, y]) => ({ x, y }));
  // Each finger is stroked three times. Both endpoints must converge rather than one resting at home.
  const first = tips[0];
  const second = tips[3];
  expect(first).toBeDefined();
  expect(second).toBeDefined();
  if (first && second) expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeLessThan(80);
});

it('keeps both resting paws and worker cracks inside the actual 390 by 844 frame', () => {
  for (const mode of ['cat', 'worker'] as const) {
    const tl = generateTimeline({ text: 'Hi', mode, lang: 'en', seed: 4 });
    const canvas = createCanvas(SCREEN_W, SCREEN_H);
    const ctx = canvas.getContext('2d');
    drawHands(ctx as unknown as CanvasRenderingContext2D, tl, -1, 1);
    for (const x of [70, SCREEN_W - 110]) {
      const area = ctx.getImageData(x, 730, 40, 80).data;
      expect(area.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
    }
    if (mode === 'worker') {
      const crack = ctx.getImageData(SCREEN_W - 70, 590, 60, 80).data;
      expect(crack.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
    }
  }
});

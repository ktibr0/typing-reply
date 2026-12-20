import { drawHands } from './hands';
import { keyCenter } from './scene';
import { createCanvas } from '@napi-rs/canvas';
import { expect, it, vi } from 'vitest';
import { generateTimeline } from '../timeline';
import { isPresetId } from '../timeline/presets';
import { renderFrame } from './renderFrame';

function timeline(id: string) {
  if (!isPresetId(id)) throw new Error(`Missing preset ${id}`);
  return generateTimeline({ text: '', mode: 'drafts', preset: id, lang: 'ru', seed: 7, stamp: false });
}
function frame(id: string, fraction: number, size?: number) {
  const tl = timeline(id);
  const scene = tl.scenes[0]!;
  const canvas = createCanvas(size ?? 390, size ?? 844);
  const ctx = canvas.getContext('2d');
  const text = vi.spyOn(ctx, 'fillText');
  renderFrame(ctx as unknown as CanvasRenderingContext2D, tl, scene.t0 + fraction * (scene.t1 - scene.t0), { width: size ?? 390, height: size ?? 844, watermark: '' });
  return { canvas, ctx, text };
}
it('battery ends with a black screen and no hands', () => {
  const { ctx } = frame('battery', 0.95);
  const data = ctx.getImageData(0, 0, 390, 844).data;
  let black = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i]! < 20 && data[i + 1]! < 20 && data[i + 2]! < 20) black++;
  expect(black / (390 * 844)).toBeGreaterThan(0.9);
});
it('update visibly progresses', () => {
  expect(frame('update', 0.2).canvas.toBuffer('image/png')).not.toEqual(frame('update', 0.8).canvas.toBuffer('image/png'));
});
it('compress shows 847 and Да', () => {
  const labels = [0.2, 0.5, 0.9].flatMap(t => frame('compress', t).text.mock.calls.map(call => call[0]));
  expect(labels.some(label => label.includes('847'))).toBe(true);
  expect(labels.some(label => label.includes('Да'))).toBe(true);
});
it('feedback displays a red recording timer', () => {
  const { text, ctx } = frame('feedback', 0.4);
  expect(text.mock.calls.some(call => /\d+:\d{2}/.test(call[0]))).toBe(true);
  const data = ctx.getImageData(0, 0, 390, 844).data;
  let red = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i]! > 160 && data[i]! > data[i + 1]! * 1.5 && data[i]! > data[i + 2]! * 1.5) red++;
  expect(red).toBeGreaterThan(20);
});

it('compress processes six steps before typing and sending the real reply', () => {
  const labels = (fraction: number) => frame('compress', fraction, 720).text.mock.calls.map(call => call[0]);
  expect(labels(0.13)).toContain('Анализ');
  const titles = ['Распознавание речи', 'Удаление фонового шума', 'Удаление слов-паразитов', 'Удаление повторов', 'Удаление вводных конструкций', 'Выделение ключевой мысли'];
  const middle = labels(0.45);
  for (const title of titles) expect(middle).toContain(title);
  const progress = middle.filter(label => /^\d+%$/.test(label));
  expect(progress).toHaveLength(6);
  expect(progress).toContain('100%');
  expect(progress.some(label => label !== '100%')).toBe(true);
  const end = labels(0.88);
  for (const title of titles) expect(end).toContain(title);
  expect(end.filter(label => label === '100%')).toHaveLength(6);
  for (const label of ['Результат обработки', 'Да.', 'Сжатие данных в 847 раз.']) expect(end).toContain(label);
  const tl = timeline('compress');
  const after = tl.scenes[0]!.t0 + 0.88 * (tl.scenes[0]!.t1 - tl.scenes[0]!.t0);
  expect(tl.events.some(event => event.t > after && event.type === 'press' && event.effect.kind === 'insert')).toBe(true);
  expect(tl.events.some(event => event.t > after && event.type === 'send')).toBe(true);
});

it('compress keeps inverted hands out of the lower side edges', () => {
  const { ctx } = frame('compress', 0.45, 720);
  for (const x of [0, 688]) {
    const data = ctx.getImageData(x, 555, 32, 165).data;
    let skin = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i]! > 200 && data[i + 1]! > 145 && data[i + 1]! < 215 && data[i + 2]! > 110 && data[i + 2]! < 185) skin++;
    }
    expect(skin).toBe(0);
  }
});
it('compress leaves a complete input field below the report', () => {
  const { text } = frame('compress', 0.88, 720);
  const placeholder = text.mock.calls.find(call => call[0] === 'Сообщение');
  expect(placeholder).toBeDefined();
  expect(placeholder![2]).toBeGreaterThan(805);
  expect(placeholder![2]).toBeLessThan(830);
});
it('wet droplet key presses never attract a fingertip', () => {
  const tl = timeline('wet');
  const presses = tl.events.filter(event => event.type === 'press' && event.drop);
  expect(presses.length).toBeGreaterThan(0);
  for (const press of presses) {
    if (press.type !== 'press') continue;
    const ctx = createCanvas(720, 720).getContext('2d');
    const curves = vi.spyOn(ctx, 'quadraticCurveTo');
    drawHands(ctx as unknown as CanvasRenderingContext2D, tl, press.t, 1);
    const key = keyCenter(press.kb, press.key);
    expect(curves.mock.calls.some(([, , x, y]) => Math.hypot(x - key.x, y - key.y) < 12)).toBe(false);
  }
});

import { describe, expect, it } from 'vitest';
import { generateTimeline, type Gesture } from '../timeline';
import { beats } from '../timeline/gestures';
import { mixSound, SAMPLE_RATE } from './sound';
import { clipIds, type Clips, type ClipId } from './effects';

const mapping: Record<Gesture['kind'], ClipId> = {
  clash: 'key3', block: 'key3', finish: 'key3', tap: 'key2', wipe: 'rustle', rub: 'rustle', forget: 'rustle',
};

describe('recorded gesture accents', () => {
  for (const kind of Object.keys(mapping) as Gesture['kind'][]) {
    it(`${kind} places each accent on the shared animation beat`, () => {
      const timeline = { ...generateTimeline({ text: 'Ок', mode: 'normal', lang: 'ru', seed: 7 }),
        events: [], stamp: false, duration: 4, gestures: [{ kind, t0: 1, t1: 3 }] };
      const clips: Clips = { [mapping[kind]]: new Float32Array(48).fill(0.5) };
      const audio = mixSound(timeline, 1, 'auto', clips);
      for (const beat of beats[kind]) {
        const start = Math.round((1 + 2 * beat) * SAMPLE_RATE);
        expect(audio.subarray(start, start + 96).some(value => Math.abs(value) > 0.01)).toBe(true);
      }
      expect(mixSound(timeline, 1, 'keys', clips).every(value => value === 0)).toBe(true);
    });
  }
  it('manual keys retains real keypress sounds while omitting gestures', () => {
    const timeline = generateTimeline({ text: 'Ок', mode: 'boss', lang: 'ru', seed: 7, stamp: false });
    const clips: Clips = { keys: new Float32Array(48).fill(0.3), key2: new Float32Array(48).fill(0.4) };
    const manual = mixSound(timeline, 1, 'keys', clips);
    expect(manual.some(value => value !== 0)).toBe(true);
    expect(Buffer.from(manual.buffer).equals(Buffer.from(mixSound({ ...timeline, gestures: [] }, 1, 'keys', clips).buffer))).toBe(true);
  });
});


describe('distinct recorded duel impacts', () => {
  it('loads the stamp source for duel accents even with the final card disabled', () => {
    const timeline = generateTimeline({ text: 'Давай текстом', mode: 'duel', lang: 'ru', seed: 7, stamp: false });
    expect(clipIds('chair', false, timeline.gestures)).toContain('stamp');
    expect(clipIds('chair', false)).not.toContain('stamp');
  });

  it('adds a short low stamp layer at auto impacts but keeps manual chair unchanged', () => {
    const kind = 'clash' as const;
    const timeline = { ...generateTimeline({ text: 'Ок', mode: 'duel', lang: 'ru', seed: 7, stamp: false }),
      events: [], duration: 4, gestures: [{ kind, t0: 1, t1: 3 }] };
    const stamp = Float32Array.from({ length: 24000 }, (_, i) =>
      Math.sin(2 * Math.PI * 180 * i / SAMPLE_RATE) * Math.exp(-i / 1800) * 0.5);
    const start = Math.round((1 + 2 * beats.clash[0]) * SAMPLE_RATE);
    const end = start + Math.round(0.12 * SAMPLE_RATE);
    const empty = mixSound(timeline, 1, 'auto', {});
    const layered = mixSound(timeline, 1, 'auto', { stamp });
    expect(Buffer.from(layered.slice(start, end).buffer).equals(Buffer.from(empty.slice(start, end).buffer))).toBe(false);
    expect(layered.subarray(start, end).some(value => Math.abs(value) > 0.01)).toBe(true);
    expect(layered.subarray(end, end + 4800).every(value => value === 0)).toBe(true);
    expect(Buffer.from(mixSound(timeline, 1, 'chair', { stamp }).buffer).equals(
      Buffer.from(mixSound(timeline, 1, 'chair', {}).buffer),
    )).toBe(true);
  });
});

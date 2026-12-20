import { clips } from './sound.fixture';
import { describe, expect, it } from 'vitest';
import { END_CARD, generateTimeline, type Timeline } from '../timeline';
import { mixSound, SAMPLE_RATE } from './sound';

const normal = generateTimeline({ text: 'Привет', mode: 'normal', lang: 'ru', seed: 42 });
function window(signal: Float32Array, start: number, duration: number) {
  return signal.subarray(Math.max(0, Math.floor(start * SAMPLE_RATE)), Math.ceil((start + duration) * SAMPLE_RATE));
}
function firstPress(timeline: Timeline) {
  const press = timeline.events.find((event) => event.type === 'press');
  if (!press) throw new Error('Fixture must contain a key press');
  return press.t;
}

describe('local audio mixer', () => {
  it('produces mono samples at 48 kHz for the entire timeline', () => {
    expect(SAMPLE_RATE).toBe(48_000);
    expect(mixSound(normal, 1, 'auto', clips)).toBeInstanceOf(Float32Array);
    expect(mixSound(normal, 1, 'auto', clips).length).toBe(Math.ceil(normal.duration * SAMPLE_RATE));
  });
  it('is silent before the first normal press and makes a click within its first 40 ms', () => {
    const audio = mixSound(normal, 1, 'auto', clips);
    const t = firstPress(normal);
    expect(t).toBeGreaterThan(0.04);
    expect(window(audio, 0, t - 1 / SAMPLE_RATE).every((sample) => sample === 0)).toBe(true);
    expect(window(audio, t, 0.04).some((sample) => Math.abs(sample) > 0.001)).toBe(true);
  });
  it('makes a stamp impact a quarter second into the final card', () => {
    const audio = mixSound(normal, 1, 'auto', clips);
    const impact = normal.duration - END_CARD + 0.25;
    expect(window(audio, impact, 0.04).some((sample) => Math.abs(sample) > 0.001)).toBe(true);
  });
  it('mutes every sample at zero volume', () => {
    expect(mixSound(normal, 0, 'auto', clips).every((sample) => sample === 0)).toBe(true);
  });
  it('keeps samples finite and within the volume limit', () => {
    for (const volume of [0.25, 1]) {
      const audio = mixSound(normal, volume, 'auto', clips);
      expect(audio.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= volume)).toBe(true);
    }
  });
  it('reproduces exactly the same samples for the same seeded timeline', () => {
    const again = generateTimeline({ text: 'Привет', mode: 'normal', lang: 'ru', seed: 42 });
    const audio = mixSound(normal, 0.5, 'auto', clips);
    const repeated = mixSound(again, 0.5, 'auto', clips);
    expect(Buffer.from(audio.buffer).equals(Buffer.from(repeated.buffer))).toBe(true);
  });
  it('ticks for grandpa around 0.25 seconds before typing begins', () => {
    const timeline = generateTimeline({ text: 'Ок', mode: 'grandpa', lang: 'ru', seed: 42 });
    expect(firstPress(timeline)).toBeGreaterThan(0.3);
    const audio = mixSound(timeline, 1, 'auto', clips);
    expect(window(audio, 0.24, 0.06).some((sample) => Math.abs(sample) > 0.001)).toBe(true);
  });
});

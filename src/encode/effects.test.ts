import { existsSync } from 'node:fs';
import { clips } from './sound.fixture';
import { describe, expect, it } from 'vitest';
import { generateTimeline } from '../timeline';
import { SOUNDS, defaultSound, clipIds } from './effects';
import { mixSound, SAMPLE_RATE } from './sound';

const timeline = generateTimeline({ text: 'Ок', mode: 'normal', lang: 'ru', seed: 42 });
describe('selectable recorded effects', () => {
  it('maps characters to their default sound', () => {
    expect(defaultSound('normal')).toBe('keys');
    expect(defaultSound('grandpa')).toBe('clock');
    expect(defaultSound('cat')).toBe('cat');
    expect(defaultSound('worker')).toBe('drill');
  });
  it('renders distinct bounded deterministic effects without changing the character', () => {
    const fingerprints = new Set<string>();
    for (const sound of SOUNDS.filter((value) => value !== 'auto')) {
      const audio = mixSound(timeline, 0.65, sound, clips);
      expect(audio.length).toBe(Math.ceil(timeline.duration * SAMPLE_RATE));
      expect(audio.every((value) => Number.isFinite(value) && Math.abs(value) <= 0.65)).toBe(true);
      expect(audio.some((value) => value !== 0)).toBe(true);
      expect(Buffer.from(audio.buffer).equals(Buffer.from(mixSound(timeline, 0.65, sound, clips).buffer))).toBe(true);
      fingerprints.add(Buffer.from(audio.buffer).toString('base64'));
    }
    expect(fingerprints.size).toBe(SOUNDS.length - 1);
    expect(timeline.mode).toBe('normal');
  });
  it('omits the stamp when disabled and keeps effects running to the end', () => {
    const silentScene = { ...timeline, events: [], stamp: false };
    expect(mixSound(silentScene, 1, 'keys').every((value) => value === 0)).toBe(true);
    const audio = mixSound(silentScene, 1, 'wind', clips);
    expect(audio.subarray(-4800).some((value) => value !== 0)).toBe(true);
  });
  it('rings grandpa chimes at twenty seconds, beyond the short tick', () => {
    const scene = { ...timeline, events: [], duration: 22, stamp: false };
    const audio = mixSound(scene, 1, 'clock', clips);
    const afterBell = audio.subarray(Math.floor(20.1 * SAMPLE_RATE), Math.floor(20.2 * SAMPLE_RATE));
    const beforeBell = audio.subarray(Math.floor(19.1 * SAMPLE_RATE), Math.floor(19.2 * SAMPLE_RATE));
    expect(beforeBell.every((value) => value === 0)).toBe(true);
    expect(afterBell.some((value) => Math.abs(value) > 0.01)).toBe(true);
  });
  it('clamps invalid volume to silence and excessive volume to unity', () => {
    expect(mixSound(timeline, -1, 'drill').every((value) => value === 0)).toBe(true);
    expect(mixSound(timeline, Number.NaN, 'cat').every((value) => value === 0)).toBe(true);
    expect(mixSound(timeline, 20, 'street').every((value) => Math.abs(value) <= 1)).toBe(true);
  });
  it('uses the automatic character selection', () => {
    expect(Buffer.from(mixSound(timeline, 1, 'auto', clips).buffer).equals(Buffer.from(mixSound(timeline, 1, 'keys', clips).buffer))).toBe(true);
  });
});

it('never substitutes synthetic cat audio when recordings are unavailable', () => {
  const scene = { ...timeline, events: [], stamp: false };
  expect(mixSound(scene, 1, 'cat', {}).every(value => value === 0)).toBe(true);
  expect(mixSound(scene, 1, 'cat', clips).some(value => Math.abs(value) > 0.01)).toBe(true);
  const alternate = { ...clips, cat: new Float32Array(4800).fill(0.1), purr: new Float32Array(4800).fill(0.05) };
  expect(Buffer.from(mixSound(scene, 1, 'cat', clips).buffer).equals(Buffer.from(mixSound(scene, 1, 'cat', alternate).buffer))).toBe(false);
});



it('has every recording requested by every selectable effect', () => {
  for (const effect of SOUNDS.filter((sound) => sound !== 'auto')) {
    for (const id of clipIds(effect, true)) {
      expect(existsSync(new URL(`../../public/sounds/${id}.mp3`, import.meta.url)), id).toBe(true);
    }
  }
});

it('loads clock and chimes together and cat with purr and chirp', () => {
  expect(clipIds('clock', false)).toContain('chimes');
  expect(clipIds('cat', false)).toEqual(expect.arrayContaining(['cat', 'purr', 'chirp']));
});

it('does not request the stamp recording when the stamp is off', () => {
  for (const effect of SOUNDS.filter((sound) => sound !== 'auto')) {
    expect(clipIds(effect, false)).not.toContain('stamp');
    expect(clipIds(effect, true)).toContain('stamp');
  }
});

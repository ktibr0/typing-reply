import { expect, it } from 'vitest';
import { generateTimeline } from '../timeline';
import { isPresetId } from '../timeline/presets';
import { mixSound, SAMPLE_RATE } from './sound';
import { SOUNDS, clipIds, type Clips } from './effects';
const clips: Clips = Object.fromEntries([...new Set(SOUNDS.filter(s => s !== 'auto').flatMap(s => clipIds(s, true)))].map(id => [id, new Float32Array(4800).fill(0.5)]));
for (const id of ['charge', 'battery', 'wet', 'update', 'compress', 'repeat', 'feedback']) {
  it(`${id} has automatic scene sound, mute and manual override`, () => {
    if (!isPresetId(id)) throw new Error(`Missing preset ${id}`);
    const tl = generateTimeline({ text: '', mode: 'drafts', preset: id, lang: 'ru', seed: 7, stamp: false });
    const audio = mixSound(tl, 1, 'auto', clips);
    for (const scene of tl.scenes) {
      const samples = audio.subarray(Math.ceil(scene.t0 * SAMPLE_RATE), Math.floor(scene.t1 * SAMPLE_RATE));
      expect(samples.some(v => v !== 0), scene.kind).toBe(true);
      if (scene.kind === 'record' || scene.kind === 'battery') {
        expect(audio.subarray(Math.ceil((scene.t0 + scene.t1) / 2 * SAMPLE_RATE), Math.floor(scene.t1 * SAMPLE_RATE)).every(v => v === 0)).toBe(true);
      }
    }
    expect(tl.scenes.length).toBeGreaterThan(0);
    expect(mixSound(tl, 0, 'auto', clips).every(v => v === 0)).toBe(true);
    const manual = mixSound(tl, 1, 'keys', clips);
    const baseline = mixSound({ ...tl, scenes: [] }, 1, 'keys', clips);
    expect(Buffer.from(manual.buffer).equals(Buffer.from(baseline.buffer))).toBe(true);
  });
}

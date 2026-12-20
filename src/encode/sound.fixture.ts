import { SOUNDS, clipIds, type Clips } from './effects';

export const clips: Clips = Object.fromEntries(
  [...new Set(SOUNDS.filter((sound) => sound !== 'auto').flatMap((sound) => clipIds(sound, true)))].map((id, index) => [
    id,
    Float32Array.from({ length: 24000 }, (_, i) =>
      0.25 * Math.sin(2 * Math.PI * (220 + index * 73) * i / 48000)),
  ]),
);

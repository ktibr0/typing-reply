import { describe, expect, it } from 'vitest';
import { generateTimeline, stateAt } from '.';

function party(seed: number) {
  return generateTimeline({ text: 'Я почти дома', mode: 'party', seed, lang: 'ru' });
}

describe('После корпоратива', () => {
  for (const seed of [1, 7, 42]) {
    it(`misses keys and corrects a typo before sending the exact reply (seed ${seed})`, () => {
      const timeline = party(seed);
      expect(timeline.events.filter((event) => event.type === 'hover').length).toBeGreaterThanOrEqual(1);
      expect(timeline.events.filter((event) => event.type === 'press' && event.effect.kind === 'delete').length).toBeGreaterThanOrEqual(1);
      const final = stateAt(timeline, timeline.duration);
      expect(final.graphemes.join('')).toBe('Я почти дома');
      expect(final.sentAt).not.toBeNull();
      expect(timeline.events.filter((event) => event.type === 'send')).toHaveLength(1);
    });
    it(`has a finite ordered timeline in the requested mode (seed ${seed})`, () => {
      const timeline = party(seed);
      expect(timeline.mode).toBe('party');
      expect(timeline.lang).toBe('ru');
      expect(Number.isFinite(timeline.duration)).toBe(true);
      expect(timeline.duration).toBeGreaterThan(0);
      expect(timeline.duration).toBeLessThanOrEqual(60);
      let previous = 0;
      for (const event of timeline.events) {
        expect(Number.isFinite(event.t)).toBe(true);
        expect(event.t).toBeGreaterThanOrEqual(previous);
        expect(event.t).toBeLessThanOrEqual(timeline.duration);
        expect(event.kb.lang).toBe('ru');
        previous = event.t;
      }
    });
    it(`is reproducible (seed ${seed})`, () => {
      expect(party(seed)).toEqual(party(seed));
    });
  }
  it('uses the seed to vary the performance', () => {
    expect(party(1)).not.toEqual(party(7));
  });
});

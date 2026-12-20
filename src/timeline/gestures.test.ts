import { describe, expect, it } from 'vitest';
import { generateTimeline, stateAt, type Mode } from '.';

const kinds = { grandpa: ['forget'], duel: ['clash', 'block', 'finish'], mittens: ['rub'], worker: ['wipe'], boss: ['tap'], drafts: ['tap'] } as const;
describe('planned gestures', () => {
  for (const [mode, expected] of Object.entries(kinds)) {
    it(`${mode} schedules deterministic gestures in actual pauses`, () => {
      for (const duration of [undefined, 4, 12, 60]) {
        const options = { text: 'Привет 👍🏽', mode: mode as Mode, seed: 7, lang: 'ru' as const,
          ...(duration ? { voiceSeconds: duration, sanction: 'match' as const } : {}) };
        const timeline = generateTimeline(options);
        expect(Array.isArray(timeline.gestures)).toBe(true);
        expect(timeline.gestures.map(g => g.kind)).toEqual(expect.arrayContaining([...expected]));
        expect(timeline.gestures).toEqual(generateTimeline(options).gestures);
        for (const gesture of timeline.gestures) {
          expect(gesture.t0).toBeGreaterThanOrEqual(0);
          expect(gesture.t1).toBeGreaterThan(gesture.t0);
          expect(gesture.t1).toBeLessThanOrEqual(timeline.duration);
          expect(timeline.events.some(e => e.type === 'press' && e.t > gesture.t0 && e.t < gesture.t1)).toBe(false);
        }
        expect(stateAt(timeline, timeline.duration).graphemes.join('')).toBe('Привет 👍🏽');
        expect(timeline.events.filter(e => e.type === 'send')).toHaveLength(1);
        if (mode === 'duel') {
          expect(timeline.gestures.map(g => g.kind)).toEqual(['clash', 'block', 'finish']);
          expect(timeline.gestures.at(-1)!.t1).toBe(timeline.events.find(e => e.type === 'send')!.t);
          const firstDelete = timeline.events.find(e => e.type === 'press' && e.effect.kind === 'delete');
          expect(firstDelete).toBeDefined();
          expect(timeline.gestures[0]!.t1).toBeLessThanOrEqual(firstDelete!.t);
        }
      }
    });
  }
  it('does not send an unsent custom duel script', () => {
    const timeline = generateTimeline({ text: '', mode: 'duel', lang: 'ru', seed: 7,
      steps: [{ do: 'type', text: 'Мой черновик 👍🏽' }, { do: 'think', s: [1, 1] }] });
    expect(timeline.events.some(e => e.type === 'send')).toBe(false);
    expect(stateAt(timeline, timeline.duration).graphemes.join('')).toBe('Мой черновик 👍🏽');
    expect(timeline.gestures.some(g => g.kind === 'finish')).toBe(false);
  });
});

describe('duel restores the interrupted reply', () => {
  it.each(['Давай текстом', 'Два слова 👍🏽', 'Ёж 👨‍👩‍👧 дома'])('keeps %s after two separate deletion runs', (text) => {
    const timeline = generateTimeline({ text, mode: 'duel', lang: 'ru', seed: 7, stamp: false });
    const runs: number[] = [];
    timeline.events.forEach((event, index) => {
      const previous = timeline.events[index - 1];
      if (event.type === 'press' && event.effect.kind === 'delete'
        && !(previous?.type === 'press' && previous.effect.kind === 'delete')) runs.push(index);
    });
    expect(runs).toHaveLength(2);
    expect(stateAt(timeline, timeline.events[runs[0]!]!.t - 0.001).graphemes.join('')).toBe('Нет!');
    expect(stateAt(timeline, timeline.duration).graphemes.join('')).toBe(text);
    expect(timeline.events.filter(event => event.type === 'send')).toHaveLength(1);
  });
});

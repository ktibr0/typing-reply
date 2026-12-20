import { describe, expect, it } from 'vitest';
import { generateTimeline, stateAt, type Mode, type TimelineOptions } from '.';
import type { Step } from './presets';

const modes: Mode[] = ['cat', 'dad', 'secretary', 'boss', 'programmer', 'mittens', 'worker', 't9', 'duel'];
const gen = (extra: Partial<TimelineOptions> = {}) =>
  generateTimeline({ text: 'Привет', lang: 'ru', mode: 'normal', seed: 7, ...extra });
const final = (timeline: ReturnType<typeof gen>) =>
  stateAt(timeline, timeline.duration).graphemes.join('');

describe('characters and custom scripts', () => {
  for (const mode of modes) {
    for (const lang of ['ru', 'en'] as const) {
      it(`${mode} preserves ${lang} input`, () => {
        const text = lang === 'ru' ? 'Привет, мир!' : 'Hello world!';
        const timeline = gen({ mode, lang, text });
        expect(final(timeline)).toBe(text);
        expect(timeline.duration).toBeLessThanOrEqual(60);
      });
    }
  }

  for (const mode of ['dad', 'duel'] as const) {
    it(`${mode} corrects drafts`, () => {
      expect(gen({ mode }).events.some((event) =>
        event.type === 'press' && event.effect.kind === 'delete')).toBe(true);
    });
  }

  it('programmer corrects wrong-layout ghbdtn', () => {
    const timeline = gen({ mode: 'programmer' });
    const firstDelete = timeline.events.findIndex((event) =>
      event.type === 'press' && event.effect.kind === 'delete');
    expect(firstDelete).toBeGreaterThan(0);
    expect(stateAt(timeline, timeline.events[firstDelete]!.t - 0.001).graphemes.join('')).toBe('ghbdtn');
    expect(final(timeline)).toBe('Привет');
  });

  it('t9 cycles an inserted letter with another tap on the same key', () => {
    const events = gen({ mode: 't9' }).events;
    expect(events.some((event, index) => {
      const previous = events[index - 1];
      return event.type === 'press' && event.effect.kind === 'replace'
        && previous?.type === 'press' && previous.effect.kind === 'insert'
        && previous.key === event.key;
    })).toBe(true);
  });

  it('secretary is faster than normal', () => {
    expect(gen({ mode: 'secretary' }).duration).toBeLessThan(gen().duration);
  });

  it('boss supplies approval for empty input', () => {
    expect(final(gen({ mode: 'boss', text: '' }))).toBe('Согласовано');
  });

  it('stamp false removes only the natural end-card duration', () => {
    const normal = gen();
    const plain = gen({ stamp: false });
    expect(plain).toHaveProperty('stamp', false);
    expect(normal.duration - plain.duration).toBeCloseTo(1.2, 8);
    expect(gen({ stamp: false, sanction: 'match', voiceSeconds: 12 }).duration).toBe(12);
  });

  it('custom steps work with cat and may leave an unsent message', () => {
    const steps: Step[] = [
      { do: 'type', text: 'Черновик' },
      { do: 'eraseAll' },
      { do: 'type', text: 'Мяу' },
      { do: 'think', s: [1, 1] },
    ];
    const timeline = gen({ mode: 'cat', text: 'Игнорировать', steps });
    expect(final(timeline)).toBe('Мяу');
    expect(timeline.events.some((event) => event.type === 'send')).toBe(false);
    expect(timeline.events.some((event) =>
      event.type === 'press' && event.effect.kind === 'delete')).toBe(true);
  });
});

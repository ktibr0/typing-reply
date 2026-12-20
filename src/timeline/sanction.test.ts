import { describe, expect, it } from 'vitest';
import { generateTimeline, stateAt, type TimelineOptions } from '.';

const base: TimelineOptions = { text: 'Напиши текстом', mode: 'normal', seed: 1, lang: 'ru' };
const gen = (options: Partial<TimelineOptions> = {}) =>
  generateTimeline({ ...base, ...options });

describe('voice-message sanctions', () => {
  it.each([['match', 12], ['repeat', 18], ['severe', 24], ['mercy', 15]] as const)(
    '%s has an exact target even for a long answer', (sanction, duration) => {
      for (const text of ['Ок', 'Очень длинный ответ, который обычно печатается значительно дольше. '.repeat(5)]) {
        const tl = gen({ text, voiceSeconds: 12, sanction });
        expect(tl.duration).toBe(duration);
        expect(tl.voiceSeconds).toBe(12);
        expect(stateAt(tl, tl.duration).sentAt).not.toBeNull();
      }
    });
  it('caps severe at 60 seconds without changing incoming duration', () => {
    const tl = gen({ voiceSeconds: 227, sanction: 'severe' });
    expect(tl.duration).toBe(60);
    expect(tl.voiceSeconds).toBe(227);
  });
  it('sets the match minimum to 4 seconds', () => {
    const tl = gen({ text: 'Ок', voiceSeconds: 1, sanction: 'match' });
    expect(tl.duration).toBe(4);
    expect(tl.voiceSeconds).toBe(1);
  });
  it('ok ignores text and mode, inserts only Ок and never stretches or drafts', () => {
    const tl = gen({ text: 'Совсем другой ответ', mode: 'drafts', voiceSeconds: 227, sanction: 'ok' });
    const inserted = tl.events.flatMap(e => e.type === 'press' && e.effect.kind === 'insert' ? [e.effect.text] : []).join('');
    expect(inserted).toBe('Ок');
    expect(stateAt(tl, tl.duration).graphemes.join('')).toBe('Ок');
    expect(tl.events.some(e => e.type === 'press' && e.effect.kind === 'delete')).toBe(false);
    expect(tl.duration).toBeLessThan(12);
    expect(tl.voiceSeconds).toBe(227);
    expect(tl.mode).toBe('normal');
  });
  it('omitting sanction retains the legacy minimum and natural timing', () => {
    const natural = gen({ text: 'Ок' });
    const minimum = gen({ text: 'Ок', voiceSeconds: 12 });
    expect(minimum.duration).toBe(12);
    expect(natural.duration).toBeLessThan(12);
    expect(gen({ voiceSeconds: 227 }).duration).toBe(60);
  });
});

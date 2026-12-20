import { describe, expect, it } from 'vitest';
import { generateTimeline, stateAt } from '.';
import { isPresetId, presetFinal } from './presets';

const ids = ['evolution', 'science', 'meeting', 'clarify', 'ai', 'diplomacy'] as const;
const finals = ['Удивительно.', 'Научная новизна не выявлена.', 'Давайте организуем совещание.', 'А можешь повторить?', 'Да.', 'Спасибо. А можно текстом?'];

describe('ministry scripts', () => {
  for (const [index, id] of ids.entries()) {
    for (const lang of ['ru', 'en', 'es', 'fr'] as const) {
      it(`${id}: ${lang} preview and final send`, () => {
        expect(isPresetId(id)).toBe(true);
        if (!isPresetId(id)) throw new Error('Missing ministry preset');
        for (const seed of [1, 7, 42]) {
          const timeline = generateTimeline({ text: '', mode: 'normal', seed, lang, preset: id });
          expect(timeline.events.filter((e) => e.type === 'send')).toHaveLength(1);
          expect(timeline.duration).toBeLessThanOrEqual(60);
          expect(timeline.events.some((e) => e.type === 'press' && e.effect.kind === 'delete')).toBe(true);
          const final = stateAt(timeline, timeline.duration).graphemes.join('');
          expect(final).toBe(presetFinal(id, lang));
          expect(final.length).toBeGreaterThan(0);
          if (lang === 'ru') expect(final).toBe(finals[index]);
          const firstErase = timeline.events.findIndex((e) => e.type === 'press' && e.effect.kind === 'delete');
          expect(firstErase).toBeGreaterThan(0);
          const beforeErase = timeline.events[firstErase]!.t - 0.001;
          const draft = stateAt(timeline, beforeErase).graphemes.join('');
          expect(draft.length).toBeGreaterThan(3);
          expect(draft).not.toBe(final);
          if (lang === 'ru') {
            const firstDrafts = ['Наскальная живопись. Письмо.', 'Прослушал. Изучил.', 'Предлагаю созвон.', 'Всё понял.', 'Бутафорский ИИ: анализ...', 'Ты издеваешься?'];
            expect(draft).toBe(firstDrafts[index]);
          }
          if (id === 'ai' && lang === 'ru') {
            const drafts = timeline.events.map((e) => stateAt(timeline, e.t).graphemes.join(''));
            expect(drafts).toContain('Убираю слова-паразиты.');
          }
        }
      });
    }
  }
});

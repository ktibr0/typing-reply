import { describe, expect, it } from 'vitest';
import { presetScript } from './presets';
import { fromSteps, parseScenario } from '../scenario';

const ids = ['friends', 'colleagues', 'chief'] as const;
describe('diplomatic recipients', () => {
  for (const lang of ['ru', 'en', 'es', 'fr'] as const) {
    it(`${lang} has distinct drafts and the same terse final reply`, () => {
      const texts = new Set<string>();
      for (const id of ids) {
        const steps = presetScript(id, lang, (items) => items[0]!);
        const drafts = steps.filter((step) => step.do === 'type');
        expect(drafts).toHaveLength(3);
        expect(steps.filter((step) => step.do === 'think')).toHaveLength(3);
        expect(steps.filter((step) => step.do === 'eraseAll')).toHaveLength(2);
        expect(steps.filter((step) => step.do === 'send')).toHaveLength(1);
        expect(steps.at(-1)?.do).toBe('send');
        expect(drafts.at(-1)?.text).toBe(lang === 'ru' ? 'Ок' : 'OK');
        texts.add(drafts.slice(0, 2).map((step) => step.text).join('|'));
        expect(() => parseScenario({ version: 1, name: id, mode: 'normal', effect: 'auto', sound: true, volume: 65, stamp: true, seed: 7, lang, voiceSeconds: 12, sanction: 'natural', steps: fromSteps(steps) })).not.toThrow();
      }
      expect(texts.size).toBe(3);
    });
  }
});

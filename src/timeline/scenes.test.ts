import { describe, expect, it } from 'vitest';
import { generateTimeline, stateAt } from '.';
import { isPresetId } from './presets';

const kinds = { charge: ['charge'], battery: ['battery'], wet: ['drop', 'wipe'], update: ['update'], compress: ['compress'], repeat: ['listen'], feedback: ['record'] } as const;
const textAt = (tl: ReturnType<typeof generateTimeline>, t: number) => stateAt(tl, t).graphemes.join('');
describe('preset scenes', () => {
  for (const [id, expected] of Object.entries(kinds)) {
    for (const lang of ['ru', 'en', 'es', 'fr'] as const) {
      for (const stamp of [true, false]) {
        it(`${id} ${lang} stamp=${stamp}`, () => {
          expect(isPresetId(id)).toBe(true);
          if (!isPresetId(id)) throw new Error(`Missing preset ${id}`);
          for (const seed of [1, 7, 42]) {
            const options = { text: '', mode: 'drafts' as const, preset: id, lang, stamp, seed };
            const tl = generateTimeline(options);
            expect(tl.duration).toBeGreaterThan(0);
            expect(tl.duration).toBeLessThanOrEqual(60);
            expect(tl.scenes.map(s => s.kind)).toEqual(expected);
            expect(tl.scenes).toEqual(generateTimeline(options).scenes);
            for (const scene of tl.scenes) {
              expect(scene.t0).toBeGreaterThanOrEqual(0);
              expect(scene.t1).toBeGreaterThan(scene.t0);
              expect(scene.t1).toBeLessThanOrEqual(tl.duration);
            }
            expect(tl.events.filter(e => e.type === 'send')).toHaveLength(['battery', 'update', 'feedback'].includes(id) ? 0 : 1);
            if (lang !== 'ru') continue;
            const snapshots = tl.events.map(e => textAt(tl, e.t));
            if (id === 'charge') {
              expect(snapshots).toContain('Сейчас');
              expect(snapshots).toContain('Сейчас, секунду');
            }
            if (id === 'repeat') {
              expect(snapshots).toContain('Я всё внимательно прослушал');
              expect(textAt(tl, tl.duration)).toBe('А можешь повторить?');
            }
            if (id === 'compress') expect(textAt(tl, tl.duration)).toBe('Да.');
            if (id === 'wet' || id === 'feedback') {
              const runs = tl.events.filter((e, i) => { const previous = tl.events[i - 1]; return e.type === 'press' && e.effect.kind === 'delete' && !(previous?.type === 'press' && previous.effect.kind === 'delete'); });
              expect(runs.length).toBeGreaterThanOrEqual(id === 'feedback' ? 2 : 1);
              expect(snapshots).toContain('');
              if (id === 'feedback') {
                expect(runs).toHaveLength(2);
                expect(textAt(tl, tl.duration)).toBe('');
              } else {
                expect(textAt(tl, tl.duration)).toBe('Пиши текстом');
                const erase = tl.events.find(e => e.type === 'press' && e.effect.kind === 'delete')!;
                expect(textAt(tl, erase.t - 0.001)).not.toBe('Пиши текстом');
              }
            }
          }
        });
      }
    }
  }
});


import { fromSteps, parseScenario, toSteps } from '../scenario';
import { presetScript } from './presets';
import { SCENE_PRESETS } from './scenes';
const scenario = (steps: unknown[]) => ({ version: 1, name: 'scene', mode: 'drafts', effect: 'auto', sound: true, volume: 65, stamp: false, seed: 7, lang: 'ru', voiceSeconds: 12, sanction: 'natural', steps });
describe('scene scenario interchange', () => {
  for (const id of SCENE_PRESETS) {
    it(`${id} round trips its preset script`, () => {
      expect(isPresetId(id)).toBe(true);
      if (!isPresetId(id)) throw new Error('Missing preset');
      const steps = presetScript(id, 'ru', items => items[0]!);
      const actions = fromSteps(steps);
      expect(fromSteps(toSteps(parseScenario(scenario(actions)).steps))).toEqual(actions);
    });
  }
  it('rejects unknown scene kinds', () => {
    expect(() => parseScenario(scenario([{ do: 'scene', kind: 'unknown' }]))).toThrow();
  });
  for (const kind of ['battery', 'update', 'record']) {
    it(`${kind} must terminate the script`, () => {
      expect(() => parseScenario(scenario([{ do: 'scene', kind }]))).not.toThrow();
      expect(() => parseScenario(scenario([{ do: 'scene', kind }, { do: 'type', text: 'x' }]))).toThrow();
    });
  }
  it('wet clears the draft before subsequent operations', () => {
    expect(() => parseScenario(scenario([{ do: 'type', text: 'abc' }, { do: 'scene', kind: 'wet' }, { do: 'erase', count: 1 }]))).toThrow();
    expect(() => parseScenario(scenario([{ do: 'type', text: 'abc' }, { do: 'scene', kind: 'wet' }, { do: 'type', text: 'Пиши текстом' }, { do: 'send' }]))).not.toThrow();
  });
});

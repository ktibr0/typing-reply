import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseScenario, toSteps } from './scenario';
import { generateTimeline, stateAt } from './timeline';

const valid = () => ({
  version: 1, name: 'Кот', mode: 'cat', effect: 'drill', sound: true,
  volume: 65, stamp: false, seed: 7, lang: 'ru', voiceSeconds: 12,
  sanction: 'natural', steps: [
    { do: 'type', text: 'Ок' }, { do: 'think', s: 1 },
    { do: 'erase', count: 1 }, { do: 'send' },
  ],
});

describe('parseScenario', () => {
  it('round-trips the public JSON shape', () => {
    expect(parseScenario(JSON.parse(JSON.stringify(valid())))).toEqual(valid());
  });
  it('supports wandering, eraseAll and an unsent draft', () => {
    const input = { ...valid(), steps: [{ do: 'type', text: 'Ок' }, { do: 'wander', s: 2 }, { do: 'eraseAll' }] };
    expect(parseScenario(input)).toEqual(input);
  });
  it('counts emoji as graphemes when deleting', () => {
    const input = { ...valid(), steps: [{ do: 'type', text: '👨‍👩‍👧👍🏽' }, { do: 'erase', count: 1 }, { do: 'send' }] };
    expect(parseScenario(input)).toEqual(input);
  });
  const invalid: unknown[] = [null, [], {},
    ...['mode', 'effect', 'lang', 'sanction'].map(key => ({ ...valid(), [key]: 'unknown' })),
    { ...valid(), version: 2 }, { ...valid(), name: 'x'.repeat(61) },
    ...[-1, 101].map(volume => ({ ...valid(), volume })),
    ...[0, 6000, 1.5].map(voiceSeconds => ({ ...valid(), voiceSeconds })),
    { ...valid(), steps: Array.from({ length: 33 }, () => ({ do: 'think', s: 1 })) },
    { ...valid(), steps: [{ do: 'type', text: 'x'.repeat(151) }] },
    { ...valid(), steps: Array.from({ length: 8 }, (_, i) => i % 2 ? { do: 'eraseAll' } : { do: 'type', text: 'x'.repeat(126) }) },
    ...[0.09, 30.01].map(s => ({ ...valid(), steps: [{ do: 'think', s }] })),
    { ...valid(), steps: [{ do: 'unknown' }] },
    { ...valid(), steps: [{ do: 'send' }] },
    { ...valid(), steps: [{ do: 'type', text: 'Ок' }, { do: 'send' }, { do: 'send' }] },
    { ...valid(), steps: [{ do: 'type', text: 'Ок' }, { do: 'send' }, { do: 'think', s: 1 }] },
  ];
  it.each(invalid.map((input, index) => ({ input, index })))('rejects invalid case $index', ({ input }) => {
    expect(() => parseScenario(input)).toThrow(Error);
  });
});


describe('scenario actions reach the rendered timeline', () => {
  it('erases one complete emoji and preserves spaces across adjacent type actions', () => {
    const scenario = parseScenario({ ...valid(), steps: [
      { do: 'type', text: 'Привет 👨‍👩‍👧👍🏽' },
      { do: 'erase', count: 1 },
      { do: 'type', text: ' мир' },
      { do: 'think', s: 2 },
      { do: 'send' },
    ] });
    const steps = toSteps(scenario.steps);
    expect(steps[1]).toEqual({ do: 'erase', text: '👍🏽' });
    expect(steps[3]).toEqual({ do: 'think', s: [2, 2] });
    const timeline = generateTimeline({ ...scenario, text: '', steps });
    expect(stateAt(timeline, timeline.duration).graphemes.join('')).toBe('Привет 👨‍👩‍👧 мир');
    const sendIndex = timeline.events.findIndex((event) => event.type === 'send');
    expect(sendIndex).toBeGreaterThan(0);
    expect(timeline.events[sendIndex]!.t - timeline.events[sendIndex - 1]!.t).toBeGreaterThanOrEqual(2);
    expect(timeline.events.filter((event) => event.type === 'send')).toHaveLength(1);
  });

  it('keeps the explicit separating spaces between two type actions', () => {
    const scenario = parseScenario({ ...valid(), steps: [
      { do: 'type', text: 'Раз ' }, { do: 'type', text: ' два' }, { do: 'send' },
    ] });
    const timeline = generateTimeline({ ...scenario, text: '', steps: toSteps(scenario.steps) });
    expect(stateAt(timeline, timeline.duration).graphemes.join('')).toBe('Раз  два');
  });
});

describe('scenario whitespace and explicit timing', () => {
  it.each([
    [{ do: 'type', text: '   ' }, { do: 'send' }],
    [{ do: 'type', text: ' X' }, { do: 'erase', count: 1 }, { do: 'send' }],
  ])('rejects sending only whitespace', (...steps) => {
    expect(() => parseScenario({ ...valid(), steps })).toThrow(Error);
  });

  it('keeps a coffee break for text split across two type actions', () => {
    const scenario = parseScenario({ ...valid(), mode: 'breaks', steps: [
      { do: 'type', text: 'Первая часть длинного ответа. ' },
      { do: 'type', text: 'Вторая часть длинного ответа с продолжением.' },
      { do: 'send' },
    ] });
    const timeline = generateTimeline({ ...scenario, text: '', steps: toSteps(scenario.steps) });
    expect(timeline.breaks.length).toBeGreaterThan(0);
    expect(stateAt(timeline, timeline.duration).graphemes.join('')).toBe('Первая часть длинного ответа. Вторая часть длинного ответа с продолжением.');
  });

  it('honours a 0.2-second wander without adding a random longer pause', () => {
    const options = { text: '', mode: 'cat' as const, seed: 7, lang: 'ru' as const, stamp: false };
    const baseline = generateTimeline({ ...options, steps: [{ do: 'type', text: 'Мяу' }] });
    const wandering = generateTimeline({ ...options, steps: [{ do: 'type', text: 'Мяу' }, { do: 'wander', s: 0.2 }] });
    expect(wandering.duration - baseline.duration).toBeCloseTo(0.2, 8);
  });
});


it('replays the checked-in cat repair export', () => {
  const exported = JSON.parse(readFileSync(new URL('../examples/cat-drill.json', import.meta.url), 'utf8'));
  const scenario = parseScenario(exported);
  expect(scenario.seed).toBe(547357443);
  expect(scenario.seed).toBe(exported.seed);
  expect(scenario.mode).toBe('cat');
  expect(scenario.effect).toBe('drill');
  expect(scenario.stamp).toBe(false);
  expect(scenario.voiceSeconds).toBe(9);
  const timeline = generateTimeline({ ...scenario, text: '', steps: toSteps(scenario.steps) });
  expect(timeline.duration).toBe(9);
  expect(timeline.stamp).toBe(false);
  expect(stateAt(timeline, timeline.duration).graphemes.join('')).toBe('Я тут полочку вешаю');
  expect(timeline.events.filter((event) => event.type === 'send')).toHaveLength(1);
});

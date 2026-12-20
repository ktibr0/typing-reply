import { createCanvas } from '@napi-rs/canvas';
import { VIDEO_STRINGS, type Lang } from '../i18n';
import { drawKeyboard } from '../render/keyboard';
import { expect, it, vi } from 'vitest';
import { generateTimeline, stateAt } from '../timeline';
import { keyRects, keyCenter } from '../render/scene';

const make = (text: string, lang: Lang = 'ru') =>
  generateTimeline({ text, lang, mode: 't9', seed: 7, stamp: false });
const final = (tl: ReturnType<typeof make>) => stateAt(tl, tl.duration).graphemes.join('');

it('uses a three by four numeric keypad and a separate backspace', () => {
  const tl = make('аб');
  const kb = tl.events[0]!.kb;
  expect(kb.page).toBe('keypad');
  const rects = keyRects(kb);
  const keys = [...'123456789*0#'].map(c => `c:${c}`).concat('backspace');
  expect(rects.map(r => r.id).sort()).toEqual(keys.sort());
  const rows = ['123', '456', '789', '*0#'];
  for (let row = 0; row < rows.length; row++) {
    const centers = [...rows[row]!].map(c => keyCenter(kb, `c:${c}`));
    expect(new Set(centers.map(p => p.y)).size).toBe(1);
    expect(centers[0]!.x).toBeLessThan(centers[1]!.x);
    expect(centers[1]!.x).toBeLessThan(centers[2]!.x);
    if (row) expect(centers[0]!.y).toBeGreaterThan(keyCenter(kb, `c:${rows[row - 1]![0]}`).y);
  }
});

const groups = [
  ['абвг', '2'],
  ['деёжз', '3'],
  ['ийкл', '4'],
  ['мноп', '5'],
  ['рсту', '6'],
  ['фхцч', '7'],
  ['шщъы', '8'],
  ['ьэюя', '9'],
  ['abcáàâäç', '2'],
  ['defdéèêë', '3'],
  ['ghiíìîï', '4'],
  ['jkl', '5'],
  ['mnoñóòôö', '6'],
  ['pqrs', '7'],
  ['tuvúùûü', '8'],
  ['wxyzÿ', '9']
] as const;
for (const [letters, digit] of groups) {
  it(`maps ${letters} to ${digit} while preserving text`, () => {
    for (const letter of letters) {
      const tl = make(letter);
      const inserted = tl.events.filter(event => event.type === 'press')
        .filter(event => event.effect.kind === 'insert');
      expect(inserted.length).toBeGreaterThan(0);
      for (const event of inserted) { expect(event.key).toBe(`c:${digit}`); expect(event.kb.page).toBe('keypad'); }
      expect(final(tl)).toBe(letter);
    }
  });
}

for (const lang of ['ru', 'en', 'es', 'fr'] as const) {
  it(`preserves mixed text, repeated neighbours, case and digits in ${lang}`, () => {
    for (const text of ['аАбБ aAbB ñÑ éÉ', '00112233445566778899']) {
      const tl = make(text, lang);
      expect(final(tl)).toBe(text);
      expect(tl.events.every(event => event.kb.page === 'keypad')).toBe(true);
    }
    const normal = generateTimeline({ text: 'abc абв', mode: 'normal', lang, seed: 7, stamp: false });
    expect(final(normal)).toBe('abc абв');
    expect(normal.events.every(event => event.kb.page !== 'keypad')).toBe(true);
  });
}

it('deletes through a separate backspace and sends the corrected text', () => {
  const tl = generateTimeline({
    text: '', mode: 't9', lang: 'ru', seed: 7, stamp: false,
    steps: [
      { do: 'type', text: 'абв' }, { do: 'erase', text: 'бв' },
      { do: 'type', text: 'А' }, { do: 'send' },
    ],
  });
  expect(final(tl)).toBe('аА');
  const deletes = tl.events.filter(event => event.type === 'press')
    .filter(event => event.effect.kind === 'delete');
  expect(deletes.length).toBeGreaterThan(0);
  for (const event of deletes) { expect(event.key).toBe('backspace'); expect(event.kb.page).toBe('keypad'); }
});

it('cycles letters visibly and separates neighbouring letters on the same key', () => {
  const tl = make('БАА');
  const presses = tl.events.filter(event => event.type === 'press')
    .filter(event => ['insert', 'replace'].includes(event.effect.kind));
  expect(presses.map(event => stateAt(tl, event.t).graphemes.join(''))).toEqual(['А', 'Б', 'БА', 'БАА']);
  expect(presses.map(event => event.effect.kind)).toEqual(['insert', 'replace', 'insert', 'insert']);
  expect(presses.every(event => event.key === 'c:2')).toBe(true);
  expect(presses[2]!.t - presses[1]!.t).toBeGreaterThan(presses[1]!.t - presses[0]!.t);
  expect(presses[3]!.t - presses[2]!.t).toBeGreaterThan(presses[1]!.t - presses[0]!.t);
});

for (const text of ['Баба', 'Ж', 'Ё', 'ъ', 'э', '0123456789', 'Баба ñÉ 29']) {
  it(`finishes multi-tap input ${text} exactly`, () => { expect(final(make(text))).toBe(text); });
}

it('enters an internal space on zero', () => {
  const tl = make('а а');
  const spaces = tl.events.filter(event => event.type === 'press')
    .filter(event => event.effect.kind === 'insert' && event.effect.text === ' ');
  expect(spaces.length).toBeGreaterThan(0);
  expect(spaces.every(event => event.key === 'c:0')).toBe(true);
  expect(final(tl)).toBe('а а');
});

it('draws real keypad groups and highlights the cycling А and Б', () => {
  const tl = make('Б');
  const presses = tl.events.filter(event => event.type === 'press');
  const selected: string[] = [];
  for (const press of presses) {
    const ctx = createCanvas(390, 844).getContext('2d');
    const labels: string[] = [];
    const original = ctx.fillText.bind(ctx);
    vi.spyOn(ctx, 'fillText').mockImplementation((text, x, y, maxWidth) => {
      labels.push(text);
      if (ctx.fillStyle === '#e5fcd5') selected.push(text);
      if (maxWidth === undefined) original(text, x, y);
      else original(text, x, y, maxWidth);
    });
    drawKeyboard(ctx as unknown as CanvasRenderingContext2D,
      stateAt(tl, press.t), press.t, 0, VIDEO_STRINGS.ru, 'sans-serif');
    expect(labels).toContain('АБВГ');
    expect(labels).toContain('ДЕЁЖЗ');
  }
  expect(selected).toEqual(['А', 'Б']);
  const en = make('B', 'en');
  const ctx = createCanvas(390, 844).getContext('2d');
  const labels = vi.spyOn(ctx, 'fillText');
  drawKeyboard(ctx as unknown as CanvasRenderingContext2D,
    stateAt(en, en.events[0]!.t), en.events[0]!.t, 0, VIDEO_STRINGS.en, 'sans-serif');
  expect(labels.mock.calls.map(call => call[0])).toContain('ABC');
});

it('wet t9 uses five droplet presses on five keys without multi-tap repeats', () => {
  const tl = generateTimeline({
    text: '', mode: 't9', lang: 'ru', seed: 7, stamp: false, preset: 'wet',
  });
  const drops = tl.events.filter(event => event.type === 'press')
    .filter(event => event.drop);
  expect(drops).toHaveLength(5);
  expect(new Set(drops.map(event => event.key)).size).toBe(5);
  expect(drops.every(event => event.kb.page === 'keypad')).toBe(true);
  const scene = tl.scenes.find(scene => scene.kind === 'drop')!;
  expect(scene.t1 - scene.t0).toBeLessThan(4);
});

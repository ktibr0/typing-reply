import type { Lang } from '../i18n';
import { charKey, KEYPAD_ROWS } from './layout';
import type { KeyboardState, Press } from './sim';

const latin = [' ', '.,?!', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
const russian = [' ', '.,?!', 'АБВГ', 'ДЕЁЖЗ', 'ИЙКЛ', 'МНОП', 'РСТУ', 'ФХЦЧ', 'ШЩЪЫ', 'ЬЭЮЯ'];
const spanish = [...latin];
spanish[6] = 'MNÑO';

export function keypadGroups(lang: Lang): readonly string[] {
  return lang === 'ru' ? russian : lang === 'es' ? spanish : latin;
}

export const PAD_ORDER = KEYPAD_ROWS.join('');

function selection(g: string, lang: Lang) {
  const upper = g.toUpperCase().normalize('NFC');
  // Keep distinct letters (Ё, Й, Ñ) before trying the base key of an accented letter.
  const base = upper.normalize('NFD').replace(/\p{M}/gu, '').replace('Œ', 'O').replace('Æ', 'A');
  const groups = keypadGroups(lang);
  for (const candidate of [upper, base]) {
    if (candidate.length !== 1) continue;
    const digit = groups.findIndex(group => group.includes(candidate));
    if (digit < 0) continue;
    const group = groups[digit]!;
    return { button: String(digit), preceding: group.slice(0, group.indexOf(candidate)) };
  }
  // Numbers go straight to their own key. The star opens special characters.
  return { button: /^[0-9#*]$/.test(g) ? g : '*', preceding: '' };
}

/** Multi-tap phones cycle just the pending grapheme, without deleting the preceding text. */
export class KeypadSim {
  readonly state: KeyboardState;

  constructor(private readonly lang: Lang) {
    this.state = { lang, page: 'keypad', shift: false, capsLock: false };
  }

  type(g: string): Press[] {
    if (/\p{Script=Cyrillic}/u.test(g)) this.state.lang = 'ru';
    if (/\p{Script=Latin}/u.test(g)) {
      this.state.lang = this.lang === 'ru' ? 'en' : this.lang;
    }
    const { button, preceding } = selection(g, this.state.lang);
    const kb = { ...this.state, shift: g !== g.toLowerCase() };
    const series = kb.shift ? preceding : preceding.toLowerCase();
    return [...series, g].map((text, i) => ({
      kb, key: charKey(button),
      effect: { kind: i === 0 ? 'insert' : 'replace', text },
    }));
  }

  backspace(): Press {
    return { key: 'backspace', kb: { ...this.state }, effect: { kind: 'delete' } };
  }
}

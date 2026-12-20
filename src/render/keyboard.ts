import type { VideoStrings } from '../i18n';
import type { KeyId, KeyRect } from '../keyboard/layout';
import type { KeyboardState } from '../keyboard/sim';
import { keypadGroups } from '../keyboard/keypad';
import type { TypingState } from '../timeline';
import { KB_H, SCREEN_W, kbTop, keyRects } from './scene';
import type { Ctx2D } from './types';

const C = {
  bg: '#d1d4db',
  key: '#ffffff',
  special: '#abb1bb',
  pressed: '#abb1bb',
  pressedSpecial: '#ffffff',
  label: '#000000',
  shadow: '#898a8d',
};

/** How long (s) the highlight / key popup stays after a press. */
const FLASH = 0.12;

/** ⇧ and ⌫ are drawn as vectors: fonts often lack them, and they must look the same everywhere. */
const SPECIAL_LABEL: Partial<Record<KeyId, string>> = {
  'to-symbols': '123',
  'to-symbols2': '#+=',
  globe: '🌐',
  emoji: '🙂',
};

export function drawKeyboard(
  ctx: Ctx2D,
  s: TypingState,
  t: number,
  slide: number,
  strings: VideoStrings,
  font: string,
): void {
  const top = kbTop(slide);
  if (s.kb.page === 'keypad') return drawKeypad(ctx, s, t, slide, font);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, top, SCREEN_W, KB_H);

  const flash = s.lastPress && t - s.lastPress.t < FLASH ? s.lastPress : null;
  const rects = keyRects(s.kb, slide);
  let popup: KeyRect | null = null;

  for (const r of rects) {
    const isChar = r.id.startsWith('c:');
    const isSpecial = !isChar && r.id !== 'space' && r.id !== 'emoji';
    const pressed = flash?.key === r.id;
    if (pressed && isChar) popup = r;

    if (r.id !== 'emoji') {
      ctx.fillStyle = C.shadow;
      rr(ctx, r.x, r.y + 1, r.w, r.h, 5);
      ctx.fillStyle = pressed
        ? isSpecial ? C.pressedSpecial : C.pressed
        : isSpecial && !(r.id === 'shift' && s.kb.shift) ? C.special : C.key;
      rr(ctx, r.x, r.y, r.w, r.h, 5);
    }

    if (r.id === 'shift') {
      drawShift(ctx, r.x + r.w / 2, r.y + r.h / 2, s.kb.shift, s.kb.capsLock);
      continue;
    }
    if (r.id === 'backspace') {
      drawBackspace(ctx, r.x + r.w / 2, r.y + r.h / 2);
      continue;
    }

    ctx.fillStyle = C.label;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = keyLabel(r.id, s.kb, strings);
    const size = isChar ? 22 : r.id === 'emoji' ? 24 : label.length > 2 ? 15 : 20;
    ctx.font = `${size}px ${font}`;
    ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + (isChar ? -1 : 0));
  }

  if (popup && flash) drawPopup(ctx, popup, flash.inserted ?? '', font);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** A spring-loaded 3×4 pad. The display stays readable even when the thumb covers a key. */
function drawKeypad(ctx: Ctx2D, s: TypingState, t: number, slide: number, font: string) {
  const top = kbTop(slide);
  const last = s.lastPress;
  const age = last ? t - last.t : Infinity;
  const active = age < 0.48 ? last : null;
  const kb = active?.kb ?? s.kb;
  const groups = keypadGroups(kb.lang);
  ctx.save();
  const shell = ctx.createLinearGradient(0, top, 0, top + KB_H);
  shell.addColorStop(0, '#394f73');
  shell.addColorStop(0.35, '#243652');
  shell.addColorStop(1, '#101f39');
  ctx.fillStyle = shell;
  ctx.fillRect(0, top, SCREEN_W, KB_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  drawKeypadDisplay(ctx, top, kb, active, font);
  for (const r of keyRects(kb, slide)) {
    const down = last?.key === r.id && age < 0.105;
    drawButton(ctx, r, groups[Number(r.id.slice(2))], down, font);
  }
  ctx.restore();
}

function drawSpaceMark(ctx: Ctx2D, x: number, y: number) {
  ctx.fillRect(x - 16, y + 3, 32, 2);
  for (const dx of [-16, 14]) ctx.fillRect(x + dx, y - 3, 2, 6);
}

function drawKeypadDisplay(ctx: Ctx2D, top: number, kb: KeyboardState, active: TypingState['lastPress'], font: string) {
  const groups = keypadGroups(kb.lang);
  ctx.fillStyle = '#101e32';
  rr(ctx, 14, top + 5, 288, 33, 7);
  ctx.fillStyle = '#c9e8bc';
  rr(ctx, 16, top + 7, 284, 29, 6);
  ctx.fillStyle = '#284332';
  ctx.font = '600 16px ' + font;
  ctx.fillText(kb.lang.toUpperCase(), 42, top + 22);
  ctx.fillRect(67, top + 11, 1, 21);
  const current = active?.inserted;
  if (current === ' ') return drawSpaceMark(ctx, 183, top + 22);
  const choices = active ? groups[Number(active.key.slice(2))] : '';
  if (current && choices && choices.includes(current.toUpperCase())) {
    [...choices].forEach((letter, i) => {
      const x = 183 + (i - (choices.length - 1) / 2) * 36;
      const selected = letter === current.toUpperCase();
      if (selected) {
        ctx.fillStyle = '#233b2c';
        rr(ctx, x - 15, top + 9, 30, 25, 4);
      }
      ctx.fillStyle = selected ? '#e5fcd5' : '#36533c';
      ctx.font = '600 20px ' + font;
      ctx.fillText(kb.shift ? letter : letter.toLowerCase(), x, top + 22);
    });
  } else {
    ctx.fillText(current || (kb.lang === 'ru' ? 'А б в' : 'A b c'), 183, top + 22);
  }
}

function drawButton(ctx: Ctx2D, r: KeyRect, letters: string | undefined, down: boolean, font: string) {
  const { x, w, h } = r;
  const y = r.y + (down ? 3 : 0);
  const mid = y + h / 2;
  ctx.fillStyle = '#0a1426';
  rr(ctx, x - 2, r.y - 1, w + 4, h + 6, 16);
  ctx.fillStyle = '#72849b';
  rr(ctx, x, r.y + 3, w, h, 14);
  const face = ctx.createLinearGradient(0, y, 0, y + h);
  face.addColorStop(0, down ? '#7ddad9' : '#ffffff');
  face.addColorStop(0.52, down ? '#b9fff0' : '#e5ecf1');
  face.addColorStop(1, down ? '#62d8d6' : '#b5c3d4');
  ctx.fillStyle = face;
  rr(ctx, x, y, w, h, 14);
  if (r.id === 'backspace') {
    drawBackspace(ctx, x + w / 2, mid);
    return;
  }
  const digit = r.id.slice(2);
  ctx.fillStyle = '#12233b';
  ctx.font = '600 28px ' + font;
  ctx.fillText(digit, x + (letters ? 22 : w / 2), mid + (digit === '*' ? 5 : 0));
  ctx.fillStyle = '#273e56';
  if (digit === '0') {
    drawSpaceMark(ctx, x + 70, mid);
  } else if (letters) {
    ctx.font = '600 18px ' + font;
    ctx.fillText(letters, x + 36 + (w - 42) / 2, mid + 1, w - 42);
  }
  if (digit === '5') rr(ctx, x + w / 2 - 7, y + h - 6, 14, 2, 1);
}

function keyLabel(id: KeyId, kb: KeyboardState, strings: VideoStrings): string {
  if (id.startsWith('c:')) {
    const c = id.slice(2);
    return kb.shift && kb.page === 'letters' ? c.toLocaleUpperCase() : c;
  }
  if (id === 'to-letters') return strings.lettersKey;
  if (id === 'space') return strings.spaceKey;
  if (id === 'return') return strings.returnKey;
  return SPECIAL_LABEL[id] ?? '';
}

/** Enlarged letter above the pressed key, like on iOS. */
function drawPopup(ctx: Ctx2D, r: KeyRect, ch: string, font: string): void {
  const w = r.w * 1.5;
  const x = r.x + r.w / 2 - w / 2;
  const h = r.h * 2.15;
  const y = r.y + r.h - h;
  ctx.fillStyle = C.shadow;
  rr(ctx, x, y + 1, w, h, 8);
  ctx.fillStyle = C.key;
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = C.label;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `34px ${font}`;
  ctx.fillText(ch, x + w / 2, y + r.h * 0.6);
}

function drawShift(ctx: Ctx2D, x: number, y: number, on: boolean, locked: boolean): void {
  ctx.beginPath();
  ctx.moveTo(x, y - 9);
  ctx.lineTo(x + 9, y + 1);
  ctx.lineTo(x + 4, y + 1);
  ctx.lineTo(x + 4, y + 8);
  ctx.lineTo(x - 4, y + 8);
  ctx.lineTo(x - 4, y + 1);
  ctx.lineTo(x - 9, y + 1);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = C.label;
  ctx.fillStyle = C.label;
  if (on) ctx.fill();
  else ctx.stroke();
  if (locked) ctx.fillRect(x - 5, y + 11, 10, 2); // bar under the arrow = Caps Lock
}

function drawBackspace(ctx: Ctx2D, x: number, y: number): void {
  ctx.strokeStyle = C.label;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.lineTo(x - 5, y - 8);
  ctx.lineTo(x + 11, y - 8);
  ctx.lineTo(x + 11, y + 8);
  ctx.lineTo(x - 5, y + 8);
  ctx.closePath();
  ctx.moveTo(x - 1, y - 4);
  ctx.lineTo(x + 7, y + 4);
  ctx.moveTo(x + 7, y - 4);
  ctx.lineTo(x - 1, y + 4);
  ctx.stroke();
}

export function rr(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

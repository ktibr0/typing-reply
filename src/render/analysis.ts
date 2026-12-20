import type { Lang } from '../i18n';
import { COPY } from '../i18n/scene-copy';
import { analysis, stageEnd } from '../timeline/scenes';
import { rr } from './keyboard';
import type { Ctx2D } from './types';

const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Slide the keyboard away to make room for an inline report under the voice bubble.
export function reportOpen(u: number) {
  const x = clamp(Math.min((u - 0.173) / 0.047, (1 - u) / 0.065));
  return x * x * (3 - 2 * x);
}

export function drawAnalysis(c: Ctx2D, lang: Lang, u: number, font: string, voiceBottom: number) {
  const l = COPY[lang];
  c.save();
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  if (u > analysis.hold && u <= 0.173) {
    // A long press opens a contextual action immediately below the selected message.
    c.fillStyle = '#248ceb20';
    rr(c, 9, voiceBottom - 45, 232, 46, 18);
    const k = clamp((u - analysis.hold) / 0.018);
    c.globalAlpha = k;
    c.translate(32, voiceBottom + 9 - 8 * (1 - k));
    c.shadowColor = '#1f385957';
    c.shadowBlur = 18;
    c.shadowOffsetY = 6;
    c.fillStyle = u >= analysis.select ? '#cce8ff' : '#fff';
    rr(c, 0, 0, 211, 52, 14);
    c.shadowColor = 'transparent';
    c.fillStyle = '#116fd0';
    for (let i = 0; i < 5; i++) {
      const h = [9, 17, 26, 13, 7][i];
      rr(c, 16 + 5 * i, 26 - h / 2, 3, h, 2);
    }
    c.font = '600 19px ' + font;
    c.fillStyle = '#12243c';
    c.fillText(l.analyze, 54, 27, 128);
    c.restore();
    return;
  }
  const open = reportOpen(u);
  if (!open) { c.restore(); return; }
  c.translate(10, voiceBottom + 6);
  c.fillStyle = '#ecf3fa';
  rr(c, 0, 0, 370, 322, 18);
  c.fillStyle = '#255e96';
  c.font = '600 12px ' + font;
  c.fillText(l.pretend.toUpperCase(), 15, 16, 330);
  c.fillStyle = '#12243c';
  c.font = 'bold 18px ' + font;
  c.fillText(l.analysing, 15, 39, 340);
  for (const [i, title] of l.stages.entries()) {
    const p = clamp(1 + (u - stageEnd(i)) / (analysis.stage * 0.9));
    const y = 67 + i * 27;
    c.fillStyle = p > 0 ? '#132941' : '#66788a';
    c.font = '500 15px ' + font;
    c.textAlign = 'left';
    c.fillText(title, 15, y, 282);
    c.textAlign = 'right';
    c.fillStyle = p === 1 ? '#087655' : '#2765a7';
    c.font = '600 14px ' + font;
    c.fillText(Math.floor(100 * p) + '%', 354, y);
    c.fillStyle = '#cfdeea';
    rr(c, 15, y + 9, 339, 4, 2);
    c.fillStyle = p === 1 ? '#16a277' : '#2c89e6';
    if (p) rr(c, 15, y + 9, p * 339, 4, 2);
  }
  if (u >= analysis.result) {
    c.globalAlpha *= clamp((u - analysis.result) / 0.026);
    c.textAlign = 'center';
    c.fillStyle = '#364f68';
    c.font = '600 14px ' + font;
    c.fillText(l.output, 185, 237, 335);
    c.fillStyle = '#bacdda';
    for (const y of [249, 290]) c.fillRect(15, y, 340, 1);
    c.fillStyle = '#092849';
    c.font = 'bold 30px ' + font;
    c.fillText(l.yes, 185, 271);
    c.fillStyle = '#086448';
    c.font = '600 15px ' + font;
    c.fillText(l.result, 185, 306, 340);
  }
  c.restore();
}

import { encodeMp4 } from './encode/encode';
import type { Sound } from './encode/effects';
import { loadFonts } from './fonts';
import { UI_STRINGS } from './i18n';
import type { Timeline } from './timeline';

const VIDEO = { width: 720, height: 720, fps: 30 } as const;

export async function makeVideo(timeline: Timeline, onProgress: (fraction: number) => void, signal: AbortSignal, volume: number, effect: Sound) {
  const illustration = timeline.stamp ? document.querySelector<HTMLImageElement>('#evolution') : null;
  await Promise.all([loadFonts(), illustration?.decode().catch(() => undefined)]);
  return encodeMp4(timeline, {
    ...VIDEO, watermark: UI_STRINGS[timeline.lang].heroTitle, onProgress, signal, volume, effect,
    illustration: illustration?.naturalWidth ? illustration : undefined,
  });
}

import { estimate, parseCalibration, record } from './estimate';
import { MINISTRY } from './i18n/ministry';
import type { Lang } from './i18n';
import type { Timeline } from './timeline';

type Storage = { get(key: string): string | null; set(key: string, value: string): void };
type Format = 'actual' | 'estimate';
const storageKey = (detailed: boolean) => 'ministry.export.v1.' + (detailed ? 'detailed' : 'regular');
const detailedScene = (tl: Timeline) => tl.mode === 'cat' || tl.mode === 'mittens';

export function formatExport(lang: Lang, format: Format, bytes: number, seconds: number) {
  const size = (bytes / 1_000_000).toLocaleString(lang, { maximumFractionDigits: 2 });
  const time = Math.max(0.1, seconds).toLocaleString(lang, { maximumFractionDigits: 1 });
  return MINISTRY[lang][format].replace('{size}', size).replace('{time}', time);
}

export function createForecast(storage: Storage, language: () => Lang, audible: () => boolean) {
  const regular = { history: parseCalibration(storage.get(storageKey(false))) };
  const detailed = { history: parseCalibration(storage.get(storageKey(true))) };

  function update(el: HTMLElement) {
    const duration = Number(el.dataset.duration);
    if (!duration) return;
    const rich = el.dataset.scene === 'detailed';
    const result = estimate(duration, audible(), (rich ? detailed : regular).history, rich);
    const lang = language();
    el.textContent = formatExport(lang, 'estimate', result.bytes, result.seconds);
    el.title = result.calibrated ? MINISTRY[lang].calibratedHint : MINISTRY[lang].estimatedHint;
  }

  function refresh() {
    document.querySelectorAll<HTMLElement>('.forecast').forEach(update);
  }

  return {
    refresh,
    display(el: HTMLElement, tl: Timeline) {
      el.dataset.duration = String(tl.duration);
      el.dataset.scene = detailedScene(tl) ? 'detailed' : 'regular';
      update(el);
    },
    completed(tl: Timeline, audio: boolean, bytes: number, seconds: number) {
      const rich = detailedScene(tl);
      const group = rich ? detailed : regular;
      const next = record(group.history, tl.duration, audio, bytes, seconds);
      if (!next) return;
      group.history = next;
      storage.set(storageKey(rich), JSON.stringify(next));
      refresh();
    },
  };
}

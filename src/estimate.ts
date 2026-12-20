import { AUDIO_CONFIG } from './encode/sound';

// Keep just two rates. Removing nominal AAC bytes lets a silent export inform a voiced one.
const AAC_BYTES_PER_SECOND = AUDIO_CONFIG.bitrate / 8;
export type Calibration = {
  videoBytesPerSecond: number;
  elapsedPerSecond: number;
};

function valid(value: Calibration) {
  return Number.isFinite(value.videoBytesPerSecond) && value.videoBytesPerSecond > 0
    && value.videoBytesPerSecond < 10_000_000 && Number.isFinite(value.elapsedPerSecond)
    && value.elapsedPerSecond > 0 && value.elapsedPerSecond < 120;
}

export function parseCalibration(raw: string | null): Calibration | undefined {
  if (!raw) return;
  try {
    const { videoBytesPerSecond, elapsedPerSecond } = JSON.parse(raw);
    const rates = { videoBytesPerSecond, elapsedPerSecond };
    if (valid(rates)) return rates;
  } catch { /* Corrupt or unavailable storage starts a new calibration. */ }
}

export function record(history: Calibration | undefined, duration: number, audio: boolean, bytes: number, elapsedSeconds: number) {
  if (!Number.isFinite(duration) || duration <= 0) return;
  const sample = {
    videoBytesPerSecond: bytes / duration - (audio ? AAC_BYTES_PER_SECOND : 0),
    elapsedPerSecond: elapsedSeconds / duration,
  };
  if (!valid(sample)) return;
  if (!history) return sample;
  // Weight recent results, damping the effect of unusually still or busy scenes.
  return {
    videoBytesPerSecond: (2 * history.videoBytesPerSecond + sample.videoBytesPerSecond) / 3,
    elapsedPerSecond: (2 * history.elapsedPerSecond + sample.elapsedPerSecond) / 3,
  };
}

export function estimate(duration: number, audio: boolean, history?: Calibration, detailed = false) {
  // Starting rates from sample 720p square exports, including more moving texture on paws and mittens.
  const video = history?.videoBytesPerSecond ?? (detailed ? 90_000 : 43_000);
  return {
    bytes: Math.round(duration * (video + (audio ? AAC_BYTES_PER_SECOND : 0))),
    seconds: duration * (history?.elapsedPerSecond ?? 0.36),
    calibrated: !!history,
  };
}

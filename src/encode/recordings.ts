import type { Timeline } from '../timeline';
import { clipIds, selectedSound, type ClipId, type Clips, type Sound } from './effects';
import { mixSound, SAMPLE_RATE } from './sound';

// Decoding at the mixer rate keeps MP4 and preview identical even on 44.1 kHz devices.
let decoder: OfflineAudioContext | undefined;
const cache = new Map<ClipId, Promise<Float32Array>>();

async function decode(id: ClipId) {
  const response = await fetch(import.meta.env.BASE_URL + 'sounds/' + id + '.mp3');
  if (!response.ok) throw new Error('Audio: ' + id + ' (' + response.status + ')');
  decoder ??= new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
  return buffer.getChannelData(0);
}

function recording(id: ClipId) {
  const existing = cache.get(id);
  if (existing) return existing;
  const pending = decode(id).catch(error => {
    cache.delete(id); // a temporary network failure must not poison subsequent takes
    throw error;
  });
  cache.set(id, pending);
  return pending;
}

export async function soundtrack(timeline: Timeline, volume: number, sound: Sound, signal?: AbortSignal) {
  const clips: Clips = {};
  const ids = clipIds(selectedSound(timeline.mode, sound), timeline.stamp, sound === 'auto' ? timeline.gestures : []);
  if (sound === 'auto' && timeline.scenes.some(s => s.kind === 'charge') && !ids.includes('clock')) ids.push('clock');
  await Promise.all(ids.map(async id => { clips[id] = await recording(id); }));
  signal?.throwIfAborted();
  return mixSound(timeline, volume, sound, clips);
}

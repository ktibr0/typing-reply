import { sceneSounds } from './scenes';
import { beats } from '../timeline/gestures';
import { gestureClip, selectedSound, type ClipId, type Clips, type Sound } from './effects';
import { END_CARD, STAMP_TIME, type Timeline } from '../timeline';
import { createRng } from '../timeline/prng';
import { PAD_ORDER } from '../keyboard/keypad';

export const SAMPLE_RATE = 48_000;
export const AUDIO_CONFIG = { codec: 'mp4a.40.2', sampleRate: SAMPLE_RATE, numberOfChannels: 1, bitrate: 96_000 };

const KEYS = ['keys', 'key2', 'key3'] as const;
const BEDS = { wind: 0.63, street: 0.78, tv: 0.32 } as const;

export function mixSound(timeline: Timeline, volume: number, sound: Sound = 'auto', clips: Clips = {}): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.ceil(timeline.duration * SAMPLE_RATE));
  volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  if (!volume) return samples;
  const effect = selectedSound(timeline.mode, sound);
  const end = timeline.duration - (timeline.stamp ? END_CARD : 0);
  const random = createRng(timeline.seed);

  // All times are on the final, rescaled timeline. Fade truncated sounds before the end card.
  function play(id: ClipId, at: number, gain = 1, rate = 1, until = Infinity) {
    const clip = clips[id];
    if (!clip?.length) return;
    const start = Math.round(at * SAMPLE_RATE);
    const stop = id === 'stamp' ? samples.length : Math.round(end * SAMPLE_RATE);
    const count = Math.min(stop - start, Math.round(until * SAMPLE_RATE) - start, Math.floor(clip.length / rate));
    for (let i = 0; i < count; i++) {
      const cursor = i * rate;
      const pos = Math.floor(cursor);
      const value = clip[pos] + ((clip[pos + 1] ?? clip[pos]) - clip[pos]) * (cursor - pos);
      samples[start + i] += value * gain * Math.min(1, (count - i) / 720);
    }
  }

  function ambience(id: 'wind' | 'street' | 'tv' | 'purr', gain: number) {
    const clip = clips[id];
    if (!clip?.length) return;
    const overlap = Math.min(0.14, clip.length / SAMPLE_RATE / 3);
    const stride = clip.length / SAMPLE_RATE - overlap;
    for (let at = 0; at < end; at += stride) play(id, at, gain);
  }

  // Different intervals prevent every breath, bark or meow landing on the same beat.
  function repeat(id: ClipId, gain: number, minGap: number, spread: number) {
    for (let at = 0.12; at < end - 0.35; at += minGap + random() * spread) {
      play(id, at, gain * (0.9 + random() * 0.1), 0.97 + random() * 0.06);
    }
  }

  const gestures = sound === 'auto' ? timeline.gestures : [];
  switch (effect) {
    case 'clock':
      for (let t = 0.25; t < end; t++) play('clock', t, 0.52, t % 2 < 1 ? 1 : 0.9);
      for (let t = 20; t < end; t += 20) play('chimes', t, 0.64);
      break;
    case 'chimes':
      for (let t = 0.15; t < end; t += 20) play('chimes', t, 0.68);
      break;
    case 'cat':
      ambience('purr', 0.68);
      for (let n = 0, t = 0.32; t < end - 0.55; n++, t += 4.5 + 2.4 * random()) {
        play(n % 2 ? 'chirp' : 'cat', t, 1.24);
      }
      break;
    case 'street': case 'wind': case 'tv': ambience(effect, BEDS[effect]); break;
    case 'drill': repeat(effect, 0.88, 4.2, 1.1); break;
    case 'rustle':
      if (!gestures.some(g => g.kind === 'rub')) repeat(effect, 1.15, 1.85, 1.4);
      break;
    case 'spoon':
      for (let t = 0.18; t < end; t += 4 + random() * 2) {
        for (let n = 0; n < 6; n++) play('spoon', t + n * 0.223 + random() * 0.04, 0.42, 0.91 + random() * 0.15);
      }
      break;
    case 'tea': repeat(effect, 1.35, 5, 3); break;
    case 'knuckles': repeat(effect, 1.25, 4, 3); break;
    case 'sniff': case 'sigh': case 'chair': case 'cough': case 'dog':
      repeat(effect, 1, 5, 3);
      break;
  }

  for (const { kind, t0, t1 } of gestures) {
    // Let the drill die down under the rag. The normal key track is mixed afterwards.
    if (kind === 'wipe') {
      for (let i = Math.floor(t0 * SAMPLE_RATE); i < t1 * SAMPLE_RATE; i++) {
        const t = i / SAMPLE_RATE;
        samples[i] *= 1 - 0.92 * Math.min(1, Math.max(0, Math.min(t - t0, t1 - t)) * 8);
      }
    }
    const id = gestureClip[kind];
    beats[kind].forEach((beat, n) => {
      const at = t0 + (t1 - t0) * beat;
      if (id === 'rustle') play(id, at, 1.3, kind === 'forget' ? 1.45 : 1, t1);
      else if (id === 'key2') play(id, at, 0.88, n === 2 ? 0.72 : 0.86, t1);
      else {
        // Combine the dry click with just the attack of a recorded desk thump.
        play(id, at, 0.9, n ? 0.53 : 0.69, t1);
        play('stamp', at, kind === 'finish' ? 1.15 : 0.88, n ? 0.83 : 1.17, Math.min(t1, at + 0.12));
      }
    });
  }

  // Device alerts and telephone tones are electronic. Physical actions use local recordings.
  function tone(at: number, hz: number, seconds: number, level: number) {
    const start = Math.round(at * SAMPLE_RATE);
    const length = seconds * SAMPLE_RATE;
    for (let i = 0; i < length && start + i < samples.length; i++) {
      const envelope = Math.min(1, i / 120, (length - i) / 420);
      samples[start + i] += level * envelope * Math.sin(2 * Math.PI * hz * i / SAMPLE_RATE);
    }
  }

  for (const event of timeline.events) {
    if (event.type === 'press') {
      const key = event.key === 'backspace' ? 'key3' : KEYS[Math.floor(random() * 3)]!;
      if (event.drop && sound === 'auto') {
        play('key2', event.t, 0.45, 1.45);
        tone(event.t, 643, 0.035, 0.042);
        tone(event.t + 0.022, 962, 0.039, 0.033);
      } else play(key, event.t, effect === 'keys' ? 0.64 : 0.32, 0.94 + random() * 0.12);
      if (effect === 't9') {
        const position = event.kb.page === 'keypad' ? PAD_ORDER.indexOf(event.key.slice(2)) : -1;
        const code = position < 0 ? event.key.charCodeAt(event.key.length - 1) : position;
        const row = position < 0 ? code % 4 : Math.floor(code / 3);
        tone(event.t, [697, 770, 852, 941][row]!, 0.066, 0.067);
        tone(event.t, [1209, 1336, 1477][code % 3]!, 0.066, 0.067);
      }
    } else if (event.type === 'send') {
      tone(event.t, 740, 0.082, 0.06);
      tone(event.t + 0.075, 1110, 0.11, 0.05);
    }
  }
  if (sound === 'auto') {
    // Even an animated character must fall quiet while recording silence or losing power.
    for (const scene of timeline.scenes) {
      if (scene.kind !== 'battery' && scene.kind !== 'record') continue;
      const start = Math.round(scene.t0 * SAMPLE_RATE);
      for (let i = start; i < samples.length; i++) samples[i] *= Math.max(0, 1 - (i - start) / 720);
    }
    sceneSounds(timeline, play, tone);
  }
  if (timeline.stamp) play('stamp', end + STAMP_TIME, 1.2);
  for (let i = 0; i < samples.length; i++) samples[i] = volume * Math.tanh(samples[i]);
  return samples;
}

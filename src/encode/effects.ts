import type { Gesture, Mode } from '../timeline';

export const SOUNDS = ['auto','keys','cat','drill','clock','chimes','sniff','sigh','cough','knuckles','tea','chair','spoon','dog','tv','wind','rustle','street','t9'] as const;
export type Sound = typeof SOUNDS[number];

export type Effect = Exclude<Sound, 'auto'>;
export type ClipId = Exclude<Effect, 't9'> | 'key2' | 'key3' | 'stamp' | 'purr' | 'chirp';
export type Clips = Partial<Record<ClipId, Float32Array>>;

export function defaultSound(mode: Mode): Effect {
  const defaults: Partial<Record<Mode, Effect>> = {
    grandpa: 'clock', cat: 'cat', worker: 'drill', dad: 'cough', secretary: 'keys',
    boss: 'knuckles', programmer: 't9', mittens: 'rustle', t9: 't9', duel: 'chair',
    party: 'sigh', breaks: 'tea',
  };
  return defaults[mode] ?? 'keys';
}


export function selectedSound(mode: Mode, sound: Sound): Effect {
  return sound === 'auto' ? defaultSound(mode) : sound;
}

export const gestureClip: Record<Gesture['kind'], ClipId> = {
  clash: 'key3', block: 'key3', finish: 'key3', tap: 'key2', wipe: 'rustle', rub: 'rustle', forget: 'rustle',
};

export function clipIds(effect: Effect, stamp: boolean, gestures: Gesture[] = []): ClipId[] {
  const ids: ClipId[] = ['keys', 'key2', 'key3'];
  if (stamp || gestures.some(g => gestureClip[g.kind] === 'key3')) ids.push('stamp');
  if (effect !== 'keys' && effect !== 't9') ids.push(effect);
  if (effect === 'cat') ids.push('purr', 'chirp');
  if (effect === 'clock') ids.push('chimes');
  for (const { kind } of gestures) {
    if (!ids.includes(gestureClip[kind])) ids.push(gestureClip[kind]);
  }
  return ids;
}

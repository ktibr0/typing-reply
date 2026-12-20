import type { Break, Gesture, Mode, TimelineEvent } from './types';

// Normalised contact times shared by animation and recorded Foley.
export const beats = {
  clash: [0.36, 0.66], block: [0.42, 0.73], finish: [0.34, 0.68],
  tap: [0.31, 0.49, 0.7], rub: [0.2], wipe: [0.23], forget: [0.36],
} as const;
const seconds = { clash: 1.28, block: 1.44, finish: 1.62, forget: 3.2, wipe: 2.2, rub: 1.85, tap: 1.4 };

interface Cue {
  kind: Gesture['kind'];
  before: number;
  letter?: string;
}

export function planGestures(mode: Mode, events: TimelineEvent[], standard: boolean) {
  const cues: Cue[] = [];
  const inserts: number[] = [];
  const deletes: number[] = [];
  events.forEach((e, i) => {
    if (e.type !== 'press') return;
    if (e.effect.kind === 'insert') inserts.push(i);
    if (e.effect.kind === 'delete') deletes.push(i);
  });
  const send = events.findIndex(e => e.type === 'send');
  const middle = inserts[Math.floor(inserts.length / 2)] ?? 0;
  if (inserts.length) {
    switch (mode) {
      case 'grandpa': {
        const before = inserts.find(i => {
          const e = events[i];
          return i >= middle && e.type === 'press' && e.effect.kind === 'insert' && /\p{L}/u.test(e.effect.text);
        }) ?? middle;
        const e = events[before];
        if (e.type === 'press' && e.effect.kind === 'insert') {
          cues.push({ kind: 'forget', before, letter: e.effect.text });
        }
        break;
      }
      case 'duel':
        // Authored scripts keep their own edits. Only the standard scenario stages two deletions.
        cues.push({ kind: 'clash', before: standard ? deletes[0] ?? 0 : inserts[Math.floor(inserts.length / 4)]! });
        cues.push({ kind: 'block', before: standard ? deletes.at(-1) ?? middle : middle });
        if (send >= 0) cues.push({ kind: 'finish', before: send });
        break;
      case 'boss': cues.push({ kind: 'tap', before: middle }); break;
      case 'drafts': cues.push({ kind: 'tap', before: deletes[0] ?? middle }); break;
      case 'worker': cues.push({ kind: 'wipe', before: middle }); break;
      case 'mittens': cues.push({ kind: 'rub', before: 0 }); break;
    }
  }
  return { cues, extra: cues.reduce((s, c) => s + seconds[c.kind], 0) };
}

// Reserve actual pauses between key events. A long voice note stretches the typing,
// while short clips retain enough frames for an impact even with a long reply.
export function fitAction(plan: ReturnType<typeof planGestures>, events: TimelineEvent[], breaks: Break[],
  typing: number, available: number): Gesture[] {
  const { cues, extra } = plan;
  const gestures: Gesture[] = [];
  const ratio = available / (typing + extra);
  const motion = extra && ratio < 1 ? Math.max(ratio, Math.min(1, available * 0.52 / extra)) : Math.min(1.25, ratio);
  const speed = Math.abs(ratio - 1) < 1e-12 ? 1 : (available - motion * extra) / typing;
  let delay = 0;
  events.forEach((event, index) => {
    event.t *= speed;
    while (cues[gestures.length]?.before === index) {
      const { kind, letter } = cues[gestures.length]!;
      const t0 = event.t + delay;
      delay += seconds[kind] * motion;
      gestures.push({ kind, t0, t1: event.t + delay, letter });
    }
    event.t += delay;
  });
  for (const b of breaks) {
    b.t0 *= speed;
    b.t1 *= speed;
  }
  return gestures;
}

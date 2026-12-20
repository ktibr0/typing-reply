import type { Timeline } from '../timeline';
import { analysis, charged, listenTap, reboot, recordStart, restartTap, stageEnd } from '../timeline/scenes';
import type { ClipId } from './effects';

type Play = (id: ClipId, at: number, gain?: number, rate?: number, until?: number) => void;
type Tone = (at: number, hz: number, seconds: number, level: number) => void;

export function sceneSounds(tl: Timeline, play: Play, tone: Tone) {
  for (const { kind, t0, t1 } of tl.scenes) {
    const at = (u: number) => t0 + u * (t1 - t0);
    const ping = (u: number, hz: number, gain = 0.045) => {
      const t = at(u);
      tone(t, hz, Math.min(0.095, (t1 - t) * 0.2), gain);
      tone(t, hz * 1.5, Math.min(0.06, (t1 - t) * 0.12), gain * 0.35);
    };
    switch (kind) {
      case 'charge':
        play('key3', at(charged), 0.91, 0.66, t1);
        ping(charged, 660);
        ping(charged + 0.015, 990);
        for (let t = at(0.17), n = 0; t < at(0.88); t += 0.62, n++) {
          play('clock', t, 0.49, n % 2 ? 0.93 : 1.1, t1);
        }
        break;
      case 'battery':
        ping(0.01, 554);
        ping(0.063, 415);
        ping(0.117, 277);
        break;
      case 'update':
        ping(0, 740);
        play('keys', at(restartTap), 0.75, 1, t1);
        ping(reboot + 0.055, 370);
        ping(reboot + 0.073, 554);
        break;
      case 'compress':
        play('keys', at(analysis.hold), 0.6, 0.86, t1);
        play('key2', at(analysis.select), 0.63, 1, t1);
        for (let i = 0; i < 6; i++) play('key3', at(stageEnd(i)), 0.39, 1 + i * 0.07, t1);
        ping(analysis.result, 831);
        ping(analysis.result + 0.012, 1109);
        break;
      case 'listen':
        play('keys', at(listenTap), 0.68, 0.92, t1);
        ping(listenTap + 0.60, 988);
        break;
      case 'record':
        ping(recordStart, 520);
        ping(recordStart + 0.012, 780);
        break;
      case 'drop': case 'wipe':
        // Water contacts are keyed to the actual insertions. The wipe uses the gesture track.
        break;
    }
  }
}

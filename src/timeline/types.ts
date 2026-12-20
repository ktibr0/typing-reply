import type { Scene } from './scenes';
import type { Lang } from '../i18n';
import type { KeyboardState, Press } from '../keyboard/sim';
import type { KeyId } from '../keyboard/layout';
import type { PresetId, Step } from './presets';

export const MODES = ['normal', 'grandpa', 'party', 'cat', 'dad', 'secretary', 'boss', 'programmer',
  'mittens', 'worker', 't9', 'duel', 'typos', 'manicure', 'breaks', 'drafts'] as const;
export type Mode = (typeof MODES)[number];

/** A pause where the right hand leaves the phone: a sip of coffee or a smoke. */
export interface Break {
  kind: 'coffee' | 'smoke';
  /** Start and end of the break, s. Nothing is typed in between. */
  t0: number;
  t1: number;
}

/**
 * `t` is seconds from the start of the video. Pauses are just gaps between events.
 * - press: a key press (with its effect on the text);
 * - hover: the finger hovers over a key without pressing (grandpa looking for a letter);
 * - send: the send button is pressed.
 */
export type TimelineEvent =
  | ({ t: number; type: 'press'; drop?: boolean } & Press)
  | { t: number; type: 'hover'; key: KeyId; kb: KeyboardState }
  | { t: number; type: 'send'; kb: KeyboardState };

export interface Gesture {
  kind: 'forget' | 'clash' | 'block' | 'finish' | 'wipe' | 'rub' | 'tap';
  t0: number;
  t1: number;
  letter?: string;
}

export interface Timeline {
  scenes: Scene[];
  gestures: Gesture[];
  stamp: boolean;
  seed: number;
  events: TimelineEvent[];
  /** Total video duration, s. */
  duration: number;
  mode: Mode;
  /** Breaks (only in the `breaks` mode). */
  breaks: Break[];
  /** UI language of the phone in the video. */
  lang: Lang;
  /** Length of the voice message being answered (drawn in the chat). */
  voiceSeconds: number;
}

export type Sanction = 'natural' | 'match' | 'repeat' | 'severe' | 'mercy' | 'ok';

export interface TimelineOptions {
  stamp?: boolean;
  steps?: Step[];
  text: string;
  mode: Mode;
  seed: number;
  lang: Lang;
  /** Without a sanction the voice duration is the legacy minimum. */
  voiceSeconds?: number;
  sanction?: Sanction;
  /** Maximum video length, s. */
  maxDuration?: number;
  /** A ready-made reply: the script is fixed and `text` is ignored (see presets.ts). */
  preset?: PresetId;
}

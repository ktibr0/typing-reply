import { sceneSeconds, terminal, type Scene, type SceneStep } from './scenes';
import { planGestures, fitAction } from './gestures';
import { charKey, KEYPAD_ROWS, letterRows, pageChars } from '../keyboard/layout';
import { keypadGroups, KeypadSim } from '../keyboard/keypad';
import { KeyboardSim, type Press } from '../keyboard/sim';
import { splitGraphemes } from './graphemes';
import { presetScript, stagesScript, stylePreset, type ScriptPresetId, type Step } from './presets';
import { createRng, range } from './prng';
import { MAX_CHARS } from './limits';
import type { Break, Mode, Timeline, TimelineEvent, TimelineOptions } from './types';

/** Delay before the first key press, s. */
export const LEAD_IN = 0.8;
/**
 * How long the video lasts after sending, s: ~1.4 s to read the sent message
 * plus the end card (END_CARD) with the site link.
 */
export const TAIL = 2.6;
/** Duration of the ministry end card, s (part of TAIL). */
export const END_CARD = 1.2;
export const DEFAULT_MAX_DURATION = 60;

type Span = [number, number];

interface Profile {
  /** Pause after a letter key. */
  key: Span;
  /** Extra pause after a space or punctuation. */
  word: Span;
  /** Pause after a modifier key (shift, 123, 🌐). */
  switch: Span;
  /** Probability of a typo on a letter. */
  typo: number;
  /** Probability of “hunting” for a letter by hovering over others first. */
  hover: number;
  /** Probability of erasing everything and retyping before sending. */
  eraseAll: number;
}

const PROFILES: Record<Mode, Profile> = {
  cat: { key: [0.09, 0.3], word: [0.3, 0.9], switch: [0.2, 0.4], typo: 0.17, hover: 0.14, eraseAll: 0 },
  dad: { key: [0.23, 0.45], word: [0.2, 0.5], switch: [0.3, 0.6], typo: 0.08, hover: 0.1, eraseAll: 0 },
  secretary: { key: [0.035, 0.075], word: [0.015, 0.06], switch: [0.055, 0.1], typo: 0, hover: 0, eraseAll: 0 },
  boss: { key: [0.25, 0.47], word: [0.4, 0.73], switch: [0.4, 0.57], typo: 0, hover: 0, eraseAll: 0 },
  programmer: { key: [0.055, 0.12], word: [0.05, 0.12], switch: [0.09, 0.15], typo: 0, hover: 0, eraseAll: 0 },
  mittens: { key: [0.27, 0.54], word: [0.28, 0.7], switch: [0.3, 0.5], typo: 0.16, hover: 0.22, eraseAll: 0 },
  worker: { key: [0.14, 0.35], word: [0.15, 0.4], switch: [0.15, 0.3], typo: 0.1, hover: 0.05, eraseAll: 0 },
  t9: { key: [0.22, 0.35], word: [0.13, 0.4], switch: [0.13, 0.25], typo: 0, hover: 0, eraseAll: 0 },
  duel: { key: [0.1, 0.18], word: [0.08, 0.2], switch: [0.13, 0.24], typo: 0, hover: 0, eraseAll: 0 },
  normal: { key: [0.09, 0.2], word: [0.05, 0.3], switch: [0.1, 0.25], typo: 0, hover: 0, eraseAll: 0 },
  grandpa: { key: [0.45, 1], word: [0.6, 1.45], switch: [0.6, 1.4], typo: 0, hover: 0.55, eraseAll: 0 },
  party: { key: [0.22, 0.48], word: [0.4, 0.85], switch: [0.3, 0.55], typo: 0.20, hover: 0.34, eraseAll: 0 },
  typos: { key: [0.07, 0.15], word: [0.03, 0.2], switch: [0.08, 0.18], typo: 0.12, hover: 0, eraseAll: 0.3 },
  // Long nails: a bit slower and careful, but now and then a nail catches the neighbouring key.
  manicure: { key: [0.12, 0.26], word: [0.08, 0.35], switch: [0.14, 0.3], typo: 0.05, hover: 0, eraseAll: 0 },
  // Types like normal, but keeps stepping away for coffee or a smoke (see planBreaks).
  breaks: { key: [0.09, 0.2], word: [0.05, 0.3], switch: [0.1, 0.25], typo: 0, hover: 0, eraseAll: 0 },
  // Types and erases a couple of drafts first (see DRAFTS), then the actual reply.
  drafts: { key: [0.09, 0.2], word: [0.05, 0.3], switch: [0.1, 0.25], typo: 0, hover: 0, eraseAll: 0 },
};

/** Break length, s: enough to leave, take a sip / a drag and come back. */
const BREAK_LEN: Record<Break['kind'], Span> = { coffee: [4.6, 5.4], smoke: [5.4, 6.4] };

/**
 * After how many typed graphemes to take a break: 1 break for short replies, up to 3 for long ones,
 * spread evenly and snapped to the nearest word boundary (people pause between words).
 */
function planBreaks(graphemes: string[]): number[] {
  const n = graphemes.length;
  const count = n < 20 ? 1 : n < 70 ? 2 : 3;
  const spaces = graphemes.flatMap((g, i) => (g === ' ' ? [i + 1] : []));
  const at = new Set<number>();
  for (let k = 1; k <= count; k++) {
    const ideal = Math.round((n * k) / (count + 1));
    const snapped = spaces.reduce((best, p) => (Math.abs(p - ideal) < Math.abs(best - ideal) ? p : best), Infinity);
    at.add(Math.abs(snapped - ideal) <= 8 ? snapped : Math.min(n, Math.max(1, ideal)));
  }
  return [...at];
}

const WORD_BREAK = /[\s.,!?;:—-]/;

// Keep time for the send animation and the end card even for a one-second voice note.
export const SHORTEST_REPLY = 4;
export function requestedDuration({ sanction, voiceSeconds }: Pick<TimelineOptions, 'sanction' | 'voiceSeconds'>) {
  if (sanction === 'mercy') return 15;
  if (!voiceSeconds || !sanction || sanction === 'natural' || sanction === 'ok') return undefined;
  return voiceSeconds * { match: 1, repeat: 1.5, severe: 2 }[sanction];
}

const APPROVED = { ru: 'Согласовано', en: 'Approved', es: 'Aprobado', fr: 'Approuvé' };

function characterScript(mode: Mode, lang: TimelineOptions['lang'], text: string): Step[] | null {
  if (mode === 'programmer' || mode === 'duel') {
    const wrong = mode === 'programmer' ? (lang === 'ru' ? 'ghbdtn' : 'руддщ')
      : { ru: 'Нет!', en: 'No!', es: '¡No!', fr: 'Non !' }[lang];
    if (mode === 'duel' && text) {
      // The eraser gets one more letter. The writer immediately puts it back.
      const letters = splitGraphemes(text);
      let cut = Math.ceil(letters.length / 2);
      while (cut < letters.length && letters[cut - 1] === ' ') cut++;
      return [
        { do: 'type', text: wrong }, { do: 'think', s: [0.24, 0.36] }, { do: 'eraseAll' },
        { do: 'type', text: letters.slice(0, cut).join('') },
        { do: 'erase', text: letters[cut - 1]! }, { do: 'think', s: [0.23, 0.33] },
        { do: 'type', text: letters.slice(cut - 1).join('') }, { do: 'send' },
      ];
    }
    return [
      { do: 'type', text: wrong }, { do: 'think', s: [0.45, 0.85] }, { do: 'eraseAll' },
      { do: 'type', text }, { do: 'send' },
    ];
  }
  return null;
}

export function generateTimeline(opts: TimelineOptions): Timeline {
  const { seed, lang, maxDuration = DEFAULT_MAX_DURATION } = opts;
  if (opts.sanction === 'ok') {
    return generateTimeline({ ...opts, text: lang === 'ru' ? 'Ок' : 'OK', mode: 'normal', preset: undefined, sanction: 'natural' });
  }
  // A style preset is just a fixed text in a given mode (with a tweaked typo rate).
  const style = opts.preset && stylePreset(opts.preset);
  const mode = style ? style.mode : opts.mode;
  const text = style ? style.text[lang] : opts.text || (mode === 'boss' ? APPROVED[lang] : '');
  const rng = createRng(seed);
  const profile = style?.typo !== undefined ? { ...PROFILES[mode], typo: style.typo } : PROFILES[mode];
  const events: TimelineEvent[] = [];
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!;
  const clean = (s: string) => splitGraphemes(s.replace(/\s+/g, ' ').trim());
  const graphemes = clean(text).slice(0, MAX_CHARS[mode]);
  /**
   * Scripted replies (rng only in these cases: other modes stay as they were): a ready-made preset,
   * or “second thoughts” — drafts typed and erased before the user’s own reply.
   */
  const script = opts.steps ?? (opts.preset && !style
    ? presetScript(opts.preset as ScriptPresetId, lang, pick)
    : mode === 'drafts'
      ? stagesScript(lang, pick, graphemes.join(''))
      : characterScript(mode, lang, graphemes.join('')));
  const staged = script?.some(st => st.do === 'scene');
  const scenes: Scene[] = [];
  const stepText = (value: string) => opts.steps || staged ? splitGraphemes(value.replace(/[\r\n\t]/g, ' ')) : clean(value);
  const scriptText = (script ?? []).flatMap((st) => (st.do === 'type' ? stepText(st.text) : []));
  const sim = mode === 't9' ? new KeypadSim(lang)
    : new KeyboardSim(KeyboardSim.langsFor(script ? scriptText : graphemes, lang));

  let t = LEAD_IN;
  const breaks: Break[] = [];
  const breakAt = mode === 'breaks' && !staged ? planBreaks(script ? scriptText : graphemes) : [];
  let typed = 0;
  /** Alternates coffee and smoke, starting with a random one (rng only in this mode: other modes stay as they were). */
  let nextKind: Break['kind'] = breakAt.length && rng() < 0.5 ? 'coffee' : 'smoke';
  const takeBreak = () => {
    t += range(rng, 0.25, 0.5);
    const t0 = t;
    t += range(rng, ...BREAK_LEN[nextKind]);
    breaks.push({ kind: nextKind, t0, t1: t });
    nextKind = nextKind === 'coffee' ? 'smoke' : 'coffee';
    t += range(rng, 0.3, 0.5);
  };

  const emit = (p: Press, quick = false) => {
    if (p.kb.page === 'keypad' && p.effect.kind === 'insert') {
      const prev = events.at(-1);
      if (prev?.type === 'press' && prev.key === p.key) {
        // Let the phone commit the last letter before starting another on that key.
        t = Math.max(t, prev.t + 0.69);
      }
    }
    events.push({ t, type: 'press', ...p });
    if (quick) {
      t += p.kb.page === 'keypad' ? range(rng, 0.17, 0.21) : range(rng, 0.08, 0.14);
    } else if (p.effect.kind === 'insert' || p.effect.kind === 'replace') {
      t += range(rng, ...profile.key);
      if (WORD_BREAK.test(p.effect.text)) t += range(rng, ...profile.word);
    } else if (p.effect.kind === 'delete') {
      t += range(rng, 0.1, 0.18);
    } else {
      t += range(rng, ...profile.switch);
    }
  };

  let firstMiss = !script && ['party', 'cat', 'mittens'].includes(mode);
  const emitAll = (presses: Press[]) => {
    presses.forEach((p, i) => {
      if (p.key.startsWith('c:') && (firstMiss || rng() < profile.hover)) searchFor(p);
      const next = presses[i + 1];
      emit(p, next?.effect.kind === 'replace' || (p.key === 'shift' && next?.key === 'shift'));
    });
  };

  /** Hover over random keys before finding the right one. */
  const searchFor = (p: Press) => {
    const candidates = [...pageChars(p.kb.lang, p.kb.page)];
    const n = 1 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      events.push({ t, type: 'hover', key: charKey(pick(candidates)), kb: p.kb });
      t += range(rng, 0.3, 0.7);
    }
  };

  /** Types the whole text; with typos if `withTypos` is set and the mode allows them. */
  const typeText = (withTypos: boolean, graphemes: string[]) => {
    let noTyposUntil = withTypos ? -1 : Infinity;
    let i = 0;
    while (i < graphemes.length) {
      const presses = sim.type(graphemes[i]!, graphemes[i + 1]);
      const last = presses[presses.length - 1]!;
      const typo = i > noTyposUntil && (firstMiss || rng() < profile.typo) && makeTypo(last, pick);
      emitAll(presses);
      if (typo) firstMiss = false;
      if (!typo) {
        i++;
        if (breakAt.includes(typed + i) && breaks.length < breakAt.length) takeBreak();
        continue;
      }
      // Type 0–3 more graphemes, notice, erase, retype without typos.
      const extra = Math.min(Math.floor(rng() * 4), graphemes.length - 1 - i);
      for (let j = 1; j <= extra; j++) emitAll(sim.type(graphemes[i + j]!, graphemes[i + j + 1]));
      t += range(rng, 0.3, 0.8);
      for (let j = 0; j <= extra; j++) emit(sim.backspace());
      t += range(rng, 0.1, 0.3);
      noTyposUntil = i + extra;
    }
  };

  /** Hold backspace until `count` graphemes are gone: slow at first, then faster (key repeat). */
  const holdBackspace = (count: number) => {
    for (let i = 0; i < count; i++) {
      events.push({ t, type: 'press', ...sim.backspace() });
      t += Math.max(0.04, 0.14 - i * 0.02);
    }
  };

  const send = () => {
    t += range(rng, 0.2, 0.5);
    events.push({ t, type: 'send', kb: { ...sim.state } });
  };

  if (script) {
    /** Graphemes currently in the field. */
    let shown = 0;
    const perform = (kind: SceneStep['kind']) => {
      const t0 = t;
      if (kind === 'wet') {
        // A bead of water crosses adjacent keys. It has its own path, independent of the hands.
        t += 1.15;
        // Water touches each button just once, so it only enters the first letter.
        const trail = mode === 't9'
          ? [2, 5, 4, 7, 8].map(n => keypadGroups(sim.state.lang)[n]![0]!.toLowerCase())
          : letterRows(sim.state.lang)[1]!.slice(2, 7);
        for (const key of trail) {
          for (const press of sim.type(key)) {
            events.push({ t, type: 'press', ...press, drop: true });
            t += 0.34;
          }
          shown++;
        }
        t += 0.45;
        scenes.push({ kind: 'drop', t0, t1: t }, { kind: 'wipe', t0: t, t1: t + 2.45 });
        t += 2.45;
        holdBackspace(shown);
        shown = 0;
      } else {
        t += sceneSeconds[kind];
        scenes.push({ kind, t0, t1: t });
      }
    };
    for (const st of script) {
      switch (st.do) {
        case 'scene':
          perform(st.kind);
          break;
        case 'type': {
          const g = stepText(st.text);
          typeText(!!opts.steps && profile.typo > 0, g);
          typed += g.length;
          shown += g.length;
          break;
        }
        case 'erase': {
          // Deliberately, one key at a time.
          const n = Math.min(stepText(st.text).length, shown);
          for (let i = 0; i < n; i++) {
            events.push({ t, type: 'press', ...sim.backspace() });
            t += range(rng, 0.12, 0.22);
          }
          shown -= n;
          break;
        }
        case 'eraseAll':
          holdBackspace(shown);
          shown = 0;
          break;
        case 'think':
          t += range(rng, ...st.s);
          break;
        case 'wander': {
          // One thumb drifts from key to key on its half of the keyboard, never quite pressing,
          // and now and then the other thumb takes over.
          const end = t + st.s;
          const rows = mode === 't9' ? KEYPAD_ROWS.map(row => [...row]) : letterRows(sim.state.lang);
          const halves = [0, 1].map((h) =>
            rows.flatMap((row) => row.filter((_, i) => (i < row.length / 2 ? 0 : 1) === h)),
          );
          let side = rng() < 0.5 ? 0 : 1;
          while (t < end) {
            if (rng() < 0.2) side = 1 - side;
            events.push({ t, type: 'hover', key: charKey(pick(halves[side]!)), kb: { ...sim.state } });
            t = Math.min(end, t + range(rng, 0.5, 0.9));
          }
          break;
        }
        case 'send':
          send();
          break;
      }
    }
  } else {
    if (mode === 'dad' && graphemes.length) {
      // One very broad finger catches a whole cluster before the correction.
      const cluster = lang === 'ru' ? 'ыва' : 'sdf';
      for (const letter of cluster) {
        for (const press of sim.type(letter)) emit(press, true);
      }
      t += 0.65;
      holdBackspace(3);
    }
    typeText(profile.typo > 0, graphemes);

    if (graphemes.length >= 8 && rng() < profile.eraseAll) {
      // “Nah, not like that”: hold backspace, erase everything, type it again.
      t += range(rng, 0.8, 1.6);
      holdBackspace(graphemes.length);
      t += range(rng, 0.5, 1);
      typeText(false, graphemes);
    }

    send();
  }

  // Only rescale the action. The incoming bubble and the time to read the reply stay intact.
  const voiceSeconds = opts.voiceSeconds ?? Math.round(range(rng, 20, 95));
  const stamp = opts.stamp ?? true;
  const tail = stamp ? TAIL : TAIL - END_CARD;
  const plan = planGestures(staged ? 'normal' : mode, events, !opts.steps && !opts.preset);
  const duration = t + plan.extra + tail;
  const requested = requestedDuration(opts);
  const natural = Math.max(duration, opts.sanction ? 0 : (opts.voiceSeconds ?? 0));
  const target = Math.min(maxDuration, requested === undefined ? natural : Math.max(SHORTEST_REPLY, requested));
  const gestures = fitAction(plan, events, breaks, t, target - tail);
  // Scenes occupy script time, unlike the extra pauses inserted by character gestures.
  const scale = (target - tail) / t;
  for (const scene of scenes) {
    scene.t0 *= scale;
    scene.t1 = terminal(scene.kind) ? target - (stamp ? END_CARD : 0) : scene.t1 * scale;
    if (scene.kind === 'wipe') gestures.push({ ...scene, kind: 'wipe' });
  }
  return { seed, stamp, events, gestures, scenes, duration: target, mode, breaks, lang, voiceSeconds };
}

/** Replaces the last press with a neighbouring key. Returns true on success. */
function makeTypo(last: Press, pick: <T>(arr: readonly T[]) => T): boolean {
  if (last.effect.kind !== 'insert' || last.kb.page !== 'letters' || !last.key.startsWith('c:')) return false;
  const rows = letterRows(last.kb.lang);
  const ch = last.key.slice(2);
  const r = rows.findIndex((row) => row.includes(ch));
  if (r < 0) return false;
  const c = rows[r]!.indexOf(ch);
  const neighbours = [rows[r]![c - 1], rows[r]![c + 1], rows[r - 1]?.[c], rows[r + 1]?.[c]].filter(
    (x): x is string => !!x,
  );
  if (!neighbours.length) return false;
  const nb = pick(neighbours);
  const upper = last.effect.text !== last.effect.text.toLocaleLowerCase();
  last.key = charKey(nb);
  last.effect = { kind: 'insert', text: upper ? nb.toLocaleUpperCase() : nb };
  return true;
}

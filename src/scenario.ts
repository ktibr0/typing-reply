import { ACTIONS, terminal, type SceneStep } from './timeline/scenes';
import { SOUNDS, type Sound } from './encode/effects';
import { LANGS, type Lang } from './i18n';
import { MODES, type Mode, type Sanction } from './timeline/types';
import { splitGraphemes } from './timeline/graphemes';
import type { Step } from './timeline/presets';

export type Action =
  | SceneStep
  | { do: 'type'; text: string }
  | { do: 'erase'; count: number }
  | { do: 'think' | 'wander'; s: number }
  | { do: 'eraseAll' | 'send' };

export const MAX_STEPS = 32;
export const MAX_FILE_BYTES = 128 * 1024;
const MEASURES = ['natural', 'match', 'repeat', 'severe', 'mercy'] as const;

export interface Scenario {
  version: 1;
  name: string;
  steps: Action[];
  mode: Mode;
  lang: Lang;
  seed: number;
  effect: Sound;
  sound: boolean;
  stamp: boolean;
  volume: number;
  voiceSeconds: number;
  sanction: Exclude<Sanction, 'ok'>;
}

export class StepError extends Error {
  constructor(public index: number) {
    super('Invalid step ' + (index + 1));
  }
}

function requireValid(value: unknown): asserts value {
  if (!value) throw new Error('Invalid scenario');
}

function object(value: unknown): asserts value is Record<string, unknown> {
  requireValid(value && typeof value === 'object' && !Array.isArray(value));
}

function numeric(value: unknown, min: number, max: number, integer = true) {
  requireValid(typeof value === 'number' && value >= min && value <= max && (!integer || Number.isInteger(value)));
  return value;
}

function choice<T extends string>(choices: readonly T[], value: unknown): T {
  const match = choices.find(item => item === value);
  requireValid(match);
  return match;
}

/** One pass validates the file, the editable draft and its intermediate message lengths. */
function parseSteps(values: unknown): Action[] {
  requireValid(Array.isArray(values) && values.length > 0 && values.length <= MAX_STEPS);
  let total = 0;
  const shown: string[] = [];
  return values.map((step, index): Action => {
    try {
      object(step);
      switch (step.do) {
        case 'scene': {
          const kind = choice(ACTIONS, step.kind);
          if (terminal(kind)) requireValid(index === values.length - 1);
          if (kind === 'wet') shown.length = 0;
          return { do: 'scene', kind };
        }
        case 'type': {
          requireValid(typeof step.text === 'string' && step.text.length <= 4096);
          const text = step.text.replace(/[\r\n\t]/g, ' ');
          const graphemes = splitGraphemes(text);
          const count = graphemes.length;
          shown.push(...graphemes);
          total += count;
          requireValid(count && total <= 500 && shown.length <= 150);
          return { do: 'type', text };
        }
        case 'erase': {
          const count = numeric(step.count, 1, shown.length);
          shown.length -= count;
          return { do: 'erase', count };
        }
        case 'eraseAll':
          requireValid(shown.length);
          shown.length = 0;
          return { do: 'eraseAll' };
        case 'think':
        case 'wander':
          return { do: step.do, s: numeric(step.s, 0.1, 30, false) };
        case 'send':
          requireValid(shown.join('').trim() && index === values.length - 1);
          return { do: 'send' };
        default:
          throw new StepError(index);
      }
    } catch {
      throw new StepError(index);
    }
  });
}

/** Whitelist fields so imported files cannot inject HTML, code or arbitrary application state. */
export function parseScenario(input: unknown): Scenario {
  object(input);
  requireValid(input.version === 1 && typeof input.name === 'string' && input.name.trim() && input.name.length <= 60);
  requireValid(typeof input.stamp === 'boolean' && typeof input.sound === 'boolean');
  return {
    version: 1, name: input.name.trim(), steps: parseSteps(input.steps),
    mode: choice(MODES, input.mode), lang: choice(LANGS, input.lang),
    seed: numeric(input.seed, 0, 0xffffffff), effect: choice(SOUNDS, input.effect),
    sound: input.sound, stamp: input.stamp, volume: numeric(input.volume, 0, 100),
    voiceSeconds: numeric(input.voiceSeconds, 1, 5999), sanction: choice(MEASURES, input.sanction),
  };
}

export function toSteps(actions: Action[]): Step[] {
  const shown: string[] = [];
  return actions.map((action): Step => {
    switch (action.do) {
      case 'scene':
        if (action.kind === 'wet') shown.length = 0;
        return action;
      case 'type':
        shown.push(...splitGraphemes(action.text));
        return action;
      case 'erase':
        return { do: 'erase', text: shown.splice(-action.count).join('') };
      case 'eraseAll':
        shown.length = 0;
        return { do: 'eraseAll' };
      case 'think':
        return { do: 'think', s: [action.s, action.s] };
      case 'wander':
        return { do: 'wander', s: action.s };
      case 'send':
        return { do: 'send' };
    }
  });
}

export function fromSteps(steps: Step[]): Action[] {
  return steps.map((step): Action => {
    if (step.do === 'erase') return { do: 'erase', count: splitGraphemes(step.text).length };
    if (step.do === 'think') return { do: 'think', s: Math.round((step.s[0] + step.s[1]) * 5) / 10 };
    return step;
  });
}

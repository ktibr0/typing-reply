export * from './types';
/** Impact of the seal, in seconds since the end card appeared. */
export const STAMP_TIME = 0.25;
export { generateTimeline, LEAD_IN, TAIL, END_CARD, DEFAULT_MAX_DURATION } from './generate';
export { MAX_CHARS, MAX_CHARS_ANY } from './limits';
export { stateAt, type TypingState } from './state';
export { splitGraphemes } from './graphemes';
export { PRESET_IDS, isPresetId, presetFinal, type PresetId } from './presets';

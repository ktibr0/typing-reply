import { watchInstall } from './pwa';
import { setupConsent } from './consent';
import { playPreview } from './playback';
import { SCENE_LABELS } from './i18n/scenes';
import './style.css';
import { createArchive } from './archive';
import { createForecast, formatExport } from './forecast';
import { MINISTRY } from './i18n/ministry';
import { createEditor } from './editor';
import { toSteps, type Scenario } from './scenario';
import { DEFAULT_MAX_DURATION, generateTimeline, requestedDuration, SHORTEST_REPLY } from './timeline/generate';
import { chromeIntentUrl, isAndroid, isInAppBrowser } from './inapp';
import { UnsupportedError } from './encode/errors';
import { AUDIO_CONFIG, SAMPLE_RATE } from './encode/sound';
import { soundtrack } from './encode/recordings';
import { defaultSound, SOUNDS, type Sound } from './encode/effects';
import { STUDIO, type StudioKey } from './i18n/studio';
import { detectLang, isLang, UI_STRINGS, type Lang, type UiKey } from './i18n';
import { canShareFile, shareOrDownload } from './share/share';
import { canMakeVideo, platformOf } from './support';
import { splitGraphemes } from './timeline/graphemes';
import { MAX_CHARS, MAX_CHARS_ANY } from './timeline/limits';
import type { Mode, Sanction, TimelineOptions } from './timeline/types';
import { AUDIENCES, type PresetId } from './timeline/presets';
import type { Previews, PreviewSpec } from './preview';

/**
 * The video module (renderer + Mediabunny + fonts) loads separately: the page opens instantly
 * and the module is fetched in the background once the user starts typing or opens presets.
 */
let videoModule: Promise<typeof import('./video')> | null = null;
const loadVideoModule = () => {
  videoModule ??= import('./video').catch((err) => {
    videoModule = null; // network hiccup — retry on the next click
    throw err;
  });
  return videoModule;
};
const prefetchVideo = () => {
  void loadVideoModule().catch(() => {});
  void import('./fonts').then((m) => m.loadFonts());
};

const LANG_KEY = 'pjt.lang';
const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null; // private mode / blocked storage — just don't remember
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* see above */
    }
  },
};

let lang: Lang = detectLang(location.search, navigator.languages ?? [navigator.language], storage.get(LANG_KEY));
let ui = UI_STRINGS[lang];
const refreshInstall = import.meta.env.PROD ? watchInstall(() => lang) : () => {};
const consent = import.meta.env.PROD && location.origin === 'https://ministry.ktibr.ru'
  ? setupConsent(storage) : undefined;

function applyLang(next: Lang) {
  lang = next;
  ui = UI_STRINGS[lang];
  translateArchive(lang);
  refreshInstall();
  consent?.translate(lang);
  document.documentElement.lang = lang;
  document.title = ui.metaTitle;
  document.querySelector('meta[name="description"]')?.setAttribute('content', ui.metaDescription);
  (document.getElementById('evolution') as HTMLImageElement).alt = ui.altEvolution;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = ui[el.dataset.i18n as UiKey];
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-studio]')) {
    el.textContent = STUDIO[lang][el.dataset.studio as StudioKey];
  }
  $('stamp').parentElement!.title = STUDIO[lang].stampHint;
  effect.setAttribute('aria-label', STUDIO[lang].effect);
  const previous = effect.value;
  effect.replaceChildren(...SOUNDS.map(key => new Option(STUDIO[lang][key], key)));
  effect.value = previous || 'auto';
  stopListening();
  for (const el of document.querySelectorAll<HTMLTextAreaElement>('[data-i18n-placeholder]')) {
    el.placeholder = ui[el.dataset.i18nPlaceholder as UiKey];
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-aria]')) {
    el.setAttribute('aria-label', ui[el.dataset.i18nAria as UiKey]);
  }
  renderPresets();
  editor.translate();
  const code = document.getElementById('lang-code');
  if (code) code.textContent = lang.toUpperCase();
}

/**
 * A set of live sped-up previews (the real renderer) that runs only while its tab is open.
 * The preview module is loaded on first use.
 */
function previewGroup(items: () => { canvas: HTMLCanvasElement; spec: PreviewSpec }[]) {
  let ctl: Previews | null = null;
  let running = false;
  /** Bumped on every start/stop so a late module load doesn't start a stale set. */
  let gen = 0;
  const stop = () => {
    gen++;
    running = false;
    ctl?.stop();
    ctl = null;
  };
  const start = () => {
    stop();
    running = true;
    const my = gen;
    void import('./preview')
      .then((m) => {
        if (my === gen) ctl = m.startPreviews(items());
      })
      .catch(() => {}); // previews are a nice-to-have
  };
  return {
    start,
    stop,
    /** After the canvases or the language changed. */
    restart: () => running && start(),
    update: (canvas: HTMLCanvasElement, spec: PreviewSpec) => ctl?.update(canvas, spec),
  };
}

type Audience = typeof AUDIENCES[number];
type PresetCard = { id: PresetId; title: UiKey | Audience; hint: UiKey | `${Audience}Hint` };
const PRESET_GROUPS: { title: UiKey | 'audience'; cards: PresetCard[] }[] = [
  {
    title: 'householdGroup',
    cards: [
      { id: 'charge', title: 'presetCharge', hint: 'presetChargeHint' },
      { id: 'battery', title: 'presetBattery', hint: 'presetBatteryHint' },
      { id: 'wet', title: 'presetWet', hint: 'presetWetHint' },
      { id: 'update', title: 'presetUpdate', hint: 'presetUpdateHint' },
    ],
  },
  {
    title: 'intelligenceGroup',
    cards: [
      { id: 'compress', title: 'presetCompress', hint: 'presetCompressHint' },
      { id: 'repeat', title: 'presetRepeat', hint: 'presetRepeatHint' },
      { id: 'feedback', title: 'presetFeedback', hint: 'presetFeedbackHint' },
    ],
  },
  {
    title: 'audience',
    cards: AUDIENCES.map(id => ({ id, title: id, hint: `${id}Hint` })),
  },
  {
    title: 'ministryGroup',
    cards: [
      { id: 'evolution', title: 'presetEvolution', hint: 'presetEvolutionHint' },
      { id: 'science', title: 'presetScience', hint: 'presetScienceHint' },
      { id: 'meeting', title: 'presetMeeting', hint: 'presetMeetingHint' },
      { id: 'clarify', title: 'presetClarify', hint: 'presetClarifyHint' },
      { id: 'ai', title: 'presetAi', hint: 'presetAiHint' },
      { id: 'diplomacy', title: 'presetDiplomacy', hint: 'presetDiplomacyHint' },
    ],
  },
  {
    title: 'presetGroupErase',
    cards: [
      { id: 'stages', title: 'presetStages', hint: 'presetStagesHint' },
      { id: 'never', title: 'presetNever', hint: 'presetNeverHint' },
    ],
  },
  {
    title: 'presetGroupSlow',
    cards: [
      { id: 'manicure', title: 'presetManicure', hint: 'presetManicureHint' },
      { id: 'breaks', title: 'presetBreaks', hint: 'presetBreaksHint' },
    ],
  },
];
function presetOptions(preset: PresetId): TimelineOptions {
  return { preset, seed, text: '', mode: 'drafts', lang, stamp: stamp.checked };
}
const presetPreviews = previewGroup(() =>
  [...document.querySelectorAll<HTMLButtonElement>('#presets .preset')].map((btn) => ({
    canvas: btn.querySelector('canvas')!,
    spec: {
      ...presetOptions(btn.dataset.preset as PresetId),
      onTimeline: tl => forecast.display(btn.querySelector<HTMLElement>('.forecast')!, tl),
    },
  })),
);

/** The chosen typing style, played on the user's text (or a sample) next to the style picker. */
const styleCanvas = document.getElementById('style-preview') as HTMLCanvasElement;
let editing = false;
let currentDraft: Scenario | null = null;
const styleSpec = (): PreviewSpec => {
  const options = replyOptions();
  return {
    ...options,
    steps: editing ? toSteps(currentDraft?.steps ?? []) : undefined,
    text: editing ? '' : options.text || (['drafts', 'boss'].includes(options.mode) ? '' : options.mode === 'party' ? ui.partySample : ui.previewSample),
    speed: speed.valueAsNumber,
    runtime: $<HTMLOutputElement>('runtime'),
    onTimeline: tl => forecast.display($('estimate'), tl),
  };
};
const stylePreviews = previewGroup(() => [{ canvas: styleCanvas, spec: styleSpec() }]);

function renderPresets() {
  const box = document.getElementById('presets');
  if (!box) return;
  const labels = { ...ui, ...MINISTRY[lang] };
  const card = ({ id, title, hint }: PresetCard) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset';
    btn.dataset.preset = id;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const b = document.createElement('b');
    b.textContent = labels[title];
    const small = document.createElement('small');
    small.textContent = labels[hint];
    const forecast = document.createElement('span');
    forecast.className = 'preset-estimate forecast';
    btn.append(canvas, b, small, forecast);
    btn.addEventListener('click', () => void makeReply(presetOptions(id)));
    return btn;
  };
  box.replaceChildren(
    ...PRESET_GROUPS.flatMap(({ title, cards }) => {
      const h = document.createElement('h3');
      h.className = 'preset-group';
      h.textContent = labels[title];
      const grid = document.createElement('div');
      grid.className = 'preset-grid';
      grid.append(...cards.map(card));
      return [h, grid];
    }),
  );
  // New canvases / language: restart whatever previews are on screen.
  presetPreviews.restart();
  stylePreviews.restart();
}
// Social app in-app browser: suggest opening a real browser (on Android, a direct Open in Chrome button).
if (isInAppBrowser(navigator.userAgent)) {
  document.getElementById('inapp')!.hidden = false;
  if (isAndroid(navigator.userAgent)) {
    const btn = document.getElementById('open-chrome') as HTMLAnchorElement;
    btn.href = chromeIntentUrl(location.href);
    btn.hidden = false;
  }
}

/** “This browser can’t make videos” in words for this platform (banner and render error). */
const platform = platformOf(navigator.userAgent, navigator.maxTouchPoints);
const NO_VIDEO_KEY: UiKey = platform === 'android' ? 'noVideoAndroid' : platform === 'ios' ? 'noVideoIos' : 'noVideoDesktop';

// No WebCodecs H.264 (Firefox on Android, old iOS…): say so before they type anything.
// Replaces the in-app hint, which would say much the same.
void canMakeVideo(720, 720).then((ok) => {
  if (ok) return;
  const text = document.getElementById('nocodec-text')!;
  text.dataset.i18n = NO_VIDEO_KEY;
  text.textContent = ui[NO_VIDEO_KEY];
  if (platform === 'android') {
    const btn = document.getElementById('nocodec-chrome') as HTMLAnchorElement;
    btn.href = chromeIntentUrl(location.href);
    btn.hidden = false;
  }
  document.getElementById('inapp')!.hidden = true;
  document.getElementById('nocodec')!.hidden = false;
});
document.querySelector('.why')?.addEventListener('click', () => {
  (document.getElementById('about') as HTMLDetailsElement).open = true;
});

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>('form');
const textEl = $<HTMLTextAreaElement>('text');
const modeEl = $<HTMLSelectElement>('mode');
const counterEl = $<HTMLSpanElement>('counter');
const limitHintEl = $<HTMLParagraphElement>('limit-hint');
const renderBtn = $<HTMLButtonElement>('render');
const langEl = $<HTMLSelectElement>('lang');

const minutes = $<HTMLInputElement>('voice-minutes');
const seconds = $<HTMLInputElement>('voice-seconds');
const sanction = $<HTMLSelectElement>('sanction');
const speed = $<HTMLInputElement>('speed');
const timeHint = $<HTMLElement>('time-hint');
const sound = $<HTMLInputElement>('sound');
const volume = $<HTMLInputElement>('volume');
const effect = $<HTMLSelectElement>('effect');
const stamp = $<HTMLInputElement>('stamp');
const listen = $<HTMLButtonElement>('listen');
const forecast = createForecast(storage, () => lang, () => sound.checked && volume.valueAsNumber > 0);
let context: AudioContext | undefined;
let playing: AudioBufferSourceNode | undefined;
let listening: AbortController | undefined;

function stopListening() {
  listening?.abort();
  listening = undefined;
  $('audio-error').hidden = true;
  playing?.stop();
  playing = undefined;
  listen.title = STUDIO[lang].listen;
  listen.setAttribute('aria-label', listen.title);
  listen.setAttribute('aria-pressed', 'false');
}

function soundControls() {
  stopListening();
  volume.disabled = effect.disabled = listen.disabled = !sound.checked;
  forecast.refresh();
}

sound.addEventListener('change', soundControls);
effect.addEventListener('change', stopListening);
volume.addEventListener('input', () => { stopListening(); forecast.refresh(); });
stamp.addEventListener('change', refresh);
listen.addEventListener('click', async () => {
  if (listening) return stopListening();
  const controller = new AbortController();
  listening = controller;
  listen.title = STUDIO[lang].stop;
  listen.setAttribute('aria-label', listen.title);
  listen.setAttribute('aria-pressed', 'true');
  $('audio-error').hidden = true;
  try {
    context ??= new AudioContext();
    const mode = modeEl.value as Mode;
    const sample = generateTimeline({ text: 'OK', mode, seed, lang, stamp: false, maxDuration: 3 });
    const [samples] = await Promise.all([
      soundtrack(sample, volume.valueAsNumber / 100, effect.value as Sound, controller.signal),
      context.resume(),
    ]);
    if (controller.signal.aborted) return;
    const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    playing = source;
    source.onended = () => { if (playing === source) stopListening(); };
    source.start();
  } catch {
    if (controller.signal.aborted) return;
    stopListening();
    $('audio-error').hidden = false;
  }
});

async function setupSound() {
  const support = typeof AudioEncoder !== 'undefined' && typeof AudioBuffer !== 'undefined'
    && await AudioEncoder.isConfigSupported(AUDIO_CONFIG).catch(() => undefined);
  if (support && support.supported) {
    sound.disabled = false;
    sound.checked = true;
  } else {
    volume.hidden = true;
    $('silent').hidden = false;
  }
  soundControls();
}
void setupSound();
const newSeed = () => Math.floor(Math.random() * 2 ** 32);
let seed = newSeed();

function replyOptions(): TimelineOptions {
  const voiceSeconds = minutes.valueAsNumber * 60 + seconds.valueAsNumber;
  return {
    text: textEl.value.trim(), mode: modeEl.value as Mode, seed, lang, stamp: stamp.checked,
    sanction: sanction.value as Sanction,
    voiceSeconds: minutes.validity.valid && seconds.validity.valid && voiceSeconds > 0 ? voiceSeconds : undefined,
  };
}

function updateTime() {
  seconds.setCustomValidity('');
  const options = replyOptions();
  const target = requestedDuration(options);
  const invalid = !options.voiceSeconds;
  if (invalid) seconds.setCustomValidity(ui.missingTime);
  timeHint.textContent = invalid ? ui.missingTime
    : target !== undefined && target > DEFAULT_MAX_DURATION ? ui.capped
    : target !== undefined && target < SHORTEST_REPLY ? ui.minimum : '';
  timeHint.hidden = !timeHint.textContent;
}

const sheet = $<HTMLDialogElement>('sheet');
const sheetTitle = $<HTMLHeadingElement>('sheet-title');
const sheetCloseBtn = $<HTMLButtonElement>('sheet-close');
const sheetMedia = sheet.querySelector<HTMLElement>('.sheet-media')!;
const sheetProgress = $<HTMLElement>('sheet-progress');
const sheetPct = $<HTMLElement>('sheet-pct');
const sheetBar = $<HTMLElement>('sheet-bar');
const sheetNote = $<HTMLParagraphElement>('sheet-note');
const autoplayHint = $<HTMLButtonElement>('autoplay-hint');
const previewEl = $<HTMLVideoElement>('preview');
const shareBtn = $<HTMLButtonElement>('share');
const shareHint = $<HTMLParagraphElement>('share-hint');
const secondaryBtn = $<HTMLButtonElement>('sheet-secondary');

let current: { blob: Blob; url: string; seconds: number } | null = null;
let rendering = false;
let overLimit = false;
let abort: AbortController | null = null;

/**
 * Limits count graphemes, not UTF-16 units (maxlength would count an emoji as 2–11 chars).
 * The global maximum is enforced by truncation; the per-mode limit (grandpa) is only highlighted,
 * so switching modes back doesn't lose text.
 */
function updateLimit() {
  let g = splitGraphemes(textEl.value);
  if (g.length > MAX_CHARS_ANY) {
    g = g.slice(0, MAX_CHARS_ANY);
    textEl.value = g.join('');
  }
  const limit = MAX_CHARS[modeEl.value as Mode];
  const justOk = sanction.value === 'ok';
  modeEl.disabled = justOk;
  textEl.disabled = editing || justOk;
  overLimit = !editing && !justOk && g.length > limit;
  counterEl.textContent = justOk ? '' : `${g.length}/${limit}`;
  counterEl.classList.toggle('over', overLimit);
  limitHintEl.hidden = !overLimit;
  const mode = modeEl.value as Mode;
  const hints: Partial<Record<Mode, string>> = { breaks: ui.breaksTooLong, drafts: ui.draftsTooLong,
    party: ui.partyTooLong, grandpa: ui.grandpaTooLong };
  const tooLong = hints[mode] ?? STUDIO[lang].limit;
  limitHintEl.textContent = overLimit ? tooLong.replace('{n}', String(limit)) : '';
  textEl.required = !editing && !justOk && mode !== 'drafts' && mode !== 'boss';
  renderBtn.disabled = rendering || overLimit || (editing && !currentDraft) || (textEl.required && !!textEl.value && !textEl.value.trim());
  for (const b of document.querySelectorAll<HTMLButtonElement>('#presets .preset')) b.disabled = rendering;
  // Second thoughts: the reply is optional (empty → a curt “ok”), so the placeholder explains the mode.
  textEl.placeholder = mode === 'drafts' ? ui.draftsPlaceholder : mode === 'party' ? ui.partySample
    : mode === 'boss' ? STUDIO[lang].bossSample : ui.textPlaceholder;
}
function refresh() {
  updateTime();
  currentDraft = editing ? editor.read() : null;
  document.querySelector<HTMLElement>('.monitor')!.hidden = editing && !currentDraft;
  updateLimit();
  const auto = effect.options[0];
  if (auto) auto.text = form.hidden ? STUDIO[lang].auto
    : STUDIO[lang].auto + ' · ' + STUDIO[lang][defaultSound(modeEl.value as Mode)];
  if (form.hidden) presetPreviews.restart();
  stylePreviews.update(styleCanvas, styleSpec());
}
for (const field of [minutes, seconds]) {
  field.addEventListener('focus', () => field.select());
  field.addEventListener('blur', () => {
    if (field.validity.valid) field.value = String(field.valueAsNumber).padStart(2, '0');
  });
  field.addEventListener('input', refresh);
}
speed.addEventListener('input', () => {
  $<HTMLOutputElement>('rate').value = speed.value + '×';
  stylePreviews.update(styleCanvas, styleSpec());
});
$('retake').addEventListener('click', () => {
  seed = newSeed();
  refresh();
});
textEl.addEventListener('input', refresh);
textEl.addEventListener('focus', prefetchVideo, { once: true });
modeEl.addEventListener('change', () => { stopListening(); refresh(); });
sanction.addEventListener('change', refresh);
const editor = createEditor({
  settings: () => ({
    version: 1, mode: modeEl.value as Mode, seed, lang, stamp: stamp.checked,
    sound: sound.checked, volume: volume.valueAsNumber, effect: effect.value as Sound,
    sanction: sanction.value as Scenario['sanction'], voiceSeconds: replyOptions().voiceSeconds ?? 0,
  }),
  apply(value) {
    modeEl.value = value.mode;
    seed = value.seed;
    stamp.checked = value.stamp;
    sound.checked = value.sound && !sound.disabled;
    volume.valueAsNumber = value.volume;
    effect.value = value.effect;
    soundControls();
    sanction.value = value.sanction;
    minutes.value = String(Math.floor(value.voiceSeconds / 60)).padStart(2, '0');
    seconds.value = String(value.voiceSeconds % 60).padStart(2, '0');
    if (value.lang !== lang) {
      langEl.value = value.lang;
      langEl.dispatchEvent(new Event('change'));
    }
  },
  lang: () => lang,
  text: () => textEl.value,
  refresh,
});
for (const field of [sound, effect, volume]) {
  field.addEventListener('input', editor.syncSaveState);
}
const translateArchive = createArchive(phrase => {
  if (textEl.value.trim() && textEl.value !== phrase && !window.confirm(MINISTRY[lang].replaceNote)) return false;
  selectTab(0);
  if (sanction.value === 'ok') sanction.value = 'natural';
  textEl.value = phrase;
  refresh();
  requestAnimationFrame(() => textEl.focus());
  return true;
});
applyLang(lang);
refresh();
stylePreviews.start();

// Text and editor share the character, duration, output and preview controls.
const tabs = ['tab-write', 'tab-presets', 'tab-editor'].map(id => $<HTMLButtonElement>(id));
let writeMeasure = sanction.value;
let editorMeasure = 'natural';
function selectTab(i: number) {
  stopListening();
  tabs.forEach((tab, j) => {
    tab.setAttribute('aria-selected', String(i === j));
    tab.tabIndex = i === j ? 0 : -1;
  });
  form.hidden = i === 1;
  form.setAttribute('aria-labelledby', tabs[i]!.id);
  $('presets-panel').hidden = i !== 1;
  if (editing) editorMeasure = sanction.value;
  else writeMeasure = sanction.value;
  editing = i === 2;
  const panel = $<HTMLFieldSetElement>('editor-panel');
  panel.hidden = panel.disabled = !editing;
  $('write-panel').hidden = editing;
  const ok = sanction.querySelector<HTMLOptionElement>('[value=ok]')!;
  ok.hidden = ok.disabled = editing;
  sanction.value = editing ? editorMeasure : writeMeasure;
  if (editing) editor.activate();
  stylePreviews.stop();
  presetPreviews.stop();
  refresh();
  if (form.hidden) presetPreviews.start();
  else stylePreviews.start();
  if (i !== 0) prefetchVideo();
  // A sticky tab can be tapped several screens down the list of presets.
  const paper = tabs[i].closest('.paper');
  if (matchMedia('(display-mode: standalone)').matches && paper && paper.getBoundingClientRect().top < 0) {
    paper.scrollIntoView({ block: 'start' });
  }
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(i));
  tab.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = (i + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    selectTab(next);
    tabs[next]!.focus();
  });
});

// ——— Result sheet: rendering (progress + Cancel) → ready (video + Send) | error ———

type SheetState = { kind: 'rendering'; progress: number } | { kind: 'ready' } | { kind: 'error'; unsupported: boolean };
let sheetState: SheetState | null = null;

function renderSheet() {
  const st = sheetState;
  if (!st) return;
  const isRendering = st.kind === 'rendering';
  const isReady = st.kind === 'ready';

  sheetTitle.textContent = isRendering ? ui.renderingTitle : isReady ? ui.videoReady : ui.failed;
  sheetMedia.hidden = st.kind === 'error';
  sheetProgress.hidden = !isRendering;
  previewEl.hidden = !isReady;
  autoplayHint.textContent = SCENE_LABELS[lang].autoplay;
  if (!isReady) autoplayHint.hidden = true;
  if (isRendering) setProgress(st.progress);

  const note = isReady && current ? formatExport(lang, 'actual', current.blob.size, current.seconds)
    : isRendering ? ui.rendering : st.kind === 'error' && st.unsupported ? ui[NO_VIDEO_KEY] : '';
  sheetNote.textContent = note;
  sheetNote.hidden = !note;

  shareBtn.hidden = shareHint.hidden = !isReady;
  if (isReady && current) {
    const canShare = canShareFile(current.blob);
    shareBtn.textContent = canShare ? ui.share : ui.download;
    shareHint.textContent = canShare ? ui.shareHint : ui.downloadHint;
  }
  secondaryBtn.textContent = isRendering ? ui.cancel : isReady ? ui.makeAnother : ui.close;
}

let lastPct = -1;
function setProgress(fraction: number) {
  const pct = Math.round(fraction * 100);
  if (pct === lastPct) return; // onProgress fires on every frame
  lastPct = pct;
  sheetPct.textContent = `${pct}%`;
  sheetBar.style.width = `${pct}%`;
  sheetProgress.setAttribute('aria-valuenow', String(pct));
}

function openSheet(state: SheetState) {
  sheetState = state;
  lastPct = -1;
  renderSheet();
  document.documentElement.classList.add('modal-open');
  if (!sheet.open) sheet.showModal();
}

// Closing by any means (×, Cancel, Esc) aborts an in-progress render.
sheet.addEventListener('close', () => {
  abort?.abort();
  sheetState = null;
  previewEl.pause();
  document.documentElement.classList.remove('modal-open');
});
sheetCloseBtn.addEventListener('click', () => sheet.close());
secondaryBtn.addEventListener('click', () => {
  const makeAnother = sheetState?.kind === 'ready';
  sheet.close();
  if (makeAnother) (editing ? $('scenario-name') : textEl).focus();
});

// Language switcher: translate without reloading (text, mode and the finished video stay),
// remember the choice and put ?lang= in the URL so reloads and shared links keep the language.
langEl.value = lang;
langEl.addEventListener('change', () => {
  const next = langEl.value;
  if (!isLang(next) || next === lang) return;
  storage.set(LANG_KEY, next);
  const url = new URL(location.href);
  url.searchParams.set('lang', next);
  history.replaceState(null, '', url);
  applyLang(next);
  refresh();
  renderSheet();
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (editing) {
    const draft = editor.read();
    if (draft) void makeReply({ ...replyOptions(), text: '', steps: toSteps(draft.steps) });
  } else if (!overLimit) void makeReply(replyOptions());
});

async function makeReply(options: TimelineOptions) {
  if (rendering) return;
  stopListening();
  rendering = true;
  renderBtn.disabled = true;
  const controller = new AbortController();
  abort = controller;
  openSheet({ kind: 'rendering', progress: 0 });

  try {
    const started = performance.now();
    const timeline = generateTimeline(options);
    const level = sound.checked ? volume.valueAsNumber / 100 : 0;
    const selected = effect.value as Sound;
    const { makeVideo } = await loadVideoModule();
    controller.signal.throwIfAborted();
    const blob = await makeVideo(timeline, setProgress, controller.signal, level, selected);
    if (controller.signal.aborted || !sheet.open) return;
    const seconds = (performance.now() - started) / 1000;
    forecast.completed(timeline, level > 0, blob.size, seconds);
    if (current) URL.revokeObjectURL(current.url);
    current = { blob, seconds, url: URL.createObjectURL(blob) };
    previewEl.src = current.url;
    if (sheet.open) {
      sheetState = { kind: 'ready' };
      renderSheet();
      const url = current.url;
      playPreview(previewEl, autoplayHint, level > 0, () =>
        sheet.open && sheetState?.kind === 'ready' && current?.url === url);
      consent?.exported();
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    console.error(err);
    const unsupported = err instanceof UnsupportedError;

    if (sheet.open) {
      sheetState = { kind: 'error', unsupported };
      renderSheet();
    }
  } finally {
    if (abort === controller) abort = null;
    rendering = false;
    updateLimit();
  }
}

// Separate button: share must be called from a user gesture.
shareBtn.addEventListener('click', async () => {
  if (!current) return;
  await shareOrDownload(current.blob, 'reply.mp4');
});

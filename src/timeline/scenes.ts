import type { Lang } from '../i18n';
import type { Step } from './presets';

export const SCENE_PRESETS = ['charge', 'battery', 'wet', 'update', 'compress', 'repeat', 'feedback'] as const;
export type ScenePreset = typeof SCENE_PRESETS[number];
export const ACTIONS = ['charge', 'battery', 'wet', 'update', 'compress', 'listen', 'record'] as const;
export type SceneStep = { do: 'scene'; kind: typeof ACTIONS[number] };
export type Scene = {
  kind: Exclude<SceneStep['kind'], 'wet'> | 'drop' | 'wipe';
  t0: number;
  t1: number;
};
export const terminal = (kind: SceneStep['kind'] | Scene['kind']) =>
  kind === 'battery' || kind === 'update' || kind === 'record';

export const sceneSeconds = { charge: 9.6, battery: 3.4, update: 7.8, compress: 13.5, listen: 3.8, record: 9.2 };
export const blackout = 0.57;
export const reboot = 0.32;
export const recordStart = 0.13;
export const analysis = { hold: 0.064, select: 0.156, start: 0.225, stage: 0.08, result: 0.735 };
export const stageEnd = (i: number) => analysis.start + (i + 1) * analysis.stage;
export const charged = 0.106;
export const restartTap = 0.26;
export const listenTap = 0.18;

export function sceneAt(scenes: readonly Scene[], t: number) {
  const scene = scenes.find(s => t >= s.t0 && t < s.t1);
  return scene && { ...scene, u: (t - scene.t0) / (scene.t1 - scene.t0) };
}
export type SceneFrame = NonNullable<ReturnType<typeof sceneAt>>;

// Every action is also an ordinary editable, serializable step.
const lines = {
  ru: {
    now: 'Сейчас', second: ', секунду', reply: 'Я тут всё обдумал и, честно говоря, полностью согласен',
    ready: 'Ну вот, теперь можно отправлять', wet: 'Пиши текстом', yes: 'Да.',
    heard: 'Я всё внимательно прослушал', again: 'А можешь повторить?',
    please: 'А можно текстом?', insist: 'Ну пожалуйста, буквами...',
  },
  en: {
    now: 'Just', second: ' a second', reply: 'I thought it over and, honestly, I completely agree',
    ready: 'All done, ready to send', wet: 'Text me', yes: 'Yes.',
    heard: 'I listened very carefully', again: 'Could you repeat that?',
    please: 'Could you text me?', insist: 'Please, in writing...',
  },
  es: {
    now: 'Ahora', second: ', un segundo', reply: 'Lo he pensado y, sinceramente, estoy totalmente de acuerdo',
    ready: 'Ya está, listo para enviar', wet: 'Escríbeme', yes: 'Sí.',
    heard: 'Lo escuché todo con atención', again: '¿Puedes repetirlo?',
    please: '¿Me lo escribes?', insist: 'Por favor, con letras...',
  },
  fr: {
    now: 'Juste', second: ' une seconde', reply: 'Après réflexion, je suis vraiment tout à fait d’accord',
    ready: 'Voilà, prêt à envoyer', wet: 'Écris-moi', yes: 'Oui.',
    heard: 'J’ai tout écouté attentivement', again: 'Tu peux répéter ?',
    please: 'Tu peux écrire ?', insist: 'Par écrit, s’il te plaît...',
  },
};

export function sceneScript(id: ScenePreset, lang: Lang): Step[] {
  const l = lines[lang];
  const type = (text: string): Step => ({ do: 'type', text });
  const scene = (kind: SceneStep['kind']): Step => ({ do: 'scene', kind });
  const pause = (s: number): Step => ({ do: 'think', s: [s, s] });
  const erase: Step = { do: 'eraseAll' };
  const send: Step = { do: 'send' };
  switch (id) {
    case 'charge': return [type(l.now), pause(0.6), scene('charge'), type(l.second), send];
    case 'battery': return [type(l.reply.slice(0, 9)), { do: 'wander', s: 2.5 }, type(l.reply.slice(9)),
      pause(1.3), scene('battery')];
    case 'wet': return [type(l.wet), pause(0.5), scene('wet'), pause(0.45), type(l.wet), send];
    case 'update': return [type(l.ready), pause(0.65), scene('update')];
    case 'compress': return [scene('compress'), type(l.yes), pause(0.55), send];
    case 'repeat': return [type(l.heard), scene('listen'), erase, pause(0.65), type(l.again), send];
    case 'feedback': return [type(l.please), pause(1.4), erase, pause(0.5),
      type(l.insist), pause(1.3), erase, pause(0.7), scene('record')];
  }
}

export function sceneFinal(id: ScenePreset, lang: Lang) {
  const l = lines[lang];
  switch (id) {
    case 'charge': return l.now + l.second;
    case 'wet': return l.wet;
    case 'compress': return l.yes;
    case 'repeat': return l.again;
    default: return null;
  }
}

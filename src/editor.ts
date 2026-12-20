import { ACTIONS } from './timeline/scenes';
import { SCENE_LABELS } from './i18n/scenes';
import type { Lang } from './i18n';
import { STUDIO, type StudioKey } from './i18n/studio';
import { fromSteps, MAX_FILE_BYTES, MAX_STEPS, parseScenario, StepError, type Action, type Scenario } from './scenario';
import { isPresetId, presetScript, stylePreset, type ScriptPresetId } from './timeline/presets';
import { createRng } from './timeline/prng';

type Settings = Omit<Scenario, 'name' | 'steps'>;
type Controls = {
  settings: () => Settings;
  apply: (settings: Settings) => void;
  refresh: () => void;
  lang: () => Lang;
  text: () => string;
};

const PREFIX = 'ministry.script.v1.';
const kinds = ['type', 'think', 'wander', 'erase', 'eraseAll', 'scene', 'send'] as const;

function initial(kind: Action['do']): Action {
  switch (kind) {
    case 'scene': return { do: kind, kind: 'charge' };
    case 'type': return { do: kind, text: '' };
    case 'erase': return { do: kind, count: 1 };
    case 'think': case 'wander': return { do: kind, s: 1 };
    default: return { do: kind };
  }
}

function download(value: Scenario) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = value.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function createEditor(controls: Controls) {
  const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const panel = get('editor-panel');
  const name = get<HTMLInputElement>('scenario-name');
  const list = get('steps');
  const library = get<HTMLSelectElement>('scenario-library');
  const add = get<HTMLButtonElement>('add-step');
  const file = get<HTMLInputElement>('import-scenario');
  const status = get('scenario-status');
  const error = get('scenario-error');
  const remove = get<HTMLButtonElement>('delete-scenario');
  const save = get<HTMLButtonElement>('save-scenario');
  const ui = () => STUDIO[controls.lang()];
  let actions: Action[] = [];
  let savedName = '';
  let baseline = '';

  function draft() {
    return { ...controls.settings(), steps: actions, name: name.value };
  }

  function canDiscard() {
    return !baseline || baseline === JSON.stringify(draft()) || window.confirm(ui().discard);
  }

  function syncSaveState() {
    const copy = savedName && name.value.trim() !== savedName;
    save.textContent = copy ? ui().saveCopy : ui().save;
    remove.hidden = !savedName || !!copy;
    if (status.textContent === ui().saved && baseline !== JSON.stringify(draft())) message();
  }

  function read(): Scenario | null {
    if (panel.hidden) return null;
    syncSaveState();
    error.textContent = '';
    for (const field of panel.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid');
    try {
      return parseScenario(draft());
    } catch (e) {
      if (!name.value.trim()) {
        name.setAttribute('aria-invalid', 'true');
        error.textContent = ui().invalidName;
      } else if (e instanceof StepError) {
        const row = list.children[e.index];
        row?.setAttribute('aria-invalid', 'true');
        (row?.querySelector('input') ?? row?.querySelector('select'))?.setAttribute('aria-invalid', 'true');
        const kind = actions[e.index]!.do;
        const reason = kind === 'scene' ? SCENE_LABELS[controls.lang()].terminal
          : kind === 'type' ? ui().typeRange : kind === 'send' ? ui().sendRule
          : kind === 'erase' || kind === 'eraseAll' ? ui().eraseRange : ui().timeRange;
        error.textContent = ui().invalidStep.replace('{n}', String(e.index + 1)) + ' ' + reason;
      } else if (controls.settings().voiceSeconds) error.textContent = ui().invalid;
      return null;
    }
  }

  function message(key?: StudioKey) {
    status.textContent = key ? ui()[key] : '';
  }

  function changed() {
    message();
    controls.refresh();
  }

  function button(label: StudioKey, symbol: string, run: () => void, disabled = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = symbol;
    btn.className = 'step-' + label;
    btn.title = ui()[label];
    btn.setAttribute('aria-label', btn.title);
    btn.disabled = disabled;
    btn.addEventListener('click', () => { run(); drawSteps(); changed(); });
    return btn;
  }

  function drawSteps() {
    list.replaceChildren(...actions.map((action, index) => {
      const row = document.createElement('div');
      row.className = 'step';
      const selector = document.createElement('select');
      const labels = SCENE_LABELS[controls.lang()];
      for (const kind of kinds) selector.add(new Option(kind === 'scene' ? labels.scene : ui()[kind], kind));
      selector.value = action.do;
      selector.setAttribute('aria-label', ui().steps + ' ' + (index + 1));
      selector.addEventListener('change', () => {
        actions[index] = initial(kinds[selector.selectedIndex]!);
        drawSteps();
        changed();
        list.children[index]?.querySelector('input')?.focus();
      });
      const field = document.createElement('div');
      field.className = 'step-field';
      if (action.do === 'scene') {
        const part = document.createElement('select');
        part.setAttribute('aria-label', labels.scene + ' ' + (index + 1));
        for (const kind of ACTIONS) part.add(new Option(labels[kind], kind));
        part.value = action.kind;
        part.addEventListener('change', () => {
          action.kind = ACTIONS[part.selectedIndex]!;
          changed();
        });
        field.append(part);
      } else if ('text' in action || 'count' in action || 's' in action) {
        const input = document.createElement('input');
        input.setAttribute('aria-label', ui()[action.do] + ' ' + (index + 1));
        if ('text' in action) {
          input.maxLength = 4096;
          input.value = action.text;
          input.addEventListener('input', () => { action.text = input.value; changed(); });
        } else {
          const erasing = 'count' in action;
          input.type = 'number';
          input.min = erasing ? '1' : '0.1';
          input.step = erasing ? '1' : 'any';
          input.max = erasing ? '150' : '30';
          input.value = String(erasing ? action.count : action.s);
          input.addEventListener('input', () => {
            if ('count' in action) action.count = input.valueAsNumber;
            else action.s = input.valueAsNumber;
            changed();
          });
          field.append(erasing ? ui().charactersUnit : ui().secondsUnit);
        }
        field.prepend(input);
      }
      const move = (offset: number) => {
        actions.splice(index, 1);
        actions.splice(index + offset, 0, action);
      };
      row.append(selector, field, button('up', '↑', () => move(-1), index === 0),
        button('down', '↓', () => move(1), index === actions.length - 1),
        button('remove', '×', () => actions.splice(index, 1), actions.length === 1));
      return row;
    }));
    add.disabled = actions.length >= MAX_STEPS;
    get('unsent').hidden = actions.some(step => step.do === 'send');
  }

  function loadChoices() {
    library.setAttribute('aria-label', ui().library);
    const saved = document.createElement('optgroup');
    saved.label = ui().library;
    try {
      for (const key of Object.keys(localStorage).filter(key => key.startsWith(PREFIX)).sort()) {
        saved.append(new Option(key.slice(PREFIX.length), key));
      }
    } catch { message('storageError'); }
    const templates = document.createElement('optgroup');
    templates.label = ui().template;
    for (const btn of document.querySelectorAll<HTMLButtonElement>('#presets .preset')) {
      templates.append(new Option(btn.querySelector('b')!.textContent!, btn.dataset.preset!));
    }
    library.replaceChildren(new Option(ui().library, ''), new Option(ui().useText, 'text'), saved, templates);
    library.value = savedName ? PREFIX + savedName : '';
    syncSaveState();
  }

  function open(title: string, steps: Action[], stored = false) {
    name.value = title;
    savedName = stored ? title : '';
    actions = steps;
    drawSteps();
    loadChoices();
    changed();
    baseline = JSON.stringify(draft());
  }

  function fromText() {
    const text = controls.text().trim();
    open(ui().newName, [{ do: 'type', text }, { do: 'send' }]);
  }

  function useScenario(value: Scenario, saved: boolean) {
    controls.apply(value);
    open(value.name, value.steps, saved);
  }

  function useTemplate(id: string, title: string) {
    if (!isPresetId(id)) return;
    const settings = controls.settings();
    const style = stylePreset(id);
    const rng = createRng(settings.seed);
    const steps = style
      ? [{ do: 'type', text: style.text[settings.lang] }, { do: 'send' }] satisfies Action[]
      : fromSteps(presetScript(id as ScriptPresetId, settings.lang, items => items[Math.floor(rng() * items.length)]!));
    controls.apply({ ...settings, mode: style?.mode ?? settings.mode, sanction: 'natural' });
    open(title, steps);
  }

  library.addEventListener('change', () => {
    const key = library.value;
    const title = library.selectedOptions[0]!.text;
    library.value = savedName ? PREFIX + savedName : '';
    if (!key || !canDiscard()) return;
    if (key === 'text') return fromText();
    if (!key.startsWith(PREFIX)) return useTemplate(key, title);
    try {
      const value = parseScenario(JSON.parse(localStorage.getItem(key) ?? 'null'));
      if (key !== PREFIX + value.name) throw new Error();
      useScenario(value, true);
    } catch { message('invalid'); }
  });

  name.addEventListener('input', changed);
  get('new-scenario').addEventListener('click', () => {
    if (canDiscard()) open(ui().newName, [initial('type'), initial('send')]);
  });
  add.addEventListener('click', () => {
    if (actions.length >= MAX_STEPS) return;
    const index = actions.at(-1)?.do === 'send' ? actions.length - 1 : actions.length;
    actions.splice(index, 0, initial('think'));
    drawSteps();
    changed();
    list.children[index]?.querySelector('select')?.focus();
  });
  save.addEventListener('click', () => {
    const value = read();
    if (!value) return;
    const key = PREFIX + value.name;
    try {
      if (value.name !== savedName && localStorage.getItem(key) !== null && !window.confirm(ui().confirmReplace)) return;
      localStorage.setItem(key, JSON.stringify(value));
      savedName = name.value = value.name;
      baseline = JSON.stringify(draft());
      loadChoices();
      message('saved');
    } catch { message('storageError'); }
  });
  remove.addEventListener('click', () => {
    if (!savedName || !window.confirm(ui().confirmDelete)) return;
    try {
      localStorage.removeItem(PREFIX + savedName);
      savedName = '';
      loadChoices();
      message();
    } catch { message('storageError'); }
  });
  get('export-scenario').addEventListener('click', () => {
    const value = read();
    if (value) download(value);
  });
  get('open-import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const selected = file.files?.[0];
    file.value = '';
    if (!selected) return;
    try {
      if (selected.size > MAX_FILE_BYTES) throw new Error();
      const value = parseScenario(JSON.parse(await selected.text()));
      if (!canDiscard()) return;
      useScenario(value, false);
      message('imported');
    } catch { message('invalid'); }
  });
  return {
    read,
    syncSaveState,
    activate() {
      if (!actions.length) {
        const title = ui().newName;
        const text = controls.text().trim() || { ru: 'Можно текстом?', en: 'Could you text?', es: '¿Por escrito?', fr: 'Par écrit ?' }[controls.lang()];
        open(title, [{ do: 'type', text }, { do: 'think', s: 1 }, { do: 'send' }]);
      }
      loadChoices();
    },
    translate() {
      loadChoices();
      drawSteps();
      message();
    },
  };
}

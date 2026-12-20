import type { Lang } from './i18n';
import { CONSENT } from './i18n/consent';

const KEY = 'ministry:analytics:v1';

export function setupConsent(storage: { get(key: string): string | null; set(key: string, value: string): void }) {
  const panel = document.getElementById('consent')!;
  const settings = document.getElementById('consent-settings')!;
  const about = document.getElementById('consent-about')!;
  const yes = document.getElementById('consent-yes')!;
  const no = document.getElementById('consent-no')!;
  let choice = storage.get(KEY);
  let frame: HTMLIFrameElement | undefined;
  let ready = false;
  let pending = 0;

  // Opaque sandbox origins require '*'. Only fixed event names may cross this boundary.
  function send(event: 'view' | 'video_created') {
    frame?.contentWindow?.postMessage(event, '*');
  }

  function enable() {
    if (choice !== 'yes' || frame || !navigator.onLine) return;
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Yandex Metrica';
    frame.sandbox.add('allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.src = '/metrics.html';
    frame.addEventListener('load', event => {
      if (event.target !== frame || choice !== 'yes') return;
      ready = true;
      send('view');
      for (let i = 0; i < pending; i++) send('video_created');
      pending = 0;
    }, { once: true });
    document.body.append(frame);
  }

  function update(value: string | null) {
    choice = value;
    panel.hidden = value === 'yes' || value === 'no';
    yes.setAttribute('aria-pressed', String(value === 'yes'));
    no.setAttribute('aria-pressed', String(value === 'no'));
    if (value === 'yes') enable();
    else {
      frame?.remove();
      frame = undefined;
      ready = false;
      pending = 0;
    }
  }

  function choose(value: 'yes' | 'no') {
    storage.set(KEY, value);
    update(value);
  }

  yes.addEventListener('click', () => choose('yes'));
  no.addEventListener('click', () => choose('no'));
  settings.hidden = false;
  settings.addEventListener('click', () => {
    panel.hidden = false;
    panel.focus();
    panel.scrollIntoView({ block: 'center' });
  });
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === null) update(storage.get(KEY));
  });
  window.addEventListener('online', enable);
  update(choice);

  return {
    translate(lang: Lang) {
      const t = CONSENT[lang];
      document.getElementById('consent-question')!.textContent = t.question;
      document.getElementById('consent-detail')!.textContent = t.detail;
      document.getElementById('consent-privacy')!.textContent = t.privacy;
      yes.textContent = t.yes;
      no.textContent = t.no;
      settings.textContent = t.settings;
      about.textContent = t.about.replace('{settings}', t.settings);
      about.hidden = false;
    },
    exported() {
      if (!frame || choice !== 'yes' || !navigator.onLine) return;
      if (ready) send('video_created');
      else pending++;
    },
  };
}

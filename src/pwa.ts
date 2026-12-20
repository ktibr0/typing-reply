import type { Lang } from './i18n';
import { PWA } from './i18n/pwa';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type State = 'loading' | 'ready' | 'failed' | 'insecure' | 'update';

export function watchInstall(language: () => Lang) {
  const box = document.getElementById('pwa')!;
  const status = document.getElementById('pwa-status')!;
  const button = document.getElementById('pwa-action') as HTMLButtonElement;
  const help = document.getElementById('pwa-help')!;
  const workers = navigator.serviceWorker;
  const standalone = matchMedia('(display-mode: standalone)');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let installed = standalone.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
  let prompt: InstallPrompt | undefined;
  let registration: ServiceWorkerRegistration | undefined;
  let applying = false;
  let state: State = !isSecureContext ? 'insecure' : workers?.controller ? 'ready' : 'loading';

  function display() {
    const l = PWA[language()];
    box.hidden = false;
    box.dataset.state = state;
    status.textContent = state === 'ready' && !navigator.onLine ? l.offline : l[state];
    button.hidden = state === 'loading' || state === 'insecure' || (state === 'ready' && installed);
    button.textContent = state === 'update' ? l.apply : state === 'failed' ? l.retry : l.install;
    if (button.hidden) help.hidden = true;
    help.textContent = state === 'update' ? l.other : ios ? l.ios : l.manual;
  }

  function change(next: State) {
    if (state !== next) help.hidden = true;
    state = next;
    display();
  }

  function observe(reg: ServiceWorkerRegistration) {
    const next = reg.installing;
    if (reg.waiting && reg.active) change('update');
    if (!next) return;
    next.addEventListener('statechange', () => {
      if (next.state === 'installed' && reg.active) change('update');
      if (next.state === 'activated') change('ready');
      if (next.state === 'redundant' && !reg.active) change('failed');
    });
  }

  async function register() {
    try {
      const reg = await workers.register('./sw.js', { updateViaCache: 'none' });
      if (registration !== reg) reg.addEventListener('updatefound', () => observe(reg));
      registration = reg;
      observe(reg);
      await workers.ready;
      if (state !== 'update') change('ready');
    } catch {
      change(workers?.controller ? 'ready' : 'failed');
    }
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event as InstallPrompt;
    display();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    prompt = undefined;
    display();
  });
  window.addEventListener('online', display);
  window.addEventListener('offline', display);

  button.addEventListener('click', async () => {
    if (state === 'failed') {
      change('loading');
      await register();
    } else if (state === 'update') {
      if (!registration?.waiting) return change('ready');
      if (!confirm(PWA[language()].confirm)) return;
      applying = true;
      registration.waiting.postMessage('apply-update');
    } else if (prompt) {
      const request = prompt;
      prompt = undefined;
      try {
        await request.prompt();
        if ((await request.userChoice).outcome === 'accepted') installed = true;
      } catch {
        help.hidden = false;
      }
      display();
    } else {
      help.hidden = !help.hidden;
    }
  });

  if (state !== 'insecure' && workers) {
    workers.addEventListener('controllerchange', () => {
      if (applying) location.reload();
      else change('ready');
    });
    workers.addEventListener('message', event => {
      if (event.data === 'other-window') {
        applying = false;
        help.hidden = false;
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void registration?.update().catch(() => {});
    });
    void register();
  } else if (!workers) {
    state = isSecureContext ? 'failed' : 'insecure';
  }
  return display;
}

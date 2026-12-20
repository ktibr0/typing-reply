import type { Lang } from './i18n';
import { MINISTRY } from './i18n/ministry';

export function createArchive(select: (phrase: string) => boolean) {
  const trigger = document.querySelector<HTMLButtonElement>('#archive-trigger')!;
  const dialog = document.querySelector<HTMLDialogElement>('#archive')!;
  const list = dialog.querySelector('#archive-list')!;
  const classified = dialog.querySelector('details')!;
  trigger.addEventListener('click', () => {
    classified.open = false;
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  dialog.querySelector('#archive-close')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { classified.open = false; });
  dialog.addEventListener('click', event => {
    const button = event.target;
    if (!(button instanceof HTMLButtonElement) || button.id === 'archive-close') return;
    if (select(button.textContent!)) dialog.close();
  });
  return (lang: Lang) => {
    const ui = MINISTRY[lang];
    trigger.title = ui.openArchive;
    trigger.setAttribute('aria-label', ui.openArchive);
    dialog.querySelector('h2')!.textContent = ui.archive;
    dialog.querySelector('#archive-hint')!.textContent = ui.useNote;
    list.replaceChildren(...ui.stampNotes.map(phrase => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = phrase;
      return button;
    }));
    classified.querySelector('summary')!.textContent = ui.classified;
    classified.querySelector('button')!.textContent = ui.classifiedText;
  };
}
